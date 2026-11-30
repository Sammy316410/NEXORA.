import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Building2, ArrowLeft, ShieldCheck, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import type { Hotel } from "@/lib/types";

export const metadata = { title: "NEXORA COMMAND | Property" };

export default async function CommandPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");

  // Re-check membership on every request; a stale cookie never grants access.
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const { data, error } = await db()
    .from("hotels")
    .select("*")
    .eq("id", hotelId)
    .eq("organization_id", access.organizationId)
    .maybeSingle();

  if (error || !data) redirect("/portfolio");
  const hotel = data as Hotel;

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/portfolio" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> All properties
        </Link>

        <section className="mt-8 rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-canvas">
            <Building2 className="size-6 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND · ACTIVE PROPERTY</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">{hotel.name}</h1>
          <p className="mt-2 text-sm text-muted">{hotel.short_name}</p>
          {hotel.address ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-muted">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {hotel.address}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5 text-sm">
            <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted">
              <ShieldCheck className="size-4" aria-hidden="true" /> Access re-verified
            </span>
            <span className="text-muted">{hotel.currency} · {hotel.timezone}</span>
            <span className="text-muted">Your property context is selected.</span>
          </div>
        </section>

        <div className="mt-6">
          <Link href="/command/invitations" className="inline-flex rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-canvas">
            Manage team access
          </Link>
        </div>

        <section className="mt-6 rounded-2xl border border-dashed border-line p-6">
          <h2 className="font-display text-lg font-bold">Property workspace</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            This is the verified property context. The existing staff dashboard remains separate while its
            actions are migrated to the new organisation and property permission model. This prevents an
            organisation owner login from inheriting staff-only permissions.
          </p>
          <Link href="/portfolio" className="mt-5 inline-flex rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">
            Switch property
          </Link>
        </section>
      </div>
    </main>
  );
}
