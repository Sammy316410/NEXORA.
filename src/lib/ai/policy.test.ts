import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAutomationPolicy } from "./policy";

const verified = { propertyAccessVerified: true as const };

test("read-only AI analysis can run without changing operational records", () => {
  assert.equal(evaluateAutomationPolicy("classify_guest_request", { ...verified, confidence: "high" }).decision, "automatic");
  assert.equal(evaluateAutomationPolicy("summarize_operations", verified).decision, "automatic");
  assert.equal(evaluateAutomationPolicy("recommend_assignment", { ...verified, confidence: "medium" }).decision, "automatic");
});

test("low-confidence analysis requires human review", () => {
  assert.equal(evaluateAutomationPolicy("classify_guest_request", { ...verified, confidence: "low" }).decision, "approval_required");
});

test("every action fails closed without verified property access", () => {
  assert.equal(evaluateAutomationPolicy("classify_guest_request", { propertyAccessVerified: false }).decision, "blocked");
  assert.equal(evaluateAutomationPolicy("check_in_guest", { propertyAccessVerified: false, managerApproved: true }).decision, "blocked");
});

test("mutating hotel operations require approval", () => {
  for (const action of ["assign_request", "escalate_priority", "check_in_guest", "check_out_guest", "change_room_status"] as const) {
    assert.equal(evaluateAutomationPolicy(action, verified).decision, "approval_required");
    assert.equal(evaluateAutomationPolicy(action, { ...verified, managerApproved: true }).decision, "automatic");
  }
});

test("guest messaging needs both explicit approval and an approved template", () => {
  assert.equal(evaluateAutomationPolicy("send_guest_message", { ...verified, managerApproved: true }).decision, "approval_required");
  assert.equal(evaluateAutomationPolicy("send_guest_message", { ...verified, approvedTemplate: true }).decision, "approval_required");
  assert.equal(evaluateAutomationPolicy("send_guest_message", { ...verified, approvedTemplate: true, managerApproved: true }).decision, "automatic");
});

test("payments, refunds, permissions and tenant settings are never AI-authorized", () => {
  for (const action of ["collect_payment", "refund_payment", "change_staff_permissions", "change_tenant_settings"] as const) {
    assert.equal(evaluateAutomationPolicy(action, { ...verified, managerApproved: true }).decision, "blocked");
  }
});

test("verified system events may propose approval-required operations but cannot bypass blocked actions", () => {
  const systemEvent = { propertyAccessVerified: false, systemEventVerified: true };
  assert.equal(evaluateAutomationPolicy("escalate_priority", systemEvent).decision, "approval_required");
  assert.equal(evaluateAutomationPolicy("classify_guest_request", systemEvent).decision, "automatic");
  assert.equal(evaluateAutomationPolicy("refund_payment", { ...systemEvent, managerApproved: true }).decision, "blocked");
});
