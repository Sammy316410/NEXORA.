import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ScrollText } from "lucide-react";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/tenant-access";

export const metadata = { title: "Platform audit log | NEXORA", robots: { index: false, follow: false }, referrer: "no-referrer" };

type AuditEntry = {
  id: number;
  organization_id: string | null;
  hotel_id: string | null;
  actor_user_id: string | null;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export default async function PlatformAuditPage() {
  const platformAccess = await requirePlatformAdmin(["super_admin", "support"]);
  const { data, error } = await db().from("audit_logs")
    .select("id, organization_id, hotel_id, actor_user_id, actor_type, action, resource_type, resource_id, outcome, metadata, created_at")
    .order("created_at", { ascending: false }).limit(200);
  if (error) {
    console.error("[platform] audit log query failed", error);
    redirect("/platform?error=audit_unavailable");
  }
  const entries = (data ?? []) as AuditEntry[];

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/platform" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> Platform control
        </Link>
        <header className="mt-7">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · GOVERNANCE</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Platform audit log</h1>
          <p className="mt-2 text-sm text-muted">Latest {entries.length} recorded events across organisations and properties. Read-only.</p>
        </header>
        <div className="mt-6 space-y-3">
          {entries.length ? entries.map((entry) => (
            <article key={entry.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ScrollText className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-bold">{entry.action.replaceAll("_", " ")}</h2>
                    <p className="mt-1 text-xs text-muted">{entry.actor_type} · {entry.resource_type}{entry.resource_id ? ` · ${entry.resource_id}` : ""}</p>
                    <p className="mt-1 text-xs text-muted">Organisation: {entry.organization_id ?? "Platform"} · Hotel: {entry.hotel_id ?? "—"}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold capitalize">{entry.outcome}</p>
                  <p className="mt-1 text-xs text-muted">{new Date(entry.created_at).toLocaleString()}</p>
                </div>
              </div>
              {platformAccess.role === "super_admin" && Object.keys(entry.metadata ?? {}).length ? (
                <pre className="mt-3 overflow-x-auto rounded-xl bg-canvas p-3 text-xs text-muted">{JSON.stringify(entry.metadata, null, 2)}</pre>
              ) : null}
            </article>
          )) : <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">No audit entries yet.</div>}
        </div>
      </div>
    </main>
  );
}
