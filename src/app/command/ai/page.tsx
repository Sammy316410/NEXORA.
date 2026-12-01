import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck, Sparkles, LockKeyhole, ClipboardCheck, BrainCircuit, ClipboardList } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import { getOverview, getInsights } from "@/lib/stats";
import { shiftSummary } from "@/lib/ai/summary";
import type { Hotel, Staff } from "@/lib/types";

export const metadata = { title: "AI CORE | NEXORA COMMAND", robots: { index: false, follow: false }, referrer: "no-referrer" };

const controls = [
  { title: "Request classification", mode: "Automatic analysis", detail: "Claude or fallback rules can classify guest requests. Low-confidence results are flagged for review." },
  { title: "Shift summaries", mode: "Automatic analysis", detail: "Summaries use verified operational figures and do not change hotel records." },
  { title: "Assignment recommendations", mode: "Recommendation only", detail: "AI may suggest a team or staff member; a manager remains responsible for assignment." },
  { title: "Check-in and check-out", mode: "Manager approval", detail: "AI cannot complete a guest's arrival or departure without explicit manager approval and normal business-rule checks." },
  { title: "Room status changes", mode: "Manager approval", detail: "AI cannot override occupancy, readiness, or maintenance status on its own." },
  { title: "Payments, refunds and permissions", mode: "Human controlled", detail: "AI cannot collect or refund money, grant access, or change staff and tenant permissions." },
];

export default async function CommandAIPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");

  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");
  const canView = ["owner", "admin", "executive", "property_manager"].includes(access.organizationRole ?? "") ||
    access.hotelRole === "hotel_manager";
  if (!canView) redirect("/staff");

  const [{ data: hotelRow, error: hotelError }, { data: staffRows, error: staffError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    db().from("staff").select("*").eq("hotel_id", hotelId),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");

  const hotel = hotelRow as Hotel;
  const staff = (staffRows ?? []) as Staff[];
  const [overview, insights] = await Promise.all([getOverview(hotel, staff), getInsights(hotel)]);
  const summary = await shiftSummary(hotel, overview, insights);

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · CONTROLLED INTELLIGENCE</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight">AI CORE</h1>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
              <ShieldCheck className="size-4" aria-hidden="true" /> Policy guarded
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">{hotel.name} · AI analysis and automation boundaries</p>
        </header>

        <section className="mt-7 rounded-2xl bg-ink p-6 text-white">
          <div className="flex items-center gap-2">
            <BrainCircuit className="size-5" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Shift intelligence</h2>
          </div>
          <p className="mt-2 text-sm text-white/65">
            Generated from {summary.basedOn} guest requests in the last 7 days · {summary.engine === "claude" ? "Claude" : "Rules-based fallback"} · {new Date(summary.generatedAt).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" })}
          </p>
          <ul className="mt-5 space-y-3">
            {summary.lines.map((line, index) => (
              <li key={index} className="flex gap-3 text-sm leading-6 text-white/90">
                <Sparkles className="mt-1 size-4 shrink-0 text-white/60" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          <div className="flex items-center gap-2">
            <LockKeyhole className="size-5 text-muted" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Automation permissions</h2>
          </div>
          <p className="mt-1 text-sm text-muted">AI is deliberately limited to approved workflows. Every action still passes through the hotel&apos;s authenticated server-side permissions.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {controls.map((item) => (
              <article key={item.title} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold">{item.title}</h3>
                  <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted">{item.mode}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">{item.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ClipboardList className="size-5 text-muted" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-bold">Manager approval inbox</h2>
                <p className="mt-1 text-sm text-muted">Review and record decisions on AI-proposed operational changes.</p>
              </div>
            </div>
            <Link href="/command/ai/approvals" className="rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white">Open approvals</Link>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="size-5 text-muted" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold">Execution status</h2>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            The policy evaluator and guardrail tests are in the codebase. This screen currently provides operational intelligence and documents the approval model; event-driven execution, persistent approval records and live automation are not enabled yet.
          </p>
        </section>
      </div>
    </main>
  );
}
