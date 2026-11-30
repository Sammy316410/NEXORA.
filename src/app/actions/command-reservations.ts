"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { attempt, type ActionResult } from "@/lib/action-result";
import { attempt, type ActionResult } from "@/lib/action-result";
import { checkIn, checkOut, getReservation, issueGuestAccess, revokeGuestAccess } from "@/lib/hotel";
import { getHotelAccess, writeAuditEvent } from "@/lib/tenant-access";

async function authorisedReservation(reservationId: string) {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) throw new Error("Select a property before managing reservations.");

  const access = await getHotelAccess(hotelId);
  if (!access) throw new Error("Your property access could not be verified.");

  const allowed = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
    ["hotel_manager", "receptionist"].includes(access.hotelRole ?? "");
  if (!allowed) throw new Error("You do not have permission to manage guest stays.");

  const reservation = await getReservation(reservationId);
  if (!reservation || reservation.hotel_id !== hotelId) {
    throw new Error("That reservation does not belong to the selected property.");
  }
  return { access, reservation, hotelId };
}

function refreshCommand() {
  revalidatePath("/command");
  revalidatePath("/command/rooms");
  revalidatePath("/command/reservations");
  revalidatePath("/command/staff");
}

export async function commandCheckInAction(reservationId: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, reservation, hotelId } = await authorisedReservation(reservationId);
    const updated = await checkIn(reservationId);
    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "reservation.check_in",
      resourceType: "reservation",
      resourceId: reservationId,
      metadata: { bookingRef: reservation.booking_ref },
    });
    refreshCommand();
    return { ok: true, message: `${updated.guest.first_name} is checked in to Room ${updated.room.number}.` };
  });
}

export async function commandCheckOutAction(reservationId: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, reservation, hotelId } = await authorisedReservation(reservationId);
    const updated = await checkOut(reservationId, { type: "system", name: "NEXORA COMMAND" });
    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "reservation.check_out",
      resourceType: "reservation",
      resourceId: reservationId,
      metadata: { bookingRef: reservation.booking_ref, roomNumber: updated.room.number },
    });
    refreshCommand();
    return {
      ok: true,
      message: `${updated.guest.first_name} checked out. Room ${updated.room.number} is now Cleaning and housekeeping has the task.`,
    };
  });
}

export async function commandIssueAccessAction(reservationId: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, hotelId } = await authorisedReservation(reservationId);
    await issueGuestAccess(reservationId);
    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "guest_access.issue",
      resourceType: "reservation",
      resourceId: reservationId,
    });
    refreshCommand();
    return { ok: true, message: "New guest link issued. The old one no longer works." };
  });
}

export async function commandRevokeAccessAction(reservationId: string): Promise<ActionResult> {
  return attempt(async () => {
    const { access, hotelId } = await authorisedReservation(reservationId);
    await revokeGuestAccess(reservationId);
    await writeAuditEvent({
      organizationId: access.organizationId,
      hotelId,
      actorUserId: access.userId,
      actorType: "user",
      action: "guest_access.revoke",
      resourceType: "reservation",
      resourceId: reservationId,
    });
    refreshCommand();
    return { ok: true, message: "Guest access revoked." };
  });
}

export async function commandCreateReservationAction(formData: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const cookieStore = await cookies();
    const hotelId = cookieStore.get("nexora_active_hotel")?.value;
    if (!hotelId) throw new Error("Select a property before creating a reservation.");

    const access = await getHotelAccess(hotelId);
    if (!access) throw new Error("Your property access could not be verified.");
    const allowed = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
      ["hotel_manager", "receptionist"].includes(access.hotelRole ?? "");
    if (!allowed) throw new Error("You do not have permission to create reservations.");

    const roomId = String(formData.get("roomId") ?? "").trim();
    const firstName = String(formData.get("firstName") ?? "").trim();
    const lastName = String(formData.get("lastName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const phone = String(formData.get("phone") ?? "").trim();
    const checkInDate = String(formData.get("checkIn") ?? "").trim();
    const checkOutDate = String(formData.get("checkOut") ?? "").trim();
    const adults = Number(formData.get("adults"));

    const validDate = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!roomId || firstName.length < 1 || firstName.length > 80 || lastName.length < 1 || lastName.length > 80) {
      throw new Error("Enter the guest's name and select a room.");
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid guest email address.");
    if (phone.length > 32) throw new Error("Guest phone number is too long.");
    if (!validDate(checkInDate) || !validDate(checkOutDate) || checkOutDate <= checkInDate) {
      throw new Error("Choose a valid check-in and check-out date.");
    }
    if (!Number.isInteger(adults) || adults < 1 || adults > 10) throw new Error("Enter between 1 and 10 adults.");

    const { data, error } = await db().rpc("nexora_create_reservation", {
      p_user_id: access.userId,
      p_hotel_id: hotelId,
      p_room_id: roomId,
      p_first_name: firstName,
      p_last_name: lastName,
      p_email: email || null,
      p_phone: phone || null,
      p_check_in: checkInDate,
      p_check_out: checkOutDate,
      p_adults: adults,
    });
    if (error) throw new Error(error.message.includes("overlapping") ? "That room is already booked for some of those dates." : "Could not create the reservation. Check the room and guest details.");
    const created = (data as { reservation_id: string; booking_ref: string }[] | null)?.[0];
    if (!created) throw new Error("The reservation was not created. Please try again.");

    revalidatePath("/command");
    revalidatePath("/command/reservations");
    revalidatePath("/command/rooms");
    return { ok: true, message: `Reservation ${created.booking_ref} created.` };
  });
}
