import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, Users } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import type { Hotel } from "@/lib/types";
import { ActionButton } from "@/components/client/action-button";
import { commandCheckInAction, commandCheckOutAction, commandCreateReservationAction } from "@/app/actions/command-reservations";

export const metadata = { title: "Reservations | NEXORA COMMAND" };

function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
}

export default async function CommandReservationsPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");
  const canViewReservations = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") || ["hotel_manager", "receptionist"].includes(access.hotelRole ?? "");
  if (!canViewReservations) redirect("/staff");

  const [{ data: hotelRow, error: hotelError }, { data: rows, error: reservationError }, { data: roomRows, error: roomsError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    db().from("reservations")
      .select("id, booking_ref, check_in, check_out, adults, status, payment_status, balance, guest:guests(first_name, last_name, email), room:rooms(number, room_type)")
      .eq("hotel_id", hotelId)
      .order("check_in", { ascending: false })
      .limit(200),
    db().from("rooms").select("id, number, room_type, rate, status").eq("hotel_id", hotelId).neq("status", "maintenance").order("number"),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Hotel;
  const reservations = rows ?? [];
  const rooms = roomRows ?? [];
  const active = reservations.filter((reservation) => ["confirmed", "checked_in"].includes(reservation.status)).length;
  const checkedIn = reservations.filter((reservation) => reservation.status === "checked_in").length;
  const awaiting = reservations.filter((reservation) => reservation.status === "confirmed").length;

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Reservations</h1>
          <p className="mt-2 text-sm text-muted">{hotel.name} · Recent 200 reservations</p>
        </header>

        {reservationError || roomsError ? (
          <p role="alert" className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">Reservation or room data could not be loaded. Please check the database connection.</p>
        ) : null}

        <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-lg font-bold">Create a reservation</h2>
          <p className="mt-1 text-sm text-muted">Room availability is checked for the selected dates before the booking is saved.</p>
          {rooms.length ? (
            <form action={async (formData: FormData) => {
              "use server";
              const result = await commandCreateReservationAction(formData);
              if (!result.ok) throw new Error(result.error);
            }} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="grid gap-1 text-xs font-semibold text-muted">Guest first name
                <input required name="firstName" maxLength={80} className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Guest last name
                <input required name="lastName" maxLength={80} className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Email · optional
                <input type="email" name="email" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Phone · optional
                <input type="tel" name="phone" maxLength={32} className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Room
                <select required name="roomId" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink">
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      Room {room.number} · {room.room_type} · {new Intl.NumberFormat("en", { style: "currency", currency: hotel.currency, maximumFractionDigits: 0 }).format(room.rate)} / night
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Adults
                <input required name="adults" type="number" min="1" max="10" defaultValue="1" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Check-in
                <input required name="checkIn" type="date" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Check-out
                <input required name="checkOut" type="date" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <button type="submit" className="self-end rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white">Create reservation</button>
            </form>
          ) : (
            <p className="mt-4 rounded-xl bg-canvas p-4 text-sm text-muted">Add rooms to this property before creating reservations.</p>
          )}
        </section>

        <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Active reservations", active],
            ["Currently checked in", checkedIn],
            ["Confirmed / awaiting arrival", awaiting],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs font-medium text-muted">{label}</p>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-7 overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-2 border-b border-line p-5">
            <CalendarDays className="size-5 text-muted" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold">Guest stays</h2>
              <p className="text-xs text-muted">Reservation records for this property only</p>
            </div>
          </div>
          {reservations.length ? (
            <div className="divide-y divide-line">
              {reservations.map((reservation) => {
                const guest = reservation.guest as { first_name?: string; last_name?: string; email?: string } | null;
                const room = reservation.room as { number?: string; room_type?: string } | null;
                return (
                  <article key={reservation.id} className="grid gap-3 p-4 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-center sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{guest ? `${guest.first_name ?? ""} ${guest.last_name ?? ""}`.trim() : "Guest"}</p>
                      <p className="mt-1 text-xs text-muted">{reservation.booking_ref}{guest?.email ? ` · ${guest.email}` : ""}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium">Room {room?.number ?? "—"}</p>
                      <p className="mt-1 text-xs text-muted">{room?.room_type ?? "Room type unavailable"}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium">{reservation.check_in} → {reservation.check_out}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted"><Users className="size-3" aria-hidden="true" /> {reservation.adults} adult(s)</p>
                    </div>
                    <div className="sm:text-right">
                      <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold capitalize text-muted">{String(reservation.status).replaceAll("_", " ")}</span>
                      <p className="mt-2 text-xs text-muted">{reservation.payment_status} · Balance {money(Number(reservation.balance ?? 0) * 100, hotel.currency)}</p>
                      {reservation.status === "confirmed" ? (
                        <div className="mt-3 sm:flex sm:justify-end">
                          <ActionButton action={commandCheckInAction.bind(null, reservation.id)} size="sm">Check in</ActionButton>
                        </div>
                      ) : reservation.status === "checked_in" ? (
                        <div className="mt-3 sm:flex sm:justify-end">
                          <ActionButton action={commandCheckOutAction.bind(null, reservation.id)} variant="secondary" size="sm" confirmText="Check out this guest? Guest access will be revoked, the room will move to Cleaning, and housekeeping will receive a task.">Check out</ActionButton>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <CalendarDays className="mx-auto size-8 text-muted" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold">No reservations yet</h2>
              <p className="mt-1 text-sm text-muted">New guest stays will appear here.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
