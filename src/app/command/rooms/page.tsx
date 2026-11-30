import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, BedDouble, Building2 } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import type { Hotel, Room } from "@/lib/types";
import { commandCreateRoomAction, commandRoomStatusAction } from "@/app/actions/command-rooms";

export const metadata = { title: "Rooms | NEXORA COMMAND" };

const statusLabel: Record<string, string> = {
  available: "Available",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
};

export default async function CommandRoomsPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");
  const canViewRooms = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager";
  if (!canViewRooms) redirect("/staff");
  const canManageRooms = canViewRooms;

  const [{ data: hotelRow, error: hotelError }, { data: roomRows, error: roomError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    db().from("rooms").select("*").eq("hotel_id", hotelId).order("floor").order("number"),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Hotel;
  const rooms = (roomRows ?? []) as Room[];
  const counts = {
    available: rooms.filter((room) => room.status === "available").length,
    occupied: rooms.filter((room) => room.status === "occupied").length,
    cleaning: rooms.filter((room) => room.status === "cleaning").length,
    maintenance: rooms.filter((room) => room.status === "maintenance").length,
  };

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Room operations</h1>
            <p className="mt-2 text-sm text-muted">{hotel.name} · {rooms.length} rooms</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted">
            <Building2 className="size-4" aria-hidden="true" /> Property-scoped view
          </span>
        </header>

        {roomError ? (
          <p role="alert" className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">Room data could not be loaded. Please check the database connection.</p>
        ) : null}

        {canManageRooms ? (
          <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-display text-lg font-bold">Add a room</h2>
            <p className="mt-1 text-sm text-muted">Register rooms for this property. New rooms start as available.</p>
            <form action={async (formData: FormData) => {
              "use server";
              const result = await commandCreateRoomAction(formData);
              if (!result.ok) throw new Error(result.error);
            }} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-xs font-semibold text-muted">Room number
                <input required name="number" maxLength={12} placeholder="e.g. 101" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Floor
                <input required name="floor" type="number" min="0" max="100" defaultValue="1" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Room type
                <input required name="roomType" maxLength={60} placeholder="Standard Queen" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-muted">Nightly rate · {hotel.currency}
                <input required name="rate" type="number" min="1" step="1" placeholder="65000" className="h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink" />
              </label>
              <button type="submit" className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white sm:col-span-2 lg:col-span-4">Add room</button>
            </form>
          </section>
        ) : null}

        <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(counts).map(([status, count]) => (
            <div key={status} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs font-medium text-muted">{statusLabel[status]}</p>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{count}</p>
            </div>
          ))}
        </section>

        {rooms.length ? (
          <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rooms.map((room) => (
              <article key={room.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-canvas">
                    <BedDouble className="size-5 text-muted" aria-hidden="true" />
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${room.status === "maintenance" ? "bg-alert-bg text-alert" : "bg-canvas text-muted"}`}>
                    {statusLabel[room.status] ?? room.status}
                  </span>
                </div>
                <h2 className="mt-4 font-display text-xl font-bold">Room {room.number}</h2>
                <p className="mt-1 text-sm text-muted">{room.room_type} · Floor {room.floor}</p>
                {room.status_note ? <p className="mt-3 text-xs text-muted">{room.status_note}</p> : null}
                {(["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager") ? (
                  <form action={async (formData: FormData) => {
                    "use server";
                    const result = await commandRoomStatusAction(room.id, formData);
                    if (!result.ok) throw new Error(result.error);
                  }} className="mt-4 grid gap-2 border-t border-line pt-3">
                    <label className="text-xs font-semibold text-muted" htmlFor={`room-status-${room.id}`}>Update room status</label>
                    <select id={`room-status-${room.id}`} name="status" defaultValue={room.status === "occupied" ? "cleaning" : room.status} className="h-10 rounded-lg border border-line bg-canvas px-2 text-xs">
                      {room.status === "occupied" ? <option value="occupied" disabled>Occupied — checkout controls this</option> : null}
                      <option value="available">Available</option>
                      <option value="cleaning">Cleaning</option>
                      <option value="maintenance">Maintenance</option>
                    </select>
                    <input name="note" placeholder="Reason (required for maintenance)" className="h-10 rounded-lg border border-line bg-canvas px-2 text-xs" />
                    <button type="submit" className="rounded-full bg-ink px-3 py-2 text-xs font-semibold text-white">Save status</button>
                  </form>
                ) : null}
                <p className="mt-4 border-t border-line pt-3 text-xs text-muted">Updated {new Date(room.updated_at).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" })}</p>
              </article>
            ))}
          </section>
        ) : (
          <div className="mt-7 rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
            <BedDouble className="mx-auto size-8 text-muted" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-bold">No rooms registered</h2>
            <p className="mt-1 text-sm text-muted">Rooms added to this property will appear here.</p>
          </div>
        )}
      </div>
    </main>
  );
}
