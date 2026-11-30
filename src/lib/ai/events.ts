import "server-only";

import { db } from "@/lib/db";

export interface GuestRequestCreatedEvent {
  requestId: string;
  hotelId: string;
  source: string;
  serviceId: string;
  priority: string;
  confidence: string | null;
}

/**
 * Persist a minimal, tenant-scoped event for the future AI worker.
 * This is deliberately best-effort: guest request creation must not fail
 * because the automation queue is unavailable or its migration is pending.
 * The worker must reload the request and re-authorise all actions before use.
 */
export async function enqueueGuestRequestCreated(input: GuestRequestCreatedEvent): Promise<void> {
  try {
    const { data: hotel, error: hotelError } = await db()
      .from("hotels")
      .select("organization_id")
      .eq("id", input.hotelId)
      .maybeSingle();

    if (hotelError || !hotel?.organization_id) {
      console.error("[ai-events] could not resolve request organisation", hotelError?.message ?? "missing organisation");
      return;
    }

    const { error } = await db().from("ai_automation_events").upsert(
      {
        organization_id: hotel.organization_id,
        hotel_id: input.hotelId,
        event_type: "guest_request.created",
        source_type: "request",
        source_id: input.requestId,
        idempotency_key: `guest_request.created:${input.requestId}`,
        payload: {
          request_id: input.requestId,
          source: input.source,
          service_id: input.serviceId,
          priority: input.priority,
          ai_confidence: input.confidence,
        },
      },
      { onConflict: "hotel_id,idempotency_key", ignoreDuplicates: true },
    );

    if (error) console.error("[ai-events] could not enqueue guest request", error.message);
  } catch (error) {
    console.error("[ai-events] enqueue failed; request remains saved", error);
  }
}
