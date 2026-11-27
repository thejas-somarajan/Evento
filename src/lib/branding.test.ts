import { describe, expect, it } from "vitest";
import {
  accountDisplayName,
  accountDisplayText,
  greetingName,
} from "./branding";

describe("legacy account display names", () => {
  it("updates seeded account names without replacing actual employee names", () => {
    expect(accountDisplayName("Evento Owner")).toBe("Golden Leaf Owner");
    expect(accountDisplayName("evento manager")).toBe("Golden Leaf manager");
    expect(accountDisplayName("Evento")).toBe("Golden Leaf");
    expect(accountDisplayName("Golden Leaf Owner")).toBe("Golden Leaf Owner");
    expect(accountDisplayName("Ansil")).toBe("Ansil");
    expect(accountDisplayName("Evento Rajan")).toBe("Evento Rajan");
    expect(accountDisplayName(null)).toBe("");
  });
  it("keeps the full brand in greetings and personalizes real names", () => {
    expect(greetingName("Evento Owner")).toBe("Golden Leaf");
    expect(greetingName("Golden Leaf Owner")).toBe("Golden Leaf");
    expect(greetingName("Golden Leaf")).toBe("Golden Leaf");
    expect(greetingName("Ansil Rajan")).toBe("Ansil");
    expect(greetingName(undefined)).toBe("there");
  });
  it("updates legacy account mentions inside server-written alert text", () => {
    expect(accountDisplayText("Evento Owner approved Ansil's request.")).toBe(
      "Golden Leaf Owner approved Ansil's request.",
    );
    expect(accountDisplayText("Ansil still has an open check-in.")).toBe(
      "Ansil still has an open check-in.",
    );
  });
});
