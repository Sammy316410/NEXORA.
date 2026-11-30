import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardCheck, ShieldAlert } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { ActionButton } from "@/components/client/action-button";
import { approveAiProposalAction, rejectAiProposalAction } from "@/app/actions/command-approvals";
import type { Hotel } from "@/lib/types";

export const metadata = { title: "AI approvals | NEXORA COMMAND" };

type Proposal = {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  proposed_payload: Record<string, unknown>;
  status: string;
  expires_at: string;
  created_at: string;
};

function readable(value: string) {
  return value.replaceAll("_", " ");
}

export default async function AiApprovalsPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const canReview =
    ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
    access.hotelRole === "hotel_manager";
  if (!canReview) redirect("/staff");

  const [{ data: hotelRow, error: hotelError }, { data: proposalRows, error: proposalError }] = await Promise.all([
    db().from("hotels").select("id, name, timezone").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    db().from("ai_automation_approvals")
      .select("id, action, resource_type, resource_id, proposed_payload, status, expires_at, created_at")
      .eq("hotel_id", hotelId).eq("organization_id", access.organizationId)
      .order("created_at", { ascending: false }).limit(100),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Pick<Hotel, "id" | "name" | "timezone">;
  const proposals = (proposalRows ?? []) as Proposal[];
  const pending = proposals.filter((proposal) => proposal.status === "pending" && new Date(proposal.expires_at).getTime() > Date.now());

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/command/ai" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> AI CORE
        </Link>
        <header className="mt-7">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · HUMAN OVERSIGHT</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">AI approval inbox</h1>
          <p className="mt-2 text-sm text-muted">{hotel.name} · {pending.length} pending proposals</p>
        </header>

        <div className="mt-6 flex gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
          <p>Approving records your authorisation for the proposal. It does not execute the operation yet. Execution will remain disabled until a separate, permission-checked executor is implemented.</p>
        </div>

        {proposalError ? (
          <p role="alert" className="mt-5 rounded-xl border border-line bg-surface p-4 text-sm text-muted">Approval records could not be loaded. Confirm the AI workflow migration has been applied.</p>
        ) : proposals.length ? (
          <section className="mt-7 space-y-3">
            {proposals.map((proposal) => {
              const payload = proposal.proposed_payload ?? {};
              const reason = typeof payload.reason === "string" ? payload.reason : "No explanation was supplied.";
              const confidence = typeof payload.confidence === "string" ? payload.confidence : "not specified";
              const suggestedPriority = typeof payload.priority === "string" ? payload.priority : null;
              const currentPriority = typeof payload.current_priority === "string" ? payload.current_priority : null;
              const engine = typeof payload.engine === "string" ? payload.engine : "NEXORA AI";
              const active = proposal.status === "pending" && new Date(proposal.expires_at).getTime() > Date.now();

              return (
                <article key={proposal.id} className="rounded-2xl border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{readable(proposal.action)}</p>
                      <h2 className="mt-1 font-display text-lg font-bold">{readable(proposal.resource_type)} · {proposal.resource_id.slice(0, 8)}</h2>
                    </div>
                    <span className="rounded-full bg-canvas px-3 py-1.5 text-xs font-semibold capitalize text-muted">{readable(proposal.status)}</span>
                  </div>
                  {suggestedPriority ? (
                    <div className="mt-4 rounded-xl bg-canvas p-4">
                      <p className="text-xs text-muted">Suggested priority</p>
                      <p className="mt-1 text-sm font-semibold capitalize">{currentPriority ?? "Current"} → {suggestedPriority}</p>
                    </div>
                  ) : null}
                  <p className="mt-3 text-sm leading-6 text-muted">{reason}</p>
                  <p className="mt-3 text-xs text-muted">{engine} · {confidence} confidence · Expires {new Date(proposal.expires_at).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" })}</p>
                  {active ? (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                      <ActionButton action={approveAiProposalAction.bind(null, proposal.id)} variant="primary" size="sm" confirmText="Record approval? This will not execute the operation.">Approve proposal</ActionButton>
                      <ActionButton action={rejectAiProposalAction.bind(null, proposal.id)} variant="secondary" size="sm" confirmText="Reject this AI proposal?">Reject</ActionButton>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>
        ) : (
          <div className="mt-7 rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
            <ClipboardCheck className="mx-auto size-8 text-muted" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-bold">No AI proposals yet</h2>
            <p className="mt-1 text-sm text-muted">{proposalError ? "The approval inbox is unavailable." : "When the AI worker raises a proposal, it will appear here for manager review."}</p>
          </div>
        )}
      </div>
    </main>
  );
}
