import type { NextConfig } from "next";

// Baseline response headers for every route. A Content-Security-Policy is not set
// yet: it needs nonces and testing against the real pages, so it is planned for a
// later phase rather than guessed at here.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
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
