import test from "node:test";
import assert from "node:assert/strict";
import { authorizeBridge, bridgeSecrets, MIN_BRIDGE_SECRET_LENGTH, redactSecrets } from "./bridge-auth";

const A = "a".repeat(40);
const B = "b".repeat(40);

test("the minimum length is 32", () => {
  assert.equal(MIN_BRIDGE_SECRET_LENGTH, 32);
});

test("no secret set: nothing is accepted", () => {
  assert.deepEqual(bridgeSecrets({}), { accepted: [], tooShort: [] });
  assert.deepEqual(bridgeSecrets({ NEXORA_BRIDGE_SECRET: "   " }), { accepted: [], tooShort: [] });
});

test("a secret under 32 characters is reported by name and never accepted", () => {
  const result = bridgeSecrets({ NEXORA_BRIDGE_SECRET: "s".repeat(31) });
  assert.deepEqual(result.accepted, []);
  assert.deepEqual(result.tooShort, ["NEXORA_BRIDGE_SECRET"]);
});

test("exactly 32 characters is accepted, and whitespace is trimmed", () => {
  assert.deepEqual(bridgeSecrets({ NEXORA_BRIDGE_SECRET: "k".repeat(32) }).accepted, ["k".repeat(32)]);
  assert.deepEqual(bridgeSecrets({ NEXORA_BRIDGE_SECRET: `  ${A}\n` }).accepted, [A]);
});

test("current and next are both accepted, current first, duplicates removed", () => {
  assert.deepEqual(bridgeSecrets({ NEXORA_BRIDGE_SECRET: A, NEXORA_BRIDGE_SECRET_NEXT: B }).accepted, [A, B]);
  assert.deepEqual(bridgeSecrets({ NEXORA_BRIDGE_SECRET: A, NEXORA_BRIDGE_SECRET_NEXT: A }).accepted, [A]);
});

test("a short NEXT does not disable a valid current secret", () => {
  const result = bridgeSecrets({ NEXORA_BRIDGE_SECRET: A, NEXORA_BRIDGE_SECRET_NEXT: "short" });
  assert.deepEqual(result.accepted, [A]);
  assert.deepEqual(result.tooShort, ["NEXORA_BRIDGE_SECRET_NEXT"]);
});

test("authorizeBridge: not configured when no valid secret exists", () => {
  assert.equal(authorizeBridge(`Bearer ${A}`, {}), "not_configured");
  assert.equal(authorizeBridge("Bearer short", { NEXORA_BRIDGE_SECRET: "short" }), "not_configured");
});

test("authorizeBridge: the correct secret passes, with any case of Bearer", () => {
  const env = { NEXORA_BRIDGE_SECRET: A };
  assert.equal(authorizeBridge(`Bearer ${A}`, env), "ok");
  assert.equal(authorizeBridge(`bearer ${A}`, env), "ok");
});

test("authorizeBridge: wrong, missing, empty and truncated secrets are refused", () => {
  const env = { NEXORA_BRIDGE_SECRET: A };
  assert.equal(authorizeBridge(`Bearer ${B}`, env), "unauthorized");
  assert.equal(authorizeBridge(null, env), "unauthorized");
  assert.equal(authorizeBridge("", env), "unauthorized");
  assert.equal(authorizeBridge("Bearer ", env), "unauthorized");
  assert.equal(authorizeBridge(`Bearer ${A.slice(0, -1)}`, env), "unauthorized");
  assert.equal(authorizeBridge(`Bearer ${A}x`, env), "unauthorized");
});

test("authorizeBridge: during a rotation either secret works, and an old one stops working after", () => {
  const both = { NEXORA_BRIDGE_SECRET: A, NEXORA_BRIDGE_SECRET_NEXT: B };
  assert.equal(authorizeBridge(`Bearer ${A}`, both), "ok");
  assert.equal(authorizeBridge(`Bearer ${B}`, both), "ok");
  // Step 3 of the rotation: B is promoted to current and NEXT is removed.
  const promoted = { NEXORA_BRIDGE_SECRET: B };
  assert.equal(authorizeBridge(`Bearer ${B}`, promoted), "ok");
  assert.equal(authorizeBridge(`Bearer ${A}`, promoted), "unauthorized");
});

test("authorizeBridge: presenting a too-short configured secret does not work", () => {
  const env = { NEXORA_BRIDGE_SECRET: "short", NEXORA_BRIDGE_SECRET_NEXT: B };
  assert.equal(authorizeBridge("Bearer short", env), "unauthorized");
  assert.equal(authorizeBridge(`Bearer ${B}`, env), "ok");
});

test("redactSecrets removes configured secrets wherever they appear", () => {
  const env = { NEXORA_BRIDGE_SECRET: A, NEXORA_BRIDGE_SECRET_NEXT: B };
  const out = redactSecrets(`failed with ${A} and again ${A}, next ${B}`, env);
  assert.equal(out, "failed with [redacted] and again [redacted], next [redacted]");
});

test("redactSecrets removes bearer tokens even if they are not configured", () => {
  assert.equal(redactSecrets("header was Bearer abc.DEF-123_xyz== ok", {}), "header was Bearer [redacted] ok");
  assert.equal(redactSecrets("authorization: bearer sk_live_whatever", {}), "authorization: Bearer [redacted]");
});

test("redactSecrets leaves ordinary text and very short settings alone", () => {
  assert.equal(redactSecrets("No request NX-1042.", { NEXORA_BRIDGE_SECRET: A }), "No request NX-1042.");
  assert.equal(redactSecrets("the room is clean", { NEXORA_BRIDGE_SECRET: "room" }), "the room is clean");
});
