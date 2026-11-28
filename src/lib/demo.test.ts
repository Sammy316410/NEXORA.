import test from "node:test";
import assert from "node:assert/strict";
import { demoModeEnabled } from "./demo";

test("demo mode is off unless NEXORA_DEMO_MODE is exactly \"true\"", () => {
  assert.equal(demoModeEnabled({}), false);
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "false" }), false);
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "1" }), false);
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "TRUE" }), false);
});

test("demo mode works outside production with just the demo flag", () => {
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "true" }), true);
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "true", NODE_ENV: "development" }), true);
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "true", NODE_ENV: "test" }), true);
});

test("in production the demo flag alone is not enough", () => {
  assert.equal(demoModeEnabled({ NEXORA_DEMO_MODE: "true", NODE_ENV: "production" }), false);
  assert.equal(
    demoModeEnabled({ NEXORA_DEMO_MODE: "true", NODE_ENV: "production", NEXORA_ALLOW_DEMO_IN_PRODUCTION: "yes" }),
    false,
  );
});

test("in production demo mode needs both flags", () => {
  assert.equal(
    demoModeEnabled({ NEXORA_DEMO_MODE: "true", NODE_ENV: "production", NEXORA_ALLOW_DEMO_IN_PRODUCTION: "true" }),
    true,
  );
  assert.equal(demoModeEnabled({ NODE_ENV: "production", NEXORA_ALLOW_DEMO_IN_PRODUCTION: "true" }), false);
});
