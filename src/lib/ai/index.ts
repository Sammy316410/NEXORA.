import "server-only";
import { Anthropic, claudeAvailable, classifyWithClaude } from "./claude";
import { classifyWithRules, type Suggestion } from "./rules";
import type { Service } from "../types";

export type { Suggestion } from "./rules";

export interface Classification {
  engine: "claude" | "rules";
  items: Suggestion[];
}

/** Claude when configured, keyword rules otherwise or on any Claude failure. */
export async function classifyRequest(text: string, services: Service[], hotelName: string): Promise<Classification> {
  const guestVisible = services.filter((s) => s.active);
  if (claudeAvailable()) {
    try {
      return { engine: "claude", items: await classifyWithClaude(text, guestVisible, hotelName) };
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) {
        console.warn("[ai] Claude rate limited; using keyword rules");
      } else if (err instanceof Anthropic.APIError) {
        console.warn(`[ai] Claude API error ${err.status}; using keyword rules`);
      } else {
        console.warn("[ai] Claude classification failed; using keyword rules", err);
      }
    }
  }
  const items = classifyWithRules(text).flatMap((suggestion) => {
    // New properties use hotel-prefixed catalogue IDs because the legacy
    // departments/services tables have globally unique text primary keys.
    const service = guestVisible.find((candidate) =>
      candidate.id === suggestion.serviceId || candidate.id.endsWith(`-${suggestion.serviceId}`),
    );
    return service ? [{ ...suggestion, serviceId: service.id }] : [];
  });
  const fallbackService = guestVisible.find((candidate) =>
    candidate.id === "general-help" || candidate.id.endsWith("-general-help"),
  );
  return {
    engine: "rules",
    items: items.length
      ? items
      : fallbackService
        ? [{ serviceId: fallbackService.id, quantity: 1, priority: null, confidence: "low", note: text.slice(0, 300) }]
        : [],
  };
}
