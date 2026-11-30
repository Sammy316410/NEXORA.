import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { registerOwnerAccount } from "@/app/actions/owner-onboarding";
import { NexoraLogo } from "@/components/brand";

export const metadata = { title: "Create your NEXORA account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/onboarding");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10 text-ink">
      <section className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-sm">
        <NexoraLogo />
        <p className="mt-8 text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · OWNER ACCESS</p>
        <h1 className="mt-2 font-display text-2xl font-extrabold">Create your account</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Start with one secure owner account. You can register one hotel now and add more properties to your organisation later.</p>
        {error ? <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">{error === "details" ? "Enter a valid email and a password of at least 8 characters." : "We couldn't create that account. Check the details or try signing in."}</p> : null}
        <form action={registerOwnerAccount} className="mt-6 space-y-4">
          <label className="grid gap-1.5 text-sm font-medium">Email address
            <input required type="email" name="email" autoComplete="email" placeholder="you@example.com" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Password
            <input required minLength={8} type="password" name="password" autoComplete="new-password" className="h-12 rounded-xl border border-line bg-canvas px-3" />
          </label>
          <button type="submit" className="w-full rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white">Create owner account</button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-ink underline">Sign in</Link></p>
      </section>
    </main>
  );
}
