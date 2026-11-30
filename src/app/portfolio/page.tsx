import Link from "next/link";
import { Building2, MapPin, ArrowRight, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { getAccessibleHotels, getOrganizationAccess, getPlatformAccess } from "@/lib/tenant-access";
import { selectHotel } from "@/app/actions/tenant";
import { signOut } from "@/app/actions/staff";

export const metadata = { title: "Hotel portfolio | NEXORA" };

export default async function PortfolioPage() {
  const [hotels, platformAccess] = await Promise.all([getAccessibleHotels(), getPlatformAccess()]);
  const organizationIds = [...new Set(hotels.map((hotel) => hotel.organization_id))];
  const [organizationAccesses, organizationRows] = await Promise.all([
    Promise.all(organizationIds.map((id) => getOrganizationAccess(id))),
    organizationIds.length
      ? db().from("organizations").select("id, name").in("id", organizationIds)
      : Promise.resolve({ data: [] }),
  ]);
  const organizationNames = new Map((organizationRows.data ?? []).map((organization) => [organization.id, organization.name]));
  const canAddProperty = organizationAccesses.some((access) => access && ["owner", "admin"].includes(access.role));

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Hotel portfolio</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Properties connected to your account. Organisation leaders can manage a group of hotels with one login.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {platformAccess?.role === "super_admin" ? (
              <Link href="/platform" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-surface">Platform control</Link>
            ) : platformAccess?.role === "support" ? (
              <Link href="/platform/audit" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-surface">Platform audit</Link>
            ) : null}
            <form action={signOut}>
              <button type="submit" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-surface">Sign out</button>
            </form>
          </div>
        </header>

        <section className="mt-8">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold">Your properties</h2>
              <p className="mt-1 text-sm text-muted">{hotels.length} {hotels.length === 1 ? "hotel" : "hotels"} available to this account</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted">
              <ShieldCheck className="size-4" aria-hidden="true" /> Membership-scoped access
            </span>
            {canAddProperty ? (
              <Link href="/portfolio/add" className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white">
                + Add property
              </Link>
            ) : null}
          </div>
          </div>

          {hotels.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {hotels.map((hotel) => (
                <article key={hotel.id} className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-canvas">
                    <Building2 className="size-5 text-muted" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold">{hotel.name}</h3>
                  <p className="mt-1 text-sm text-muted">{hotel.short_name}</p>
                  <p className="mt-1 text-xs text-muted">Organisation · {organizationNames.get(hotel.organization_id) ?? "Organisation"}</p>
                  {hotel.address ? (
                    <p className="mt-4 flex items-start gap-2 text-sm text-muted">
                      <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {hotel.address}
                    </p>
                  ) : null}
                  <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
                    <span>{hotel.currency} · {hotel.timezone}</span>
                    <span className="font-semibold">Access verified</span>
                  </div>
                  <form action={selectHotel} className="mt-4">
                    <input type="hidden" name="hotelId" value={hotel.id} />
                    <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
                      Open property <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                  </form>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
              <Building2 className="mx-auto size-8 text-muted" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-bold">No properties linked yet</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                Sign in with an account that has an organisation or hotel membership to see its properties here.
              </p>
              <Link href="/onboarding" className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">
                Set up a hotel <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
