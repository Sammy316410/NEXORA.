// Which gateway NEXORA uses is pure configuration:
//
//   PAYMENT_PROVIDER=sandbox              built-in sandbox gateway, no keys, no real money
//     outside production only, unless PAYMENTS_ALLOW_SANDBOX=true
//   PAYMENT_PROVIDER=paystack             Paystack, using PAYSTACK_SECRET_KEY
//     sk_test_...                         Paystack test mode (sandbox)
//     sk_live_... + PAYMENTS_ALLOW_LIVE   real money; blocked unless explicitly allowed
//
// The mode (test/live) always comes from the key itself, never from a flag, so
// a test key can never take real money and a live key is refused by default.
//
// Fail closed: an unset or unknown provider never falls back to the sandbox in
// production, because sandbox "payments" look successful but never reach a bank.
// Outside production an unset provider still means the sandbox, so local
// development works without any keys.

export type ProviderId = "sandbox" | "paystack";

type Env = Record<string, string | undefined>;

export interface PaymentsConfig {
  providerId: ProviderId;
  label: string;
  mode: "test" | "live";
  currency: string;
  appUrl: string;
  webhookUrl: string;
  /** Set when the configuration can't take payments; the UI shows it and checkout is refused. */
  problem: string | null;
  /** Non-blocking note, e.g. the sandbox is in use because nothing was configured (development only). */
  note: string | null;
}

export function paymentsConfig(env: Env = process.env): PaymentsConfig {
  const production = env.NODE_ENV === "production";
  const requested = env.PAYMENT_PROVIDER?.trim().toLowerCase() ?? "";
  const currency = (env.PAYMENT_CURRENCY?.trim().toUpperCase() || "NGN").slice(0, 3);
  const appUrl = (env.APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");

  if (requested === "paystack") {
    const key = env.PAYSTACK_SECRET_KEY?.trim() ?? "";
    const mode = key.startsWith("sk_live_") ? "live" : "test";
    let problem: string | null = null;
    if (!key) problem = "PAYSTACK_SECRET_KEY is not set.";
    else if (!/^sk_(test|live)_/.test(key)) problem = "PAYSTACK_SECRET_KEY should start with sk_test_ or sk_live_.";
    else if (mode === "live" && env.PAYMENTS_ALLOW_LIVE !== "true") {
      problem = "A live Paystack key is set but live payments are blocked. Set PAYMENTS_ALLOW_LIVE=true to take real money.";
    }
    return {
      providerId: "paystack",
      label: "Paystack",
      mode,
      currency,
      appUrl,
      webhookUrl: `${appUrl}/api/payments/webhook/paystack`,
      problem,
      note: null,
    };
  }

  const sandbox = {
    providerId: "sandbox" as const,
    currency,
    appUrl,
    webhookUrl: `${appUrl}/api/payments/webhook/sandbox`,
  };

  if (requested === "sandbox" || (requested === "" && !production)) {
    const blocked = production && env.PAYMENTS_ALLOW_SANDBOX !== "true";
    return {
      ...sandbox,
      label: "NEXORA Sandbox",
      mode: "test",
      problem: blocked
        ? "The sandbox gateway is turned off in production because its payments are not real. Set PAYMENT_PROVIDER=paystack, or PAYMENTS_ALLOW_SANDBOX=true for a deliberate sandbox deployment."
        : null,
      note: requested === "" ? "PAYMENT_PROVIDER is not set. Using the built-in sandbox (development only)." : null,
    };
  }

  // Unset in production, or a name we don't recognise: take no payments.
  return {
    ...sandbox,
    label: "Not configured",
    mode: "test",
    problem:
      requested === ""
        ? "PAYMENT_PROVIDER is not set, so payments are off. Set it to paystack (or sandbox with PAYMENTS_ALLOW_SANDBOX=true)."
        : `Unknown PAYMENT_PROVIDER \"${requested}\", so payments are off. Use paystack or sandbox.`,
    note: null,
  };
}
