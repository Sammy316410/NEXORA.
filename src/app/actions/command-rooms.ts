"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { attempt, type ActionResult } from "@/lib/action-result";
import { setRoomStatus } from "@/lib/hotel";
import { getHotelAccess, writeAuditEvent } from "@/lib/tenant-access";
import type { RoomStatus } from "@/lib/types";

const MANAGE_ROOMS = ["owner", "admin", "executive", "property_manager"];

export async function commandRoomStatusAction(roomId: string, formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const cookieStore = await cookies();
    const hotelId = cookieStore.get("nexora_active_hotel")?.value;
    if (!hotelId) throw new Error("Select a property before changing room status.");

    const access = await getHotelAccess(hotelId);
    if (!access) throw new Error("Your property access could not be verified.");
    const allowed = MANAGE_ROOMS.includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager";
    if (!allowed) throw new Error("You do not have permission to change room status.");

    const status = String(formData.get("status") ?? "") as RoomStatus;
    if (!["available", "cleaning", "maintenance"].includes(status)) {
      throw new Error("Choose an allowed room status. Occupancy is controlled by guest check-in.");
    }
    const note = String(formData.get("note") ?? "").trim().slice(0, 200);
    if (status === "maintenance" && !note) {
      throw new Error("Add a reason before marking a room for maintenance.");
    }

    const { data: room, error: roomError } = await db()
      .from("rooms")
      .select("id, number, hotel_id")
      .eq("id", roomId)
      .eq("hotel_id", hotelId)
      .maybeSingle();
    if (roomError || !room) throw new Error("That room does not belong to the selected property.");

    const { data: stay, error: stayError } = await db()
      .from("reservations")
      .select("id")
      .eq("hotel_id", hotelId)
      .eq("room_id", roomId)
      .eq("status", "checked_in")
      .limit(1)
      .maybeSingle();
    if (stayError) throw new Error("Could not verify whether the room has an active guest.");
    if (stay) throw new Error("This room has a checked-in guest. Complete checkout before changing its room status.");

    const updated = await setRoomStatus(roomId, status, {
      type: "manager",
      id: access.userId,
      name: "NEXORA COMMAND",
    }, note);
    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "room.status_change",
      resourceType: "room",
      resourceId: roomId,
      metadata: { roomNumber: updated.number, status, note: status === "maintenance" ? note : null },
    });

    revalidatePath("/command");
    revalidatePath("/command/rooms");
    return { ok: true, message: `Room ${updated.number} is now ${status.replaceAll("_", " ")}.` };
  });
}
