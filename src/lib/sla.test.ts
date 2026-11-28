import test from "node:test";
import assert from "node:assert/strict";
import { average, clocks, dueState, dueTargetMinutes, isOpen, waitingMinutes } from "./sla";

const NOW = Date.parse("2026-11-29T10:00:00Z");
const at = (minutesFromNow: number) => new Date(NOW + minutesFromNow * 60_000).toISOString();

test("urgent work is capped at 30 minutes, other priorities keep their target", () => {
  assert.equal(dueTargetMinutes(60, "urgent"), 30);
  assert.equal(dueTargetMinutes(20, "urgent"), 20);
  assert.equal(dueTargetMinutes(60, "normal"), 60);
});

test("only pending, assigned and in-progress requests are open", () => {
  assert.equal(isOpen("pending"), true);
  assert.equal(isOpen("assigned"), true);
  assert.equal(isOpen("in_progress"), true);
  assert.equal(isOpen("completed"), false);
  assert.equal(isOpen("cancelled"), false);
  assert.equal(isOpen("awaiting_payment"), false);
});

test("dueState: no due time or a closed request has no clock", () => {
  assert.equal(dueState({ status: "pending", due_at: null }, NOW).kind, "none");
  assert.equal(dueState({ status: "completed", due_at: at(-30) }, NOW).kind, "none");
});

test("dueState: far from due is ok", () => {
  const d = dueState({ status: "pending", due_at: at(10) }, NOW);
  assert.equal(d.kind, "ok");
  assert.equal(d.label, "Due in 10 min");
});

test("dueState: within five minutes of due is soon", () => {
  const d = dueState({ status: "assigned", due_at: at(3) }, NOW);
  assert.equal(d.kind, "soon");
  assert.equal(d.label, "Due in 3 min");
  assert.equal(dueState({ status: "assigned", due_at: at(0) }, NOW).label, "Due now");
});

test("dueState: past due is overdue by the minutes late", () => {
  const d = dueState({ status: "in_progress", due_at: at(-12) }, NOW);
  assert.equal(d.kind, "overdue");
  assert.equal(d.minutes, 12);
  assert.equal(d.label, "Overdue 12 min");
});

test("waitingMinutes: flags a pending, unassigned request after five minutes", () => {
  assert.equal(waitingMinutes({ status: "pending", assignee_id: null, created_at: at(-6) }, NOW), 6);
  assert.equal(waitingMinutes({ status: "pending", assignee_id: null, created_at: at(-5) }, NOW), 5);
  assert.equal(waitingMinutes({ status: "pending", assignee_id: null, created_at: at(-4) }, NOW), null);
});

test("waitingMinutes: an owner or a later status clears the flag", () => {
  assert.equal(waitingMinutes({ status: "pending", assignee_id: "staff-1", created_at: at(-30) }, NOW), null);
  assert.equal(waitingMinutes({ status: "assigned", assignee_id: null, created_at: at(-30) }, NOW), null);
});

test("clocks: assign, response, work and resolution minutes", () => {
  const c = clocks({
    created_at: "2026-11-29T10:00:00Z",
    assigned_at: "2026-11-29T10:02:00Z",
    started_at: "2026-11-29T10:05:00Z",
    completed_at: "2026-11-29T10:20:00Z",
  });
  assert.deepEqual(c, { assign: 2, response: 5, work: 15, resolution: 20 });
});

test("clocks: stages that have not happened are null", () => {
  const c = clocks({ created_at: "2026-11-29T10:00:00Z", assigned_at: null, started_at: null, completed_at: null });
  assert.deepEqual(c, { assign: null, response: null, work: null, resolution: null });
});

test("average ignores nulls, rounds, and is null when there is nothing to average", () => {
  assert.equal(average([10, 20, null]), 15);
  assert.equal(average([1, 2]), 2);
  assert.equal(average([]), null);
  assert.equal(average([null, null]), null);
});
