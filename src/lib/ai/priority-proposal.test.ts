import test from "node:test";
import assert from "node:assert/strict";
import { getPriorityEscalationSuggestion } from "./priority-proposal";
import type { Suggestion } from "./rules";

const suggestion = (
  serviceId: string,
  priority: Suggestion["priority"],
  confidence: Suggestion["confidence"] = "high",
): Suggestion => ({ serviceId, priority, confidence, quantity: 1, note: null });

test("only escalates from confident suggestions for the request's own service", () => {
  const items = [
    suggestion("extra-towels", "normal"),
    suggestion("leak", "urgent"),
  ];
  assert.equal(getPriorityEscalationSuggestion("extra-towels", items, "normal"), null);
});

test("proposes a higher priority for the matching service", () => {
  assert.equal(getPriorityEscalationSuggestion("leak", [suggestion("leak", "urgent")], "normal"), "urgent");
});

test("does not escalate on low confidence or unchanged/lower priority", () => {
  assert.equal(getPriorityEscalationSuggestion("leak", [suggestion("leak", "urgent", "low")], "normal"), null);
  assert.equal(getPriorityEscalationSuggestion("leak", [suggestion("leak", "high")], "urgent"), null);
  assert.equal(getPriorityEscalationSuggestion("leak", [suggestion("leak", null)], "normal"), null);
});

test("fails closed for invalid current priorities and unmatched services", () => {
  assert.equal(getPriorityEscalationSuggestion("leak", [suggestion("leak", "urgent")], "unknown"), null);
  assert.equal(getPriorityEscalationSuggestion("towels", [suggestion("leak", "urgent")], "normal"), null);
});
