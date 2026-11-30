import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, Users, UserCheck } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import type { Hotel, Staff } from "@/lib/types";
import { departmentName } from "@/lib/labels";

export const metadata = { title: "Workforce | NEXORA COMMAND" };

export default async function CommandStaffPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const canViewWorkforce = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
    ["hotel_manager", "department_manager"].includes(access.hotelRole ?? "");
  if (!canViewWorkforce) redirect("/command");

  const organisationWide = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "");
  let departmentId: string | null = null;
  if (access.hotelRole === "department_manager" && !organisationWide) {
    const { data: profile, error: profileError } = await db()
      .from("staff")
      .select("department_id")
      .eq("hotel_id", hotelId)
      .eq("user_id", access.userId)
      .maybeSingle();
    if (profileError || !profile?.department_id) redirect("/staff");
    departmentId = profile.department_id;
  }

  const staffQuery = db().from("staff")
    .select("id, full_name, email, role, job_title, department_id, on_duty, last_seen_at")
    .eq("hotel_id", hotelId);
  const scopedStaffQuery = departmentId ? staffQuery.eq("department_id", departmentId) : staffQuery;
  const [{ data: hotelRow, error: hotelError }, { data: staffRows, error: staffError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    scopedStaffQuery.order("full_name"),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Hotel;
  const staff = (staffRows ?? []) as Staff[];
  const canInvite = ["owner", "admin"].includes(access.organizationRole ?? "") || access.hotelRole === "hotel_manager";
  const onDuty = staff.filter((member) => member.on_duty).length;

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND · WORKFORCE</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Team directory</h1>
            <p className="mt-2 text-sm text-muted">{hotel.name} · {departmentId ? `${departmentName(departmentId)} department` : "Staff assigned to this property"}</p>
          </div>
          {canInvite ? <Link href="/command/invitations" className="rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">Invite team member</Link> : null}
        </header>

        {staffError ? (
          <p role="alert" className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">Staff records could not be loaded. Please check the database connection.</p>
        ) : null}

        <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-medium text-muted">Total staff profiles</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{staff.length}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-medium text-muted">Marked on duty</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{onDuty}</p>
          </div>
          <div className="col-span-2 rounded-2xl border border-line bg-surface p-4 sm:col-span-1">
            <p className="text-xs font-medium text-muted">Currently off duty</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{staff.length - onDuty}</p>
          </div>
        </section>

        <section className="mt-7 overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-2 border-b border-line p-5">
            <Users className="size-5 text-muted" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold">{departmentId ? "Department workforce" : "Property workforce"}</h2>
              <p className="text-xs text-muted">{departmentId ? "Only staff assigned to your department are shown." : "A staff member&apos;s account is not duplicated when management accesses multiple properties."}</p>
            </div>
          </div>
          {staff.length ? (
            <div className="divide-y divide-line">
              {staff.map((member) => (
                <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-canvas">
                      <Users className="size-4 text-muted" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{member.full_name}</p>
                      <p className="mt-1 truncate text-xs text-muted">{member.email}</p>
                      <p className="mt-1 text-xs text-muted">{member.job_title || member.role.replaceAll("_", " ")} · {member.department_id ? departmentName(member.department_id) : "Unassigned department"}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${member.on_duty ? "bg-canvas text-muted" : "bg-canvas text-muted"}`}>
                    {member.on_duty ? <UserCheck className="size-3.5" aria-hidden="true" /> : null}
                    {member.on_duty ? "On duty" : "Off duty"}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <Users className="mx-auto size-8 text-muted" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold">No staff profiles yet</h2>
              <p className="mt-1 text-sm text-muted">Invite your first team member to this property.</p>
              <Link href="/command/invitations" className="mt-4 inline-flex rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">Invite team member</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
