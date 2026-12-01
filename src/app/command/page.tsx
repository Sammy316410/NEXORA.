import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  Activity, ArrowLeft, BedDouble, CalendarCheck, CreditCard,
  Users, ClipboardList, Sparkles, Building2, ShieldCheck,
} from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { dayStart } from "@/lib/stats";
import { todayISO } from "@/lib/format";
import type { Hotel } from "@/lib/types";

export const metadata = { title: "NEXORA COMMAND | Overview" };

function Metric({ label, value, detail, icon: Icon }: {
  label: string; value: string | number; detail: string; icon: typeof BedDouble;
}) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="flex size-9 items-center justify-center rounded-xl bg-canvas">
          <Icon className="size-4 text-muted" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-extrabold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </article>
  );
}

export default async function CommandPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");

  // The active-property cookie is only a selector, never proof of access.
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");
  const canUseCommand = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager";
  if (!canUseCommand) redirect("/staff");

  const { data, error: hotelError } = await db()
    .from("hotels")
    .select("*")
    .eq("id", hotelId)
    .eq("organization_id", access.organizationId)
    .maybeSingle();
  if (hotelError || !data) redirect("/portfolio");
  const hotel = data as Hotel;

  // Server-rendered snapshot timestamp; stable for this request.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const today = todayISO(hotel.timezone, now);
  const since = new Date(dayStart(hotel.timezone, 0, now)).toISOString();
  const canViewFinance = ["owner", "admin", "executive", "finance_admin", "auditor"].includes(access.organizationRole ?? "") ||
    access.hotelRole === "finance_staff";

  const [roomsResult, staysResult, requestsResult, todayRequestsResult, staffResult, paymentsResult] = await Promise.all([
    db().from("rooms").select("status").eq("hotel_id", hotel.id),
    db().from("reservations").select("status, check_in, check_out").eq("hotel_id", hotel.id).in("status", ["confirmed", "checked_in"]),
    db().from("requests").select("id, status, priority, created_at, title, follow_up, room:rooms(number)")
      .eq("hotel_id", hotel.id).in("status", ["pending", "assigned", "in_progress", "awaiting_payment"])
      .order("created_at", { ascending: false }).limit(1000),
    db().from("requests").select("id, status").eq("hotel_id", hotel.id).gte("created_at", since).limit(1000),
    db().from("staff").select("id, on_duty").eq("hotel_id", hotel.id),
    canViewFinance
      ? db().from("payments").select("amount_minor").eq("hotel_id", hotel.id).eq("status", "succeeded")
          .neq("purpose", "deposit").gte("paid_at", since)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const rooms = roomsResult.data ?? [];
  const stays = staysResult.data ?? [];
  const requests = requestsResult.data ?? [];
  const todayRequests = todayRequestsResult.data ?? [];
  const staff = staffResult.data ?? [];
  const occupied = rooms.filter((room) => room.status === "occupied").length;
  const arrivals = stays.filter((stay) => stay.status === "confirmed" && stay.check_in === today).length;
  const departures = stays.filter((stay) => stay.status === "checked_in" && stay.check_out === today).length;
  const inHouse = stays.filter((stay) => stay.status === "checked_in").length;
  const openPending = requests.filter((request) => request.status === "pending").length;
  const inProgress = requests.filter((request) => request.status === "in_progress").length;
  const onDuty = staff.filter((member) => member.on_duty).length;
  const collected = ((paymentsResult.data ?? []) as { amount_minor: number }[])
    .reduce((sum, payment) => sum + payment.amount_minor, 0);
  const queryIssue = [roomsResult, staysResult, requestsResult, todayRequestsResult, staffResult]
    .some((result) => Boolean(result.error));

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/portfolio" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden="true" /> All properties
            </Link>
            <p className="mt-7 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">{hotel.name}</h1>
            <p className="mt-2 text-sm text-muted">{hotel.address || hotel.short_name} · {today} · {hotel.currency}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted">
              <ShieldCheck className="size-4" aria-hidden="true" /> Access verified
            </span>
            <Link href="/command/invitations" className="rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">
              Manage team
            </Link>
          </div>
        </header>

        {queryIssue ? (
          <p role="status" className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">
            Some operational figures could not be loaded. The values below may be incomplete; check the database connection before making decisions.
          </p>
        ) : null}

        <section className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Rooms occupied" value={`${occupied}/${rooms.length}`} detail={`${rooms.filter((room) => room.status === "available").length} available · ${rooms.filter((room) => room.status === "cleaning").length} cleaning`} icon={BedDouble} />
          <Metric label="Guests in-house" value={inHouse} detail={`${arrivals} arrivals · ${departures} departures today`} icon={Users} />
          <Metric label="Open guest requests" value={requests.length} detail={`${openPending} waiting · ${inProgress} in progress`} icon={ClipboardList} />
          <Metric label="Staff on duty" value={`${onDuty}/${staff.length}`} detail="Staff marked as on duty" icon={Activity} />
        </section>

        <section className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Arrivals today" value={arrivals} detail="Confirmed reservations due in" icon={CalendarCheck} />
          <Metric label="Departures today" value={departures} detail="Checked-in guests due out" icon={CalendarCheck} />
          <Metric label="Requests received today" value={todayRequests.length} detail={`${todayRequests.filter((request) => request.status === "completed").length} completed today`} icon={Sparkles} />
          {canViewFinance ? (
            <Metric label="Payments collected today" value={paymentsResult.error ? "—" : new Intl.NumberFormat("en", { style: "currency", currency: hotel.currency, maximumFractionDigits: 0 }).format(collected / 100)} detail={paymentsResult.error ? "Payment data unavailable" : "Successful payments · excluding deposits"} icon={CreditCard} />
          ) : (
            <Metric label="Property access" value="Active" detail="Financial figures require finance permission" icon={Building2} />
          )}
        </section>

        <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/command/rooms" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <BedDouble className="size-5 text-muted" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-bold">Room operations</h2>
            <p className="mt-1 text-xs text-muted">Read room status and readiness</p>
          </Link>
          <Link href="/command/reservations" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <CalendarCheck className="size-5 text-muted" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-bold">Reservations</h2>
            <p className="mt-1 text-xs text-muted">View guest stays and balances</p>
          </Link>
          <Link href="/command/requests" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <ClipboardList className="size-5 text-muted" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-bold">Guest requests</h2>
            <p className="mt-1 text-xs text-muted">Assign teams and manage priorities</p>
          </Link>
          <Link href="/command/ai" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
            <Sparkles className="size-5 text-muted" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-bold">AI CORE</h2>
            <p className="mt-1 text-xs text-muted">Shift intelligence and automation controls</p>
          </Link>
          {(["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") || ["hotel_manager", "department_manager"].includes(access.hotelRole ?? "")) ? (
            <Link href="/command/staff" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
              <Users className="size-5 text-muted" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold">Workforce</h2>
              <p className="mt-1 text-xs text-muted">Staff directory and duty status</p>
            </Link>
          ) : null}
          {canViewFinance ? (
            <Link href="/command/payments" className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong">
              <CreditCard className="size-5 text-muted" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold">Payments</h2>
              <p className="mt-1 text-xs text-muted">Finance ledger and transaction modes</p>
            </Link>
          ) : null}
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">Live operations</h2>
                <p className="mt-1 text-sm text-muted">Latest open guest requests for this property</p>
              </div>
              <span className="rounded-full bg-canvas px-3 py-1 text-xs font-semibold text-muted">{requests.length} open</span>
            </div>
            {requests.length ? (
              <ul className="mt-4 divide-y divide-line">
                {requests.slice(0, 8).map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{request.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        Room {(request.room as { number?: string } | null)?.number ?? "—"} · {request.status.replaceAll("_", " ")}
                        {request.follow_up ? " · Follow-up" : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${request.priority === "urgent" ? "bg-alert-bg text-alert" : "bg-canvas text-muted"}`}>
                      {request.priority}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-line p-6 text-center">
                <p className="text-sm font-semibold">No open requests</p>
                <p className="mt-1 text-xs text-muted">New guest requests will appear here.</p>
              </div>
            )}
          </div>

          <aside className="rounded-2xl bg-ink p-5 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold">NEXORA AI CORE</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-white/75">
              AI operations are being connected to verified hotel data and permission-controlled actions. No automatic check-in, sign-out, payment or room change is enabled from this overview.
            </p>
            <p className="mt-5 border-t border-white/15 pt-4 text-xs text-white/60">
              Controlled autonomy · Human approval for sensitive actions
            </p>
          </aside>
        </section>

        <p className="mt-6 text-xs text-muted">
          Operational snapshot for {hotel.name}. Figures are read from this property&apos;s records and are not shared across other hotels in your organisation.
        </p>
      </div>
    </main>
  );
}
