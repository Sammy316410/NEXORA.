import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { localDateTimeToUtc } from "./timezone";

describe("localDateTimeToUtc", () => {
  it("converts Lagos checkout time to UTC", () => {
    assert.equal(
      localDateTimeToUtc("2026-11-30", "12:00", "Africa/Lagos"),
      "2026-11-30T11:00:00.000Z",
    );
  });

  it("respects daylight-saving time in Toronto", () => {
    assert.equal(
      localDateTimeToUtc("2026-07-15", "12:00", "America/Toronto"),
      "2026-07-15T16:00:00.000Z",
    );
    assert.equal(
      localDateTimeToUtc("2026-01-15", "12:00", "America/Toronto"),
      "2026-01-15T17:00:00.000Z",
    );
  });

  it("rejects invalid calendar values and unknown timezones", () => {
    assert.throws(() => localDateTimeToUtc("2026-02-31", "12:00", "Africa/Lagos"));
    assert.throws(() => localDateTimeToUtc("2026-11-30", "25:00", "Africa/Lagos"));
    assert.throws(() => localDateTimeToUtc("2026-11-30", "12:00", "Not/A_Timezone"));
  });
});
