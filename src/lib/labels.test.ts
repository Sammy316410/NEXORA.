import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { departmentName } from "./labels";

describe("departmentName", () => {
  it("labels legacy department IDs", () => {
    assert.equal(departmentName("housekeeping"), "Housekeeping");
    assert.equal(departmentName("front_desk"), "Front desk");
  });

  it("labels hotel-prefixed department IDs", () => {
    assert.equal(departmentName("8d42b4a1-ef45-4e6b-92ac-7fd4-housekeeping"), "Housekeeping");
    assert.equal(departmentName("8d42b4a1-ef45-4e6b-92ac-7fd4-maintenance"), "Maintenance");
  });

  it("handles unassigned and unknown departments", () => {
    assert.equal(departmentName(null), "No department");
    assert.equal(departmentName("custom-team"), "custom-team");
  });
});
