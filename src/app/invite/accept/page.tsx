import Link from "next/link";
import { acceptTenantInvitation } from "@/app/actions/invitations";

export const metadata = { title: "Accept invitation | NEXORA" };

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const validToken = Boolean(token && /^[a-f0-9]{64}$/.test(token));

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10 text-ink">
      <section className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · ACCESS</p>
        <h1 className="mt-3 font-display text-2xl font-extrabold">Accept your invitation</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Sign in first with the email address the invitation was sent to. Access is checked against that email and the invitation’s expiry.</p>
        {validToken ? (
          <form action={acceptTenantInvitation} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button type="submit" className="w-full rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white">Accept invitation</button>
          </form>
        ) : (
          <p role="alert" className="mt-5 rounded-xl bg-alert-bg p-3 text-sm text-alert">This invitation link is invalid or incomplete.</p>
        )}
        <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-muted underline">Go to sign in</Link>
      </section>
    </main>
  );
}
