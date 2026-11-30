import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardList, Clock3, Sparkles, UserRound } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { listRequests } from "@/lib/requests";
import { OPEN_STATUSES } from "@/lib/sla";
import { DEPARTMENT_LABEL, PRIORITY_RANK } from "@/lib/labels";
import { ActionButton } from "@/components/client/action-button";
import { commandAssignRequestAction, commandCompleteRequestAction, commandPriorityAction } from "@/app/actions/command-requests";
import type { Hotel, Priority } from "@/lib/types";

export const metadata = { title: "Guest requests | NEXORA COMMAND" };

const priorityOrder: Priority[] = ["urgent", "high", "normal", "low"];

export default async function CommandRequestsPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const orgRole = access.organizationRole ?? "";
  const hotelRole = access.hotelRole ?? "";
  const canManage = ["owner", "admin", "executive", "property_manager"].includes(orgRole) ||
    ["hotel_manager", "department_manager"].includes(hotelRole);
  if (!canManage) redirect("/staff");

  const [{ data: hotelRow, error: hotelError }, allRequests, { data: staffRows, error: staffError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    listRequests({ hotelId, statuses: OPEN_STATUSES, limit: 200 }),
    db().from("staff").select("id, full_name, department_id, on_duty").eq("hotel_id", hotelId).order("full_name"),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Hotel;

  let departmentId: string | null = null;
  if (hotelRole === "department_manager" && !["owner", "admin", "executive", "property_manager"].includes(orgRole)) {
    const { data: profile, error } = await db().from("staff").select("department_id")
      .eq("hotel_id", hotelId).eq("user_id", access.userId).maybeSingle();
    if (error || !profile?.department_id) redirect("/staff");
    departmentId = profile.department_id;
  }

  const requests = allRequests
    .filter((request) => !departmentId || request.department_id === departmentId)
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.created_at.localeCompare(b.created_at));
  const staff = (staffRows ?? []).filter((member) => member.on_duty && (!departmentId || member.department_id === departmentId));

  const counts = {
    pending: requests.filter((request) => request.status === "pending").length,
    assigned: requests.filter((request) => request.status === "assigned").length,
    inProgress: requests.filter((request) => request.status === "in_progress").length,
    urgent: requests.filter((request) => request.priority === "urgent").length,
  };

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND · OPERATIONS</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Guest request control</h1>
          <p className="mt-2 text-sm text-muted">{hotel.name} · Live operational queue</p>
        </header>

        {staffError ? <p role="alert" className="mt-5 rounded-xl border border-line bg-surface p-4 text-sm text-muted">The team directory could not be loaded, so assignment controls may be unavailable.</p> : null}

        <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Waiting", counts.pending],
            ["Assigned", counts.assigned],
            ["In progress", counts.inProgress],
            ["Urgent", counts.urgent],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs font-medium text-muted">{label}</p>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-7 space-y-3">
          {requests.length ? requests.map((request) => {
            const departmentStaff = staff.filter((member) => member.department_id === request.department_id);
            return (
              <article key={request.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-xl font-extrabold">Room {request.room?.number ?? "—"}</span>
                      <span className="text-xs text-muted">{request.code}</span>
                      <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold capitalize text-muted">{request.priority}</span>
                      {request.ai_suggested ? <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-muted"><Sparkles className="size-3" /> AI sorted · {request.ai_engine === "claude" ? "Claude" : "Rules"} · {request.ai_confidence ?? "unknown"} confidence</span> : null}
                    </div>
                    <h2 className="mt-2 text-base font-bold">{request.title}</h2>
                    <p className="mt-1 text-sm text-muted">{request.guest?.first_name ?? "Guest"} · {DEPARTMENT_LABEL[request.department_id] ?? request.department_id} · {new Date(request.created_at).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" })}</p>
                    {request.note ? <p className="mt-3 rounded-xl bg-canvas p-3 text-sm text-muted">{request.note}</p> : null}
                    {request.assignee ? <p className="mt-3 inline-flex items-center gap-2 text-xs text-muted"><UserRound className="size-3.5" /> Assigned to {request.assignee.full_name}</p> : <p className="mt-3 text-xs font-semibold text-muted">Unassigned</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold capitalize text-muted">{request.status.replaceAll("_", " ")}</span>
                    {request.due_at ? <span className="inline-flex items-center gap-1 text-xs text-muted"><Clock3 className="size-3.5" /> Due {new Date(request.due_at).toLocaleTimeString("en", { timeZone: hotel.timezone, hour: "2-digit", minute: "2-digit" })}</span> : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  {departmentStaff.length && request.status !== "completed" ? departmentStaff.slice(0, 5).map((member) => (
                    <ActionButton key={member.id} action={commandAssignRequestAction.bind(null, request.id, member.id)} variant={"secondary"} size="sm">
                      {request.assignee_id === member.id ? `Assigned: ${member.full_name.split(" ")[0]}` : `Assign ${member.full_name.split(" ")[0]}`}
                    </ActionButton>
                  )) : null}
                  {request.status !== "completed" && request.status !== "cancelled" ? (
                    <>
                      {priorityOrder.filter((priority) => priority !== request.priority && (priority === "urgent" || priority === "high")).map((priority) => (
                        <ActionButton key={priority} action={commandPriorityAction.bind(null, request.id, priority)} variant="secondary" size="sm">
                          Set {priority}
                        </ActionButton>
                      ))}
                      {["assigned", "in_progress"].includes(request.status) ? (
                        <ActionButton action={commandCompleteRequestAction.bind(null, request.id)} variant="primary" size="sm" confirmText="Mark this guest request as completed?">Mark complete</ActionButton>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </article>
            );
          }) : (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
              <ClipboardList className="mx-auto size-8 text-muted" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold">No open guest requests</h2>
              <p className="mt-1 text-sm text-muted">New guest requests will appear here as they arrive.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
