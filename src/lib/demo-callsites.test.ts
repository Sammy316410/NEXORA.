import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Regression guard for all three demo paths: none may read NEXORA_DEMO_MODE directly again.
test("the mobile login, mobile config and demo launcher use demoModeEnabled()", () => {
  const root = join(import.meta.dirname, "..");
  for (const rel of ["app/api/mobile/login/route.ts", "app/api/mobile/config/route.ts", "app/demo/page.tsx"]) {
    const src = readFileSync(join(root, rel), "utf8");
    const code = src.split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*")).join("\n");
    assert.match(code, /demoModeEnabled\(\)/, `${rel} should call demoModeEnabled()`);
    assert.doesNotMatch(code, /process\.env\.NEXORA_DEMO_MODE/, `${rel} must not read NEXORA_DEMO_MODE directly`);
  }
});
