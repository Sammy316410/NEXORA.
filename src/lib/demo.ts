// One definition of "demo mode" for the whole app.
//
// Demo mode opens a passwordless staff launcher, a data reset and a stand-in
// actor for the Workpeg bridge. None of that belongs on a deployment that holds
// real data, so in production it needs a second, explicit opt-in:
//
//   NEXORA_DEMO_MODE=true                    demo mode (local and staging)
//   NEXORA_ALLOW_DEMO_IN_PRODUCTION=true     also required when NODE_ENV=production
//
// A stray NEXORA_DEMO_MODE=true on a live deployment therefore does nothing.

type Env = Record<string, string | undefined>;

export function demoModeEnabled(env: Env = process.env): boolean {
  if (env.NEXORA_DEMO_MODE !== "true") return false;
  if (env.NODE_ENV === "production" && env.NEXORA_ALLOW_DEMO_IN_PRODUCTION !== "true") return false;
  return true;
}
