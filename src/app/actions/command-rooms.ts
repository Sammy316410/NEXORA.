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

export async function commandCreateRoomAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const cookieStore = await cookies();
    const hotelId = cookieStore.get("nexora_active_hotel")?.value;
    if (!hotelId) throw new Error("Select a property before adding a room.");

    const access = await getHotelAccess(hotelId);
    if (!access) throw new Error("Your property access could not be verified.");
    const allowed = MANAGE_ROOMS.includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager";
    if (!allowed) throw new Error("You do not have permission to add rooms.");

    const number = String(formData.get("number") ?? "").trim().toUpperCase();
    const floor = Number(formData.get("floor"));
    const roomType = String(formData.get("roomType") ?? "").trim();
    const rate = Number(formData.get("rate"));

    if (!/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(number)) {
      throw new Error("Use a room number with up to 12 letters, numbers or hyphens.");
    }
    if (!Number.isInteger(floor) || floor < 0 || floor > 100) {
      throw new Error("Enter a valid floor number from 0 to 100.");
    }
    if (roomType.length < 2 || roomType.length > 60) {
      throw new Error("Enter a room type between 2 and 60 characters.");
    }
    if (!Number.isSafeInteger(rate) || rate < 1 || rate > 1_000_000_000) {
      throw new Error("Enter a valid nightly room rate.");
    }

    const { data: existing, error: lookupError } = await db()
      .from("rooms")
      .select("id")
      .eq("hotel_id", hotelId)
      .ilike("number", number)
      .maybeSingle();
    if (lookupError) throw new Error("Could not check whether that room number is already in use.");
    if (existing) throw new Error("That room number already exists in this hotel.");

    const { data: room, error } = await db()
      .from("rooms")
      .insert({
        hotel_id: hotelId,
        number,
        floor,
        room_type: roomType,
        rate,
        status: "available",
      })
      .select("id, number")
      .single();
    if (error || !room) throw new Error("Could not add the room. Please try again.");

    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "room.created",
      resourceType: "room",
      resourceId: room.id,
      metadata: { roomNumber: room.number, floor, roomType, rate },
    });

    revalidatePath("/command");
    revalidatePath("/command/rooms");
    return { ok: true, message: `Room ${room.number} added.` };
  });
}
