import { describe, expect, it } from "vitest";
import { withUnit } from "../src/controls.ts";

describe("withUnit", () => {
  it("puts a unit where people put it", () => {
    expect([withUnit(2400, "rpm"), withUnit(44986.4, "₹"), withUnit(8.5, "%"), withUnit(-3, "$"), withUnit(45, "°")]).toEqual(["2,400 rpm", "₹44,986", "8.5%", "-$3", "45°"]);
  });
});
