import "server-only";

import { db } from "@/lib/db";
import type { Service } from "@/lib/types";
import { classifyRequest } from "./index";
import { evaluateAutomationPolicy } from "./policy";

type QueueEvent = {
  id: string;
  organization_id: string;
  hotel_id: string;
  event_type: string;
  source_type: string;
  source_id: string;
  payload: Record<string, unknown> | null;
  attempts: number;
};

type Priority = "low" | "normal" | "high" | "urgent";

const PRIORITY_RANK: Record<Priority, number> = {
  low: 0,
  normal: 1,
  high: 2,
  urgent: 3,
};

function isPriority(value: unknown): value is Priority {
  return value === "low" || value === "normal" || value === "high" || value === "urgent";
}

async function finish(eventId: string, status: "processed" | "failed" | "ignored", error?: string) {
  const { data, error: rpcError } = await db().rpc("nexora_finish_ai_automation_event", {
    p_event_id: eventId,
    p_status: status,
    p_error: error ?? null,
    p_retry_after_seconds: 120,
  });
  if (rpcError) throw new Error(`Could not finish AI event: ${rpcError.message}`);
  if (data !== true) throw new Error("AI event was no longer owned by this worker.");
}

async function processGuestRequestCreated(event: QueueEvent): Promise<void> {
  const payload = event.payload ?? {};
  const requestId = payload.request_id;
  if (event.source_type !== "request" || typeof requestId !== "string" || requestId !== event.source_id) {
    await finish(event.id, "ignored", "Event source and request payload did not match.");
    return;
  }

  // Treat queue payload as untrusted. Resolve the canonical records again.
  const [{ data: hotel, error: hotelError }, { data: request, error: requestError }] = await Promise.all([
    db().from("hotels").select("id, organization_id, name").eq("id", event.hotel_id).maybeSingle(),
    db()
      .from("requests")
      .select("id, hotel_id, service_id, title, note, priority, status")
      .eq("id", requestId)
      .maybeSingle(),
  ]);

  if (hotelError) throw new Error(`Could not verify event hotel: ${hotelError.message}`);
  if (requestError) throw new Error(`Could not reload guest request: ${requestError.message}`);
  if (!hotel || !request || hotel.organization_id !== event.organization_id || request.hotel_id !== event.hotel_id) {
    await finish(event.id, "ignored", "Hotel, organisation, and request ownership did not match.");
    return;
  }

  if (request.status === "completed" || request.status === "cancelled") {
    await finish(event.id, "ignored", "Request is no longer active.");
    return;
  }

  const { data: serviceRows, error: servicesError } = await db()
    .from("services")
    .select("*")
    .eq("hotel_id", event.hotel_id)
    .eq("active", true);
  if (servicesError) throw new Error(`Could not load hotel service catalogue: ${servicesError.message}`);

  const services = (serviceRows ?? []) as Service[];
  if (!services.some((service) => service.id === request.service_id)) {
    await finish(event.id, "ignored", "Request service is not part of this hotel's active catalogue.");
    return;
  }

  const analysisText = [request.title, request.note].filter(Boolean).join(". ").slice(0, 1000);
  const classification = await classifyRequest(analysisText, services, hotel.name);
  const priorities = classification.items
    .map((item) => item.priority)
    .filter(isPriority);
  if (classification.items.some((item) => item.confidence === "low") || priorities.length === 0) {
    await finish(event.id, "processed", "Analysis completed; no sufficiently confident priority proposal.");
    return;
  }

  const suggestedPriority = priorities.reduce((highest, current) =>
    PRIORITY_RANK[current] > PRIORITY_RANK[highest] ? current : highest,
  request.priority as Priority);

  if (
    !isPriority(request.priority) ||
    PRIORITY_RANK[suggestedPriority] <= PRIORITY_RANK[request.priority]
  ) {
    await finish(event.id, "processed");
    return;
  }

  const policy = evaluateAutomationPolicy("escalate_priority", {
    // This is verified tenant/resource ownership, not a human approval.
    propertyAccessVerified: true,
    confidence: "high",
  });
  if (policy.decision !== "approval_required") {
    await finish(event.id, "ignored", "Priority proposal did not pass the approval policy.");
    return;
  }

  const { error: approvalError } = await db().from("ai_automation_approvals").upsert(
    {
      organization_id: event.organization_id,
      hotel_id: event.hotel_id,
      event_id: event.id,
      action: "escalate_priority",
      resource_type: "request",
      resource_id: request.id,
      idempotency_key: `ai:escalate_priority:${request.id}:${suggestedPriority}`,
      proposed_payload: {
        priority: suggestedPriority,
        current_priority: request.priority,
        reason: "AI identified a potentially higher-urgency guest request. Manager review is required.",
        engine: classification.engine,
        confidence: "high",
      },
      status: "pending",
    },
    { onConflict: "hotel_id,idempotency_key", ignoreDuplicates: true },
  );
  if (approvalError) throw new Error(`Could not create manager approval: ${approvalError.message}`);

  await finish(event.id, "processed");
}

/**
 * Claim and analyse a small batch of guest-request events.
 * This function is server-only and is not wired to a public route or cron yet.
 * It never performs an operational mutation; proposed priority changes enter
 * the manager approval inbox and remain pending until a human acts.
 */
export async function runAiAutomationWorker(batchSize = 10): Promise<{ claimed: number; processed: number; failed: number; approvals: { processed: number; executed: number; cancelled: number } }> {
  const limit = Math.max(1, Math.min(Math.floor(batchSize), 20));
  const { data, error } = await db().rpc("nexora_claim_ai_automation_events", { p_limit: limit });
  if (error) throw new Error(`Could not claim AI events: ${error.message}`);

  const events = (data ?? []) as QueueEvent[];
  let processed = 0;
  let failed = 0;

  for (const event of events) {
    try {
      if (event.event_type !== "guest_request.created") {
        await finish(event.id, "ignored", `No processor is registered for ${event.event_type}.`);
      } else {
        await processGuestRequestCreated(event);
      }
      processed += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Unknown AI worker error";
      console.error("[ai-worker] event processing failed", event.id, message);
      try {
        await finish(event.id, "failed", message.slice(0, 500));
      } catch (finishError) {
        console.error("[ai-worker] could not release failed event", event.id, finishError);
      }
    }
  }

  const { data: approvalResult, error: approvalError } = await db().rpc(
    "nexora_execute_approved_ai_proposals",
    { p_limit: 10 },
  );
  if (approvalError) {
    console.error("[ai-worker] approved proposal execution failed", approvalError.message);
    throw new Error("Could not process manager-approved AI proposals.");
  }

  const approvals = {
    processed: Number(approvalResult?.processed ?? 0),
    executed: Number(approvalResult?.executed ?? 0),
    cancelled: Number(approvalResult?.cancelled ?? 0),
  };

  return { claimed: events.length, processed, failed, approvals };
}
