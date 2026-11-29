import type { NextConfig } from "next";

// Baseline response headers for every route.
//
// Content-Security-Policy-Report-Only is on, but nothing enforces a CSP yet. Violations
// are posted to /api/csp-report and logged. Enforcing needs a review of those reports
// across the guest, staff, manager and payment-return pages, and then a move from
// 'unsafe-inline' scripts to per-request nonces. See README, "Content-Security-Policy".
const isDev = process.env.NODE_ENV !== "production";

/** Supabase's HTTP origin and websocket origin (Realtime), from the public URL. */
function supabaseOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];
  try {
    const origin = new URL(raw).origin;
    return [origin, origin.replace(/^http/, "ws")];
  } catch {
    return [];
  }
}

const cspReportOnly = [
  "default-src 'self'",
  // Next.js inlines hydration scripts, so stage 1 allows 'unsafe-inline'. Stage 2: nonces.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${["'self'", ...supabaseOrigins()].join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
  // A server action that redirects to Paystack's hosted checkout is a form navigation.
  "form-action 'self' https://checkout.paystack.com",
  "frame-ancestors 'self'",
  "report-uri /api/csp-report",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
];

// NEXORA is almost entirely per-user, live data (guest stays, staff tasks, the
// manager's request board), so it uses Next.js's classic dynamic rendering.
// Cache Components is left off on purpose; see README "Architecture notes".
const nextConfig: NextConfig = {
  // Dev only: lets a second staff role run on http://127.0.0.1:<port> in the same
  // browser (a different host = a separate sign-in), next to localhost.
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    // Pin the workspace root to this repo (a stray lockfile higher up confuses detection).
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
