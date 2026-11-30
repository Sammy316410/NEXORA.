"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { attempt, type ActionResult } from "@/lib/action-result";
import { db } from "@/lib/db";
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
