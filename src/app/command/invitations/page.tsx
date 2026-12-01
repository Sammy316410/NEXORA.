import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { createTenantInvitation } from "@/app/actions/invitations";

export const metadata = { title: "Team access | NEXORA" };

const organizationRoles = [
  ["admin", "Organisation admin"],
  ["executive", "Executive"],
  ["finance_admin", "Finance administrator"],
  ["auditor", "Auditor"],
  ["property_manager", "Property manager"],
];
const hotelRoles = [
  ["hotel_manager", "Hotel manager"],
  ["department_manager", "Department manager"],
  ["receptionist", "Receptionist"],
  ["housekeeping", "Housekeeping"],
  ["maintenance", "Maintenance"],
  ["service_staff", "Service staff"],
  ["finance_staff", "Finance staff"],
];

export default async function InvitationsPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string; error?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const { data: departmentRows } = await db()
    .from("departments")
    .select("id, name")
    .eq("hotel_id", hotelId)
    .order("sort");
  const departments = departmentRows ?? [];

  const canManageOrganization = ["owner", "admin"].includes(access.organizationRole ?? "");
  const canManageHotel = canManageOrganization || access.hotelRole === "hotel_manager";
  if (!canManageHotel) redirect("/command");

  const inviteLink = params.link
    ? `/invite/accept?token=${encodeURIComponent(params.link)}`
    : null;

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/command" className="text-sm font-semibold text-muted hover:text-ink">← Back to property</Link>
        <p className="mt-8 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Team access</h1>
        <p className="mt-2 text-sm text-muted">Invite people with the minimum access they need. Invitations expire after seven days and are bound to the invited email address.</p>

        {params.error ? <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">The invitation could not be completed. Check the details and your permissions, then try again.</p> : null}

        {inviteLink ? (
          <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-display text-lg font-bold">Invitation link created</h2>
            <p className="mt-2 text-sm text-muted">Copy this link and send it privately to the invited person. It can be used once, by the matching email account, before it expires.</p>
            <Link href={inviteLink} className="mt-3 block break-all rounded-xl bg-canvas p-3 text-sm underline">Open invitation</Link>
            <p className="mt-2 text-xs text-muted">Keep this link private. Anyone who receives it can attempt to accept it, but only the invited email account can complete acceptance.</p>
          </section>
        ) : null}

        {canManageOrganization ? (
          <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-display text-lg font-bold">Invite organisation management</h2>
            <p className="mt-1 text-sm text-muted">This invitation grants organisation-level membership, not automatic access to every property operation.</p>
            <form action={createTenantInvitation} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="organizationId" value={access.organizationId} />
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">Email address
                <input required type="email" name="email" placeholder="manager@example.com" className="h-11 rounded-xl border border-line bg-canvas px-3" />
              </label>
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">Organisation role
                <select name="role" required className="h-11 rounded-xl border border-line bg-canvas px-3">
                  {organizationRoles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <button type="submit" className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white sm:col-span-2">Create organisation invitation</button>
            </form>
          </section>
        ) : null}

        <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-lg font-bold">Invite someone to this hotel</h2>
          <p className="mt-1 text-sm text-muted">Their access will be limited to the currently selected property.</p>
          <form action={createTenantInvitation} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="organizationId" value={access.organizationId} />
            <input type="hidden" name="hotelId" value={hotelId} />
            <label className="grid gap-1 text-sm font-medium sm:col-span-2">Email address
              <input required type="email" name="email" placeholder="colleague@example.com" className="h-11 rounded-xl border border-line bg-canvas px-3" />
            </label>
            <label className="grid gap-1 text-sm font-medium sm:col-span-2">Hotel role
              <select name="role" required className="h-11 rounded-xl border border-line bg-canvas px-3">
                {hotelRoles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium sm:col-span-2">Department
              <select name="departmentId" defaultValue="" className="h-11 rounded-xl border border-line bg-canvas px-3">
                <option value="">No department assigned</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
              <span className="text-xs font-normal text-muted">Required for department managers, receptionists, housekeeping, maintenance and service staff.</span>
            </label>
            <button type="submit" className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white sm:col-span-2">Create hotel invitation</button>
          </form>
        </section>
      </div>
    </main>
  );
}
