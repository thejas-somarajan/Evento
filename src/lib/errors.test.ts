import { describe, expect, it, vi } from "vitest";
import { ApiError, errorText } from "./api/client";
import { GENERIC_ERROR, UserInputError } from "./errors";

describe("user-facing errors", () => {
  it("keeps server diagnostics available without showing them to users", () => {
    const error = new ApiError(
      500,
      "D1_ERROR",
      "SQLITE_CONSTRAINT: ledger_entry.booking_id",
      {},
      "req-private",
    );
    expect(error.message).toContain("SQLITE_CONSTRAINT");
    expect(error.requestId).toBe("req-private");
    expect(errorText(error)).toBe(
      "Golden Leaf is having trouble right now. Please try again in a few minutes.",
    );
  });
  it("uses plain instructions for login errors, including generic unauthorized responses", () => {
    const error = new ApiError(
      401,
      "UNAUTHORIZED",
      "Unauthorized",
      {},
      "req-login",
      undefined,
      undefined,
      "/auth/login",
    );
    expect(errorText(error)).toBe(
      "The phone number or password doesn’t match. Check both and try again.",
    );
    expect(
      errorText(new ApiError(401, "UNAUTHORIZED", "Session token invalid")),
    ).toBe("Please log in again to continue.");
  });
  it("translates validation labels and hides raw schema constraints and identifiers", () => {
    const error = new ApiError(
      422,
      "VALIDATION_ERROR",
      "ZodError",
      {
        newPassword: "Too small: expected string to have >=12 characters",
        "lines[0].stockItemId": "Invalid UUID",
        amountPaise: "Expected integer, received nan",
        internal_schema_path: "SQLITE_ERROR req-private",
      },
      "req-private",
    );
    const message = errorText(error);
    expect(message).toContain(
      "New password: Use a password between 12 and 128 characters.",
    );
    expect(message).toContain(
      "Stock item: Choose an available option and try again.",
    );
    expect(message).toContain("Amount: Enter a valid amount in rupees.");
    expect(message).not.toMatch(
      /Zod|UUID|stockItemId|amountPaise|internal_schema|SQLITE|req-private|integer|nan/,
    );
  });
  it("explains rate limits with seconds or minutes without displaying raw headers", () => {
    expect(
      errorText(
        new ApiError(429, "RATE_LIMITED", "rate_limit", {}, undefined, "90"),
      ),
    ).toContain("2 minutes");
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-11-21T12:00:00Z"));
      expect(
        errorText(
          new ApiError(
            429,
            "RATE_LIMITED",
            "rate_limit",
            {},
            undefined,
            "Sat, 21 Nov 2026 12:01:00 GMT",
          ),
        ),
      ).toContain("1 minute");
      expect(
        errorText(
          new ApiError(
            429,
            "RATE_LIMITED",
            "rate_limit",
            {},
            undefined,
            "internal-header",
          ),
        ),
      ).not.toContain("internal-header");
    } finally {
      vi.useRealTimers();
    }
  });
  it("shows trusted form guidance and protects against unexpected JavaScript errors", () => {
    expect(errorText(new UserInputError("Choose a booking first."))).toBe(
      "Choose a booking first.",
    );
    expect(
      errorText(
        new TypeError("Cannot read properties of undefined (reading 'map')"),
      ),
    ).toBe(GENERIC_ERROR);
    expect(errorText({ message: "SQL dump" })).toBe(GENERIC_ERROR);
    expect(errorText(new ApiError(418, "constructor", "SQL dump"))).toBe(
      GENERIC_ERROR,
    );
  });
});
