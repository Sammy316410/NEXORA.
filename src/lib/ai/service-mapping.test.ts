import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Service } from "../types";
import { findGeneralHelpService, mapRuleSuggestionsToServices } from "./service-mapping";

const service = (id: string, active = true) => ({ id, active }) as Service;

describe("hotel-scoped AI service mapping", () => {
  it("maps stable rule IDs to the matching hotel's prefixed catalogue IDs", () => {
    const mapped = mapRuleSuggestionsToServices([
      { serviceId: "extra-towels", quantity: 2, priority: null, confidence: "high", note: null },
      { serviceId: "room-cleaning", quantity: 1, priority: null, confidence: "high", note: null },
    ], [
      service("hotel-a-extra-towels"),
      service("hotel-a-room-cleaning"),
      service("hotel-b-extra-towels"),
    ]);
    assert.deepEqual(mapped.map((item) => item.serviceId), [
      "hotel-a-extra-towels",
      "hotel-a-room-cleaning",
    ]);
  });

  it("keeps legacy unprefixed demo IDs working", () => {
    const mapped = mapRuleSuggestionsToServices([
      { serviceId: "extra-towels", quantity: 1, priority: null, confidence: "high", note: null },
    ], [service("extra-towels")]);
    assert.equal(mapped[0]?.serviceId, "extra-towels");
  });

  it("ignores inactive or unavailable services and finds prefixed general help", () => {
    const services = [service("hotel-a-extra-towels", false), service("hotel-a-general-help")];
    assert.deepEqual(mapRuleSuggestionsToServices([
      { serviceId: "extra-towels", quantity: 1, priority: null, confidence: "high", note: null },
    ], services), []);
    assert.equal(findGeneralHelpService(services)?.id, "hotel-a-general-help");
  });
});
