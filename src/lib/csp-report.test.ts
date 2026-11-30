import test from "node:test";
import assert from "node:assert/strict";
import { summarizeCspReport } from "./csp-report";

test("legacy report: directive, blocked origin only, first path segment only", () => {
  const report = {
    "csp-report": {
      "document-uri": "https://nexora.example/g/SECRET-TOKEN-123?x=1",
      "effective-directive": "img-src",
      "blocked-uri": "https://images.example.com/hotels/a.png?sig=abc",
      disposition: "report",
    },
  };
  const lines = summarizeCspReport(JSON.stringify(report));
  assert.deepEqual(lines, ["report img-src blocked=https://images.example.com page=/g"]);
  assert.ok(!lines[0].includes("SECRET-TOKEN"));
  assert.ok(!lines[0].includes("sig="));
});

test("Reporting API format: only csp-violation entries are used", () => {
  const reports = [
    { type: "csp-violation", body: { documentURL: "https://nexora.example/dashboard/requests", effectiveDirective: "connect-src", blockedURL: "wss://abc.supabase.co/realtime/v1", disposition: "report" } },
    { type: "deprecation", body: { id: "x" } },
  ];
  assert.deepEqual(summarizeCspReport(JSON.stringify(reports)), ["report connect-src blocked=wss://abc.supabase.co page=/dashboard"]);
});

test("keywords and data/blob URLs are summarised without their contents", () => {
  const make = (blocked: string) =>
    summarizeCspReport(JSON.stringify({ "csp-report": { "document-uri": "https://n.example/guest", "violated-directive": "script-src-elem 'self'", "blocked-uri": blocked } }))[0];
  assert.equal(make("inline"), "report script-src-elem blocked=inline page=/guest");
  assert.equal(make("eval"), "report script-src-elem blocked=eval page=/guest");
  assert.equal(make("data:image/png;base64,AAAA"), "report script-src-elem blocked=data page=/guest");
  assert.equal(make("blob:https://n.example/uuid"), "report script-src-elem blocked=blob page=/guest");
  assert.equal(make("not a url"), "report script-src-elem blocked=other page=/guest");
});

test("missing fields use placeholders; a report with no directive is dropped", () => {
  assert.deepEqual(summarizeCspReport(JSON.stringify({ "csp-report": { "effective-directive": "font-src" } })), ["report font-src blocked=- page=-"]);
  assert.deepEqual(summarizeCspReport(JSON.stringify({ "csp-report": { "blocked-uri": "https://x.example" } })), []);
});

test("garbage in, nothing out", () => {
  assert.deepEqual(summarizeCspReport("not json"), []);
  assert.deepEqual(summarizeCspReport(""), []);
  assert.deepEqual(summarizeCspReport("null"), []);
  assert.deepEqual(summarizeCspReport("42"), []);
  assert.deepEqual(summarizeCspReport(JSON.stringify({ other: 1 })), []);
  assert.deepEqual(summarizeCspReport(JSON.stringify([1, "a", null])), []);
});

test("at most five lines per payload, and long values are clipped", () => {
  const one = { type: "csp-violation", body: { effectiveDirective: "img-src" + "x".repeat(500), blockedURL: "inline", documentURL: "https://n.example/" + "p".repeat(500) + "/z" } };
  const lines = summarizeCspReport(JSON.stringify(Array.from({ length: 12 }, () => one)));
  assert.equal(lines.length, 5);
  assert.ok(lines.every((l) => l.length < 150), `first line is ${lines[0].length} characters`);
});

test("newlines in a report cannot forge extra log lines", () => {
  const lines = summarizeCspReport(JSON.stringify({ "csp-report": { "effective-directive": "img-src\n[bridge] forged", "blocked-uri": "inline", "document-uri": "https://n.example/guest" } }));
  assert.equal(lines.length, 1);
  assert.ok(!lines[0].includes("\n"));
});
