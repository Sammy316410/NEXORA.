import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, Building2, ShieldCheck, Users } from "lucide-react";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/tenant-access";

export const metadata = { title: "Platform control | NEXORA", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Organization = { id: string; name: string; slug: string; created_at: string };
type Hotel = { id: string; organization_id: string; name: string; short_name: string | null };
type AuditEntry = {
  id: number;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  created_at: string;
};

export default async function PlatformPage() {
  await requirePlatformAdmin(["super_admin"]);
  const [organizationsResult, hotelsResult, membersResult, auditResult] = await Promise.all([
    db().from("organizations").select("id, name, slug, created_at").order("created_at", { ascending: false }).limit(100),
    db().from("hotels").select("id, organization_id, name, short_name").order("name").limit(500),
    db().from("organization_members").select("organization_id, user_id, role").limit(2000),
    db().from("audit_logs").select("id, actor_type, action, resource_type, resource_id, outcome, created_at").order("created_at", { ascending: false }).limit(12),
  ]);

  if (organizationsResult.error || hotelsResult.error || membersResult.error || auditResult.error) {
    console.error("[platform] overview query failed", organizationsResult.error, hotelsResult.error, membersResult.error, auditResult.error);
    redirect("/login?error=platform_data_unavailable");
  }

  const organizations = (organizationsResult.data ?? []) as Organization[];
  const hotels = (hotelsResult.data ?? []) as Hotel[];
  const memberships = membersResult.data ?? [];
  const audit = (auditResult.data ?? []) as AuditEntry[];
  const hotelCounts = new Map<string, number>();
  const memberCounts = new Map<string, number>();
  for (const hotel of hotels) hotelCounts.set(hotel.organization_id, (hotelCounts.get(hotel.organization_id) ?? 0) + 1);
  for (const member of memberships) memberCounts.set(member.organization_id, (memberCounts.get(member.organization_id) ?? 0) + 1);

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · PLATFORM OPERATIONS</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Platform control</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">Cross-tenant oversight for authorised platform administrators. Tenant operations remain isolated from this view.</p>
          </div>
          <Link href="/portfolio" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-surface">Hotel portfolio</Link>
        </header>

        <section className="mt-7 grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border border-line bg-surface p-5">
            <Building2 className="size-5 text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted">Organisations</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{organizations.length}</p>
          </article>
          <article className="rounded-2xl border border-line bg-surface p-5">
            <Building2 className="size-5 text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted">Hotels</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{hotels.length}</p>
          </article>
          <article className="rounded-2xl border border-line bg-surface p-5">
            <Users className="size-5 text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted">Organisation memberships</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{memberships.length}</p>
          </article>
        </section>

        <section className="mt-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-muted" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Tenant directory</h2>
          </div>
          <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
            {organizations.length ? organizations.map((organization) => {
              const properties = hotels.filter((hotel) => hotel.organization_id === organization.id);
              return (
                <article key={organization.id} className="border-b border-line p-5 last:border-b-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold">{organization.name}</h3>
                      <p className="mt-1 text-xs text-muted">{organization.slug} · Created {new Date(organization.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex gap-2 text-xs text-muted">
                      <span className="rounded-full bg-canvas px-3 py-1.5">{hotelCounts.get(organization.id) ?? 0} hotels</span>
                      <span className="rounded-full bg-canvas px-3 py-1.5">{memberCounts.get(organization.id) ?? 0} memberships</span>
                    </div>
                  </div>
                  {properties.length ? (
                    <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {properties.map((hotel) => (
                        <li key={hotel.id} className="rounded-xl border border-line bg-canvas p-3">
                          <p className="text-sm font-semibold">{hotel.name}</p>
                          {hotel.short_name ? <p className="mt-1 text-xs text-muted">{hotel.short_name}</p> : null}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-3 text-sm text-muted">No hotels registered.</p>}
                </article>
              );
            }) : <p className="p-6 text-sm text-muted">No organisations have been registered.</p>}
          </div>
        </section>

        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="size-5 text-muted" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold">Recent platform activity</h2>
            </div>
            <Link href="/platform/audit" className="text-sm font-semibold underline underline-offset-4">Full audit log</Link>
          </div>
          <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
            {audit.length ? audit.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 last:border-b-0">
                <div>
                  <p className="text-sm font-semibold">{entry.action.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-xs text-muted">{entry.actor_type} · {entry.resource_type}{entry.resource_id ? ` · ${entry.resource_id.slice(0, 8)}` : ""}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold capitalize">{entry.outcome}</p>
                  <p className="mt-1 text-xs text-muted">{new Date(entry.created_at).toLocaleString()}</p>
                </div>
              </div>
            )) : <p className="p-6 text-sm text-muted">No platform activity has been recorded yet.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
