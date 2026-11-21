import { describe, expect, it } from "vitest";
import { accountPhone } from "./phone";
import { UserInputError } from "./errors";

describe("account phone input", () => {
  it.each([
    "9000000001",
    "+919000000001",
    "919000000001",
    " 90000 00001 ",
    "+91 (90000)-00001",
  ])("accepts and normalizes %s", (input) => {
    expect(accountPhone(input)).toBe("+919000000001");
  });
  it("preserves an explicit international country code", () => {
    expect(accountPhone("+1 (202) 555-0100")).toBe("+12025550100");
  });
  it.each(["", "900000001", "+91900000001", "phone9000000001", "0000000000"])(
    "explains invalid account numbers before a login request: %s",
    (input) => {
      expect(() => accountPhone(input)).toThrow(UserInputError);
      expect(() => accountPhone(input)).toThrow(/10-digit phone number/);
    },
  );
});
