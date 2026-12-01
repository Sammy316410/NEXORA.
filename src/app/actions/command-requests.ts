"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { attempt, type ActionResult } from "@/lib/action-result";
import { getHotelAccess, writeAuditEvent } from "@/lib/tenant-access";
import { assignRequest, completeRequest, EngineError, getRequest, setPriority } from "@/lib/requests";
import { db } from "@/lib/db";
import type { Priority } from "@/lib/types";

const PRIORITIES: Priority[] = ["low", "normal", "high", "urgent"];

async function commandContext(requestId: string) {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) throw new EngineError("Select a property first.", "forbidden");
  const access = await getHotelAccess(hotelId);
  if (!access) throw new EngineError("Property access could not be verified.", "forbidden");

  const orgRole = access.organizationRole ?? "";
  const hotelRole = access.hotelRole ?? "";
  const canManage = ["owner", "admin", "executive", "property_manager"].includes(orgRole) ||
    ["hotel_manager", "department_manager"].includes(hotelRole);
  if (!canManage) throw new EngineError("You do not have permission to manage guest requests.", "forbidden");

  const request = await getRequest(requestId);
  if (!request || request.hotel_id !== hotelId) throw new EngineError("Request not found in this property.", "not_found");
  let departmentId: string | null = null;
  if (hotelRole === "department_manager" && !["owner", "admin", "executive", "property_manager"].includes(orgRole)) {
    const { data: profile, error } = await db().from("staff").select("department_id")
      .eq("hotel_id", hotelId).eq("user_id", access.userId).maybeSingle();
    if (error || !profile?.department_id) throw new EngineError("Your department assignment could not be verified.", "forbidden");
    departmentId = profile.department_id;
    if (request.department_id !== departmentId) {
      throw new EngineError("Department managers can only manage requests for their own department.", "forbidden");
    }
  }
  return { access, request, hotelId, departmentId, actor: { type: "manager" as const, id: access.userId, name: "NEXORA COMMAND" } };
}

function refresh() {
  revalidatePath("/command");
  revalidatePath("/command/requests");
  revalidatePath("/staff");
}

export async function commandAssignRequestAction(requestId: string, staffId: string): Promise<ActionResult> {
  return attempt(async () => {
    if (!staffId) throw new EngineError("Choose a staff member.", "invalid");
    const { access, request, hotelId, departmentId, actor } = await commandContext(requestId);
    const { data: staff, error } = await db().from("staff")
      .select("id, full_name, hotel_id, department_id")
      .eq("id", staffId).eq("hotel_id", hotelId).maybeSingle();
    if (error || !staff) throw new EngineError("That staff member is not assigned to this property.", "forbidden");
    if (departmentId && staff.department_id !== departmentId) {
      throw new EngineError("You can only assign requests to staff in your department.", "forbidden");
    }
    const updated = await assignRequest(requestId, staffId, actor);
    await writeAuditEvent({
      organizationId: access.organizationId, hotelId, actorUserId: access.userId, actorType: "user",
      action: "request.assign", resourceType: "request", resourceId: requestId,
      metadata: { requestCode: request.code, staffId, staffName: staff.full_name },
    });
    refresh();
    return { ok: true, message: `${updated.code} assigned to ${staff.full_name}.` };
  });
}

export async function commandPriorityAction(requestId: string, priority: Priority): Promise<ActionResult> {
  return attempt(async () => {
    if (!PRIORITIES.includes(priority)) throw new EngineError("Unknown priority.", "invalid");
    const { access, request, hotelId, actor } = await commandContext(requestId);
    await setPriority(requestId, priority, actor);
    await writeAuditEvent({
      organizationId: access.organizationId, hotelId, actorUserId: access.userId, actorType: "user",
      action: "request.priority_change", resourceType: "request", resourceId: requestId,
      metadata: { requestCode: request.code, priority },
    });
    refresh();
    return { ok: true, message: `${request.code} priority updated to ${priority}.` };
  });
}

export async function commandCompleteRequestAction(requestId: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, request, hotelId, actor } = await commandContext(requestId);
    await completeRequest(requestId, actor);
    await writeAuditEvent({
      organizationId: access.organizationId, hotelId, actorUserId: access.userId, actorType: "user",
      action: "request.complete", resourceType: "request", resourceId: requestId,
      metadata: { requestCode: request.code },
    });
    refresh();
    return { ok: true, message: `${request.code} marked complete.` };
  });
}
