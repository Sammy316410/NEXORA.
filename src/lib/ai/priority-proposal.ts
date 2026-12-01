import type { Priority } from "@/lib/types";
import type { Suggestion } from "./rules";

const PRIORITY_RANK: Record<Priority, number> = {
  low: 0,
  normal: 1,
  high: 2,
  urgent: 3,
};

function isPriority(value: unknown): value is Priority {
  return value === "low" || value === "normal" || value === "high" || value === "urgent";
}

/** Only consider confident classifier results for the exact service on this request. */
export function getPriorityEscalationSuggestion(
  requestServiceId: string,
  suggestions: Suggestion[],
  currentPriority: unknown,
): Priority | null {
  if (!isPriority(currentPriority)) return null;
  const relevant = suggestions.filter((item) => item.serviceId === requestServiceId);
  if (!relevant.length || relevant.some((item) => item.confidence === "low")) return null;
  const priorities = relevant.map((item) => item.priority).filter(isPriority);
  if (!priorities.length) return null;
  const highest = priorities.reduce((best, candidate) =>
    PRIORITY_RANK[candidate] > PRIORITY_RANK[best] ? candidate : best,
  currentPriority);
  return PRIORITY_RANK[highest] > PRIORITY_RANK[currentPriority] ? highest : null;
}
