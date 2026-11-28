import test from "node:test";
import assert from "node:assert/strict";
import { paymentsConfig } from "./config";

const PROD = { NODE_ENV: "production" };

test("development: nothing set falls back to the sandbox, with a note", () => {
  const cfg = paymentsConfig({});
  assert.equal(cfg.providerId, "sandbox");
  assert.equal(cfg.problem, null);
  assert.notEqual(cfg.note, null);
});

test("development: sandbox works without any extra flag", () => {
  const cfg = paymentsConfig({ PAYMENT_PROVIDER: "sandbox" });
  assert.equal(cfg.providerId, "sandbox");
  assert.equal(cfg.problem, null);
  assert.equal(cfg.note, null);
});

test("production: an unset provider refuses payments instead of using the sandbox", () => {
  const cfg = paymentsConfig({ ...PROD });
  assert.notEqual(cfg.problem, null);
  assert.match(cfg.problem ?? "", /not set/);
  assert.equal(cfg.label, "Not configured");
});

test("production: a blank provider counts as unset", () => {
  assert.notEqual(paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "   " }).problem, null);
});

test("production: sandbox is refused unless explicitly allowed", () => {
  const refused = paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "sandbox" });
  assert.notEqual(refused.problem, null);
  assert.match(refused.problem ?? "", /PAYMENTS_ALLOW_SANDBOX/);
  assert.notEqual(paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "sandbox", PAYMENTS_ALLOW_SANDBOX: "yes" }).problem, null);
  assert.equal(paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "sandbox", PAYMENTS_ALLOW_SANDBOX: "true" }).problem, null);
});

test("an unknown provider refuses payments in every environment", () => {
  for (const env of [{}, PROD]) {
    const cfg = paymentsConfig({ ...env, PAYMENT_PROVIDER: "stripe" });
    assert.notEqual(cfg.problem, null);
    assert.match(cfg.problem ?? "", /Unknown PAYMENT_PROVIDER/);
    assert.equal(cfg.label, "Not configured");
  }
});

test("provider names are case-insensitive and trimmed", () => {
  const cfg = paymentsConfig({ PAYMENT_PROVIDER: "  Paystack ", PAYSTACK_SECRET_KEY: "sk_test_abc" });
  assert.equal(cfg.providerId, "paystack");
  assert.equal(cfg.problem, null);
});

test("paystack without a key refuses payments", () => {
  const cfg = paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "paystack" });
  assert.equal(cfg.providerId, "paystack");
  assert.equal(cfg.problem, "PAYSTACK_SECRET_KEY is not set.");
});

test("paystack rejects a key with an unexpected prefix", () => {
  const cfg = paymentsConfig({ PAYMENT_PROVIDER: "paystack", PAYSTACK_SECRET_KEY: "pk_test_abc" });
  assert.match(cfg.problem ?? "", /should start with/);
});

test("paystack test key means test mode", () => {
  const cfg = paymentsConfig({ ...PROD, PAYMENT_PROVIDER: "paystack", PAYSTACK_SECRET_KEY: "sk_test_abc" });
  assert.equal(cfg.mode, "test");
  assert.equal(cfg.problem, null);
});

test("paystack live key is blocked unless PAYMENTS_ALLOW_LIVE is exactly true", () => {
  const base = { ...PROD, PAYMENT_PROVIDER: "paystack", PAYSTACK_SECRET_KEY: "sk_live_abc" };
  const blocked = paymentsConfig(base);
  assert.equal(blocked.mode, "live");
  assert.match(blocked.problem ?? "", /live payments are blocked/);
  assert.notEqual(paymentsConfig({ ...base, PAYMENTS_ALLOW_LIVE: "1" }).problem, null);
  const allowed = paymentsConfig({ ...base, PAYMENTS_ALLOW_LIVE: "true" });
  assert.equal(allowed.mode, "live");
  assert.equal(allowed.problem, null);
});

test("currency and URLs are normalised", () => {
  const cfg = paymentsConfig({ PAYMENT_CURRENCY: "ngnx", APP_URL: "https://example.test/" });
  assert.equal(cfg.currency, "NGN");
  assert.equal(cfg.appUrl, "https://example.test");
  assert.equal(cfg.webhookUrl, "https://example.test/api/payments/webhook/sandbox");
});
