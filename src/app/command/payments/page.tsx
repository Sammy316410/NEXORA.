import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, CreditCard, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/tenant-access";
import type { Hotel } from "@/lib/types";

export const metadata = { title: "Payments | NEXORA COMMAND" };

export default async function CommandPaymentsPage() {
  const cookieStore = await cookies();
  const hotelId = cookieStore.get("nexora_active_hotel")?.value;
  if (!hotelId) redirect("/portfolio");
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const canViewFinance = ["owner", "admin", "executive", "finance_admin", "auditor"].includes(access.organizationRole ?? "") ||
    access.hotelRole === "finance_staff";
  if (!canViewFinance) redirect("/command");

  const [{ data: hotelRow, error: hotelError }, { data: payments, error: paymentError }] = await Promise.all([
    db().from("hotels").select("*").eq("id", hotelId).eq("organization_id", access.organizationId).maybeSingle(),
    db().from("payments")
      .select("id, reference, provider, mode, purpose, amount_minor, currency, status, channel, paid_at, created_at")
      .eq("hotel_id", hotelId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (hotelError || !hotelRow) redirect("/portfolio");
  const hotel = hotelRow as Hotel;
  const rows = payments ?? [];
  const successful = rows.filter((payment) => payment.status === "succeeded");
  const totalSuccessful = successful.reduce((sum, payment) => sum + Number(payment.amount_minor ?? 0), 0);
  const money = (minor: number, currency: string) => new Intl.NumberFormat("en", {
    style: "currency", currency, maximumFractionDigits: 0,
  }).format(minor / 100);

  return (
    <main className="min-h-dvh bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/command" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> COMMAND overview
        </Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-muted">NEXORA · COMMAND · FINANCE</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Payments</h1>
            <p className="mt-2 text-sm text-muted">{hotel.name} · Latest 200 payment records</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted">
            <ShieldCheck className="size-4" aria-hidden="true" /> Finance permission verified
          </span>
        </header>

        {paymentError ? (
          <p role="alert" className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">Payment records could not be loaded. Please check the database connection.</p>
        ) : null}

        <section className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-medium text-muted">Successful payments</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{successful.length}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-medium text-muted">Successful value · latest records</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{money(totalSuccessful, hotel.currency)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-medium text-muted">Test-mode records</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{rows.filter((payment) => payment.mode === "test").length}</p>
          </div>
        </section>

        <section className="mt-7 overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-2 border-b border-line p-5">
            <CreditCard className="size-5 text-muted" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold">Payment activity</h2>
              <p className="text-xs text-muted">Sandbox and live transactions are clearly labelled.</p>
            </div>
          </div>
          {rows.length ? (
            <div className="divide-y divide-line">
              {rows.map((payment) => (
                <article key={payment.id} className="grid gap-2 p-4 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{payment.reference}</p>
                    <p className="mt-1 text-xs text-muted">{payment.provider} · {payment.purpose}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{money(Number(payment.amount_minor ?? 0), payment.currency || hotel.currency)}</p>
                    <p className="mt-1 text-xs text-muted">{payment.channel || "Channel not recorded"}</p>
                  </div>
                  <div>
                    <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold capitalize text-muted">{payment.mode} mode</span>
                    <p className="mt-2 text-xs text-muted">{payment.paid_at ? new Date(payment.paid_at).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" }) : new Date(payment.created_at).toLocaleString("en", { timeZone: hotel.timezone, dateStyle: "medium", timeStyle: "short" })}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${payment.status === "succeeded" ? "bg-canvas text-ink" : "bg-alert-bg text-alert"}`}>
                    {String(payment.status).replaceAll("_", " ")}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <CreditCard className="mx-auto size-8 text-muted" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold">No payments recorded</h2>
              <p className="mt-1 text-sm text-muted">Payment activity for this hotel will appear here.</p>
            </div>
          )}
        </section>
        <p className="mt-5 text-xs text-muted">This is a payment activity ledger, not a bank settlement statement. Refunds and gateway reconciliation remain separate controls.</p>
      </div>
    </main>
  );
}
