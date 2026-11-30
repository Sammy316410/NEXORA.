import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccessibleHotels } from "@/lib/tenant-access";
import { completeOwnerOnboarding } from "@/app/actions/owner-onboarding";
import { signOut } from "@/app/actions/staff";
import { NexoraLogo } from "@/components/brand";

export const metadata = { title: "Register your hotel | NEXORA" };

export default async function OwnerOnboardingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!user.email_confirmed_at) redirect("/login?error=confirm_email");
  if ((await getAccessibleHotels()).length) redirect("/portfolio");

  return (
    <main className="min-h-dvh bg-canvas px-5 py-10 text-ink">
      <div className="mx-auto max-w-2xl">
        <NexoraLogo />
        <p className="mt-10 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · OWNER SETUP</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Let’s set up your hotel</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-muted">Your account automatically becomes the owner of a new organisation. Starting with one hotel is completely fine; you can add more properties whenever you need to.</p>

        {error ? <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">Please check the hotel details and try again.</p> : null}

        <form action={completeOwnerOnboarding} className="mt-7 grid gap-4 rounded-3xl border border-line bg-surface p-6 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Hotel name
            <input required maxLength={100} name="hotelName" placeholder="e.g. The Meridian Hotel" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Organisation or group name <span className="font-normal text-muted">Optional — defaults to your hotel name</span>
            <input maxLength={100} name="organizationName" placeholder="e.g. Meridian Hospitality" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Display name <span className="font-normal text-muted">Optional</span>
            <input maxLength={32} name="shortName" placeholder="Short hotel name" className="h-12 rounded-xl border border-line bg-canvas px-3" />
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
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Hotel address <span className="font-normal text-muted">Optional</span>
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
            <button type="submit" className="w-full rounded-full bg-ink px-5 py-3.5 text-sm font-semibold text-white">Create my hotel workspace</button>
            <p className="mt-3 text-center text-xs text-muted">You’ll become the organisation owner. No extra group setup is required.</p>
          </div>
        </form>
        <form action={signOut} className="mt-5 text-center"><button type="submit" className="text-sm font-semibold text-muted underline">Sign out and switch account</button></form>
      </div>
    </main>
  );
}
