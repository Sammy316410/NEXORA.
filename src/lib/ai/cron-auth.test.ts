import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isCronAuthorized } from "./cron-auth";

describe("isCronAuthorized", () => {
  it("rejects missing credentials and missing secrets", () => {
    assert.equal(isCronAuthorized(null, "secret-value"), false);
    assert.equal(isCronAuthorized("Bearer secret-value", ""), false);
    assert.equal(isCronAuthorized(null, ""), false);
  });

  it("accepts the exact bearer token", () => {
    assert.equal(isCronAuthorized("Bearer secret-value", "secret-value"), true);
  });

  it("rejects wrong tokens and malformed authorization headers", () => {
    assert.equal(isCronAuthorized("Bearer wrong-value", "secret-value"), false);
    assert.equal(isCronAuthorized("secret-value", "secret-value"), false);
    assert.equal(isCronAuthorized("Bearer secret-value ", "secret-value"), false);
  });
});
