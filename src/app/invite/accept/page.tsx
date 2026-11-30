import Link from "next/link";
import { acceptTenantInvitation } from "@/app/actions/invitations";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Accept invitation | NEXORA", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const validToken = Boolean(token && /^[a-f0-9]{64}$/.test(token));
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  const signInUrl = token
    ? `/login?next=${encodeURIComponent(`/invite/accept?token=${token}`)}`
    : "/login";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10 text-ink">
      <section className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · ACCESS</p>
        <h1 className="mt-3 font-display text-2xl font-extrabold">Accept your invitation</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Access is granted only to the email address named in the invitation, and only while the invitation is valid.</p>
        {!validToken ? (
          <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">This invitation link is invalid or incomplete.</p>
        ) : user ? (
          <form action={acceptTenantInvitation} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button type="submit" className="w-full rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white">Accept invitation</button>
          </form>
        ) : (
          <Link href={signInUrl} className="mt-6 block rounded-full bg-ink px-5 py-3 text-center text-sm font-semibold text-white">Sign in to accept</Link>
        )}
        <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-muted underline">Go to sign in</Link>
      </section>
    </main>
  );
}
