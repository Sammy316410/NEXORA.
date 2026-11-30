"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { attempt, type ActionResult } from "@/lib/action-result";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { EngineError } from "@/lib/requests";

async function approvalContext(approvalId: string) {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) throw new EngineError("Select a property first.", "forbidden");

  const access = await getHotelAccess(hotelId);
  if (!access) throw new EngineError("Property access could not be verified.", "forbidden");

  const canReview =
    ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
    access.hotelRole === "hotel_manager";
  if (!canReview) throw new EngineError("You do not have permission to review AI approvals.", "forbidden");

  const { data: approval, error } = await db()
    .from("ai_automation_approvals")
    .select("id, organization_id, hotel_id, action, resource_type, resource_id, status, expires_at, proposed_payload")
    .eq("id", approvalId)
    .eq("hotel_id", hotelId)
    .eq("organization_id", access.organizationId)
    .maybeSingle();
  if (error || !approval) throw new EngineError("Approval not found in this property.", "not_found");
  if (approval.status !== "pending") throw new EngineError("This approval has already been reviewed.", "invalid");
  if (new Date(approval.expires_at).getTime() <= Date.now()) {
    await db().from("ai_automation_approvals")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", approvalId).eq("hotel_id", hotelId).eq("status", "pending");
    throw new EngineError("This approval has expired.", "invalid");
  }
  return { access, hotelId, approval };
}

async function decide(approvalId: string, decision: "approved" | "rejected", note?: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, hotelId, approval } = await approvalContext(approvalId);
    const now = new Date().toISOString();
    const decisionNote = (note ?? "").trim().slice(0, 500) || null;
    const { data, error } = await db().rpc("nexora_decide_ai_approval", {
      p_approval_id: approvalId,
      p_actor_user_id: access.userId,
      p_decision: decision,
      p_decision_note: decisionNote,
    });
    if (error) throw new Error(`Could not save approval decision: ${error.message}`);
    if (!data?.ok) {
      throw new EngineError(data?.reason ?? "Approval could not be recorded. Refresh the page.", "conflict");
    }

    revalidatePath("/command/ai/approvals");
    revalidatePath("/command/ai");
    return { ok: true, message: decision === "approved"
      ? "Approval recorded. The proposed operation has not been executed."
      : "AI proposal rejected." };
  });
}

export async function approveAiProposalAction(approvalId: string): Promise<ActionResult> {
  return decide(approvalId, "approved");
}

export async function rejectAiProposalAction(approvalId: string): Promise<ActionResult> {
  return decide(approvalId, "rejected");
}
