/**
 * NEXORA AI CORE guardrails.
 *
 * This is a policy evaluator, not an executor. Every mutation must still pass
 * through its normal authenticated server action and tenant/role checks.
 */
export type AutomationAction =
  | "classify_guest_request"
  | "summarize_operations"
  | "recommend_assignment"
  | "assign_request"
  | "escalate_priority"
  | "send_guest_message"
  | "check_in_guest"
  | "check_out_guest"
  | "change_room_status"
  | "collect_payment"
  | "refund_payment"
  | "change_staff_permissions"
  | "change_tenant_settings";

export type AutomationDecision = "automatic" | "approval_required" | "blocked";

export interface AutomationContext {
  /** Must be true only after the caller has verified the signed-in actor's hotel access. */
  propertyAccessVerified: boolean;
  /** Verified tenant-owned event for a system worker; never substitutes for a human actor. */
  systemEventVerified?: boolean;
  /** Confidence emitted by the classifier; unknown/low confidence must not drive actions. */
  confidence?: "high" | "medium" | "low";
  /** Whether a manager explicitly approved this exact proposed action. */
  managerApproved?: boolean;
  /** Whether the guest message uses a hotel-approved template. */
  approvedTemplate?: boolean;
}

export interface AutomationPolicyResult {
  decision: AutomationDecision;
  reason: string;
}

const READ_ONLY_ACTIONS = new Set<AutomationAction>([
  "classify_guest_request",
  "summarize_operations",
  "recommend_assignment",
]);

const APPROVAL_ACTIONS = new Set<AutomationAction>([
  "assign_request",
  "escalate_priority",
  "send_guest_message",
  "check_in_guest",
  "check_out_guest",
  "change_room_status",
]);

const BLOCKED_ACTIONS = new Set<AutomationAction>([
  "collect_payment",
  "refund_payment",
  "change_staff_permissions",
  "change_tenant_settings",
]);

/**
 * Decide whether AI may proceed to a workflow stage.
 * "automatic" means the non-mutating analysis may run; it never authorizes DB writes.
 */
export function evaluateAutomationPolicy(
  action: AutomationAction,
  context: AutomationContext,
): AutomationPolicyResult {
  if (!context.propertyAccessVerified && !context.systemEventVerified) {
    return { decision: "blocked", reason: "Verified access to the active property is required." };
  }

  if (BLOCKED_ACTIONS.has(action)) {
    return { decision: "blocked", reason: "This action is outside AI authority and must remain a human-controlled operation." };
  }

  if (READ_ONLY_ACTIONS.has(action)) {
    if (context.confidence === "low") {
      return { decision: "approval_required", reason: "Low-confidence output must be reviewed before it influences operations." };
    }
    return { decision: "automatic", reason: "Read-only analysis is allowed; no operational record is changed." };
  }

  if (APPROVAL_ACTIONS.has(action)) {
    if (action === "send_guest_message") {
      if (context.approvedTemplate && context.managerApproved) {
        return { decision: "automatic", reason: "A manager approved this message and its hotel-approved template." };
      }
      return { decision: "approval_required", reason: "Guest messages require both manager approval and a hotel-approved template." };
    }
    if (context.managerApproved) {
      return { decision: "automatic", reason: "A manager approved this exact action; the normal server action must still recheck permissions and business rules." };
    }
    return { decision: "approval_required", reason: "A manager must approve this operational change before execution." };
  }

  return { decision: "blocked", reason: "Unknown actions fail closed." };
}
