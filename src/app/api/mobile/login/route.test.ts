import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// mobile-auth.ts imports "server-only", which Next resolves internally; it is not an installed package,
// so plain Node cannot load it. Answer that one import with an empty module so the real route handler
// can be imported and called. The tests below only exercise paths that refuse before any database call.
const nodeModule = createRequire(import.meta.url)("node:module") as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};
const originalLoad = nodeModule._load;
nodeModule._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};

const KEYS = [
  "NODE_ENV", "NEXORA_DEMO_MODE", "NEXORA_ALLOW_DEMO_IN_PRODUCTION",
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

// Next's types declare NODE_ENV read-only on process.env, so a plain `process.env[k] = ...` does not
// compile. This is the same object, typed as a plain string map, so every key can be set and restored.
const env: Record<string, string | undefined> = process.env;

async function withEnv<T>(overrides: Partial<Record<(typeof KEYS)[number], string>>, fn: () => Promise<T>): Promise<T> {
  const saved = Object.fromEntries(KEYS.map((k) => [k, env[k]]));
  for (const k of KEYS) delete env[k];
  Object.assign(env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1", // never contacted: every case below refuses first
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
    ...overrides,
  });
  try {
    return await fn();
  } finally {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete env[k];
      else env[k] = saved[k];
    }
  }
}

async function demoLogin(overrides: Parameters<typeof withEnv>[0]) {
  const { POST } = await import("./route");
  return withEnv(overrides, async () => {
    const res = await POST(new Request("http://x/api/mobile/login", { method: "POST", body: JSON.stringify({ demo: "amaka" }) }));
    return { status: res.status, body: (await res.json()) as { error?: string } };
  });
}

test("mobile demo login is refused when demo mode is off", async () => {
  const r = await demoLogin({ NODE_ENV: "development" });
  assert.equal(r.status, 403);
  assert.match(r.body.error ?? "", /switched off/);
});

test("mobile demo login is refused in production with only NEXORA_DEMO_MODE=true", async () => {
  const r = await demoLogin({ NODE_ENV: "production", NEXORA_DEMO_MODE: "true" });
  assert.equal(r.status, 403);
  assert.match(r.body.error ?? "", /switched off/);
});

test("mobile demo login stays refused in production when the opt-in is not exactly \"true\"", async () => {
  const r = await demoLogin({ NODE_ENV: "production", NEXORA_DEMO_MODE: "true", NEXORA_ALLOW_DEMO_IN_PRODUCTION: "yes" });
  assert.equal(r.status, 403);
});

test("mobile demo login is not blocked by the guard when production opt-in is explicit", async () => {
  // It passes the guard, then fails at the (unreachable) database, which is not a 403.
  const r = await demoLogin({ NODE_ENV: "production", NEXORA_DEMO_MODE: "true", NEXORA_ALLOW_DEMO_IN_PRODUCTION: "true" });
  assert.notEqual(r.status, 403);
});

test("normal email/password sign-in does not depend on demo mode", async () => {
  const { POST } = await import("./route");
  await withEnv({ NODE_ENV: "production" }, async () => {
    const res = await POST(new Request("http://x/api/mobile/login", { method: "POST", body: JSON.stringify({ email: "", password: "" }) }));
    assert.equal(res.status, 400); // validation, not the demo guard
  });
});
