import { describe, expect, it } from "vitest";
import { stockUnit } from "./stockUnits";

describe("stock unit defaults", () => {
  it.each([
    ["", "pcs", "pcs"],
    ["6", "pcs", "pcs"],
    ["6", "sets", "sets"],
    ["", "metres", "metres"],
    ["6 pcs", "pcs", "pcs"],
    ["6pcs", "pcs", "pcs"],
    [" 6 sets ", "pcs", "sets"],
    ["sets", "pcs", "sets"],
    ["m2", "pcs", "m2"],
    ["", "6 pcs", "pcs"],
  ])("normalizes %j with current unit %j to %j", (input, current, expected) => {
    expect(stockUnit(input, current)).toBe(expected);
  });
});
