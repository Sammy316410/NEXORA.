import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getAccessibleHotels, getOrganizationAccess } from "@/lib/tenant-access";
import { addHotelToOrganization } from "@/app/actions/owner-onboarding";

export const metadata = { title: "Add a property | NEXORA" };

export default async function AddPropertyPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const hotels = await getAccessibleHotels();
  if (!hotels.length) redirect("/onboarding");
  const organizationIds = [...new Set(hotels.map((hotel) => hotel.organization_id))];
  const accesses = await Promise.all(organizationIds.map((id) => getOrganizationAccess(id)));
  const manageableIds = accesses
    .filter((access) => access && ["owner", "admin"].includes(access.role))
    .map((access) => access!.organizationId);
  if (!manageableIds.length) redirect("/portfolio");

  const { data: organizations, error: organizationsError } = await db()
    .from("organizations").select("id, name").in("id", manageableIds).order("name");
  if (organizationsError || !organizations?.length) redirect("/portfolio");

  return (
    <main className="min-h-dvh bg-canvas px-5 py-10 text-ink">
      <div className="mx-auto max-w-2xl">
        <Link href="/portfolio" className="text-sm font-semibold text-muted underline">← Back to portfolio</Link>
        <p className="mt-8 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · PORTFOLIO</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Add another property</h1>
        <p className="mt-3 text-sm leading-6 text-muted">The new hotel will join your existing organisation. Your current properties and their teams remain separate, and you can assign managers to each hotel.</p>
        {error ? <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">Please check the property details and try again.</p> : null}
        <form action={addHotelToOrganization} className="mt-7 grid gap-4 rounded-3xl border border-line bg-surface p-6 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Add to organisation
            <select required name="organizationId" defaultValue={organizations[0].id} className="h-12 rounded-xl border border-line bg-canvas px-3">
              {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Hotel name
            <input required maxLength={100} name="hotelName" placeholder="e.g. The Meridian Abuja" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Display name <span className="font-normal text-muted">Optional</span>
            <input maxLength={32} name="shortName" placeholder="Short name" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Currency
            <select name="currency" defaultValue="NGN" className="h-12 rounded-xl border border-line bg-canvas px-3">
              <option value="NGN">NGN — Nigerian naira</option>
              <option value="USD">USD — US dollar</option>
              <option value="GBP">GBP — Pound sterling</option>
              <option value="EUR">EUR — Euro</option>
              <option value="CAD">CAD — Canadian dollar</option>
              <option value="GHS">GHS — Ghanaian cedi</option>
              <option value="KES">KES — Kenyan shilling</option>
              <option value="ZAR">ZAR — South African rand</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Address <span className="font-normal text-muted">Optional</span>
            <input maxLength={200} name="address" placeholder="Street, city, country" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Time zone
            <select name="timezone" defaultValue="Africa/Lagos" className="h-12 rounded-xl border border-line bg-canvas px-3">
              <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
              <option value="America/Toronto">America/Toronto</option>
              <option value="Europe/Paris">Europe/Paris</option>
              <option value="Africa/Nairobi">Africa/Nairobi</option>
              <option value="Africa/Accra">Africa/Accra</option>
              <option value="Asia/Dubai">Asia/Dubai</option>
            </select>
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className="w-full rounded-full bg-ink px-5 py-3.5 text-sm font-semibold text-white">Add property to my organisation</button>
          </div>
        </form>
      </div>
    </main>
  );
}
