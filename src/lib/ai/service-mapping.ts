import type { Service } from "../types";
import type { Suggestion } from "./rules";

/**
 * Keyword rules use stable catalogue keys; each hotel stores globally unique,
 * hotel-prefixed service IDs. Resolve the stable key to this hotel's record.
 */
export function mapRuleSuggestionsToServices(
  suggestions: Suggestion[],
  services: Service[],
): Suggestion[] {
  const active = services.filter((service) => service.active);
  return suggestions.flatMap((suggestion) => {
    const service = active.find((candidate) =>
      candidate.id === suggestion.serviceId || candidate.id.endsWith(`-${suggestion.serviceId}`),
    );
    return service ? [{ ...suggestion, serviceId: service.id }] : [];
  });
}

export function findGeneralHelpService(services: Service[]): Service | undefined {
  return services.find((service) =>
    service.active && (service.id === "general-help" || service.id.endsWith("-general-help")),
  );
}
