import test from "node:test";
import assert from "node:assert/strict";
import { firstName, fmtAgo, fmtDuration, fmtMinor, initials, minutesBetween, todayISO } from "./format";

test("fmtDuration", () => {
  assert.equal(fmtDuration(0), "0 min");
  assert.equal(fmtDuration(13), "13 min");
  assert.equal(fmtDuration(60), "1 h");
  assert.equal(fmtDuration(65), "1 h 5 min");
  assert.equal(fmtDuration(-4), "0 min");
});

test("minutesBetween rounds to whole minutes", () => {
  assert.equal(minutesBetween("2026-11-29T10:00:00Z", "2026-11-29T10:05:29Z"), 5);
  assert.equal(minutesBetween("2026-11-29T10:00:00Z", "2026-11-29T09:55:00Z"), -5);
});

test("fmtAgo", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  assert.equal(fmtAgo(now - 20_000, now), "just now");
  assert.equal(fmtAgo(now - 6 * 60_000, now), "6 min ago");
  assert.equal(fmtAgo(now - 2 * 3_600_000, now), "2 h ago");
  assert.equal(fmtAgo(now - 24 * 3_600_000, now), "yesterday");
  assert.equal(fmtAgo(now - 72 * 3_600_000, now), "3 days ago");
});

test("money is stored in minor units: 350000 kobo is 3,500 naira", () => {
  const text = fmtMinor(350_000, "NGN");
  assert.match(text, /3,500/);
  assert.ok(!/3,500\.00/.test(text), "no decimals are shown");
});

test("names skip honorifics", () => {
  assert.equal(firstName("Mrs. Amaka Obi"), "Amaka");
  assert.equal(firstName(null), "");
  assert.equal(initials("Chief Tunde Bello"), "TB");
  assert.equal(initials("Grace"), "G");
  assert.equal(initials(undefined), "?");
});

test("todayISO uses the hotel's time zone, not the server's", () => {
  // 23:30 UTC on 28 Nov is already 29 Nov in Lagos (UTC+1), but still 28 Nov in UTC.
  const instant = Date.parse("2026-11-28T23:30:00Z");
  assert.equal(todayISO("Africa/Lagos", instant), "2026-11-29");
  assert.equal(todayISO("UTC", instant), "2026-11-28");
});
