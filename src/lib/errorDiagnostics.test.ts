import { describe, expect, it } from "vitest";
import { ApiError } from "./api/client";
import { diagnosticReport, diagnosticSummary } from "./errorDiagnostics";
import { permissionDocumentIssues } from "./permissionEditor";

describe("owner access diagnostics", () => {
  it("distinguishes a bad successful response from an actual HTTP 502", () => {
    const error = new ApiError(
      502,
      "INVALID_RESPONSE",
      "Missing permission data",
      {},
      "req-save",
      undefined,
      undefined,
      "/staff/ansil/permissions",
      {
        source: "validation",
        method: "PUT",
        responseStatus: 200,
        issues: ["data.baseline must be a permission map."],
      },
    );
    expect(diagnosticSummary(error)).toBe(
      "Access response invalid · HTTP 200 · INVALID_RESPONSE",
    );
    expect(diagnosticReport(error)).toMatchObject({
      httpStatus: 200,
      applicationStatus: 502,
      method: "PUT",
      requestId: "req-save",
      validationIssues: ["data.baseline must be a permission map."],
    });
  });
  it("preserves the backend message and exact field paths for debugging", () => {
    const error = new ApiError(
      500,
      "D1_ERROR",
      "SQLITE_ERROR: no such column: ends_at",
      { "overrides[0].endsAt": "Column missing" },
      "req-ansil",
      undefined,
      undefined,
      "/staff/ansil/permissions",
      { source: "response", method: "PUT", responseStatus: 500 },
    );
    expect(
      diagnosticReport(error, {
        revision: "r1",
        overrides: [{ key: "assets.manage", mode: "on" }],
      }),
    ).toMatchObject({
      code: "D1_ERROR",
      message: "SQLITE_ERROR: no such column: ends_at",
      fields: { "overrides[0].endsAt": "Column missing" },
      submittedRevision: "r1",
      submittedOverrides: [{ key: "assets.manage", mode: "on" }],
    });
  });
  it("redacts credentials and URL query secrets and removes HTML attributes/scripts", () => {
    const error = new ApiError(
      500,
      "ERROR",
      'password="secret-pass" Authorization: Bearer secret-bearer',
      { token: "secret-token", explanation: 'cookie="secret-cookie"' },
      "reference",
      undefined,
      undefined,
      undefined,
      {
        source: "response",
        url: "https://user:password@example.test/staff/w/permissions?token=secret-query",
        responsePreview:
          '<h1>Worker exception</h1><input type="password" value="secret-input"><script>secret-script</script>{"authorization":"secret-auth","cookie":"secret-preview"}',
      },
    );
    const report = diagnosticReport(error);
    const text = JSON.stringify(report);
    expect(text).toContain("Worker exception");
    expect(report.endpoint).toBe("https://example.test/staff/w/permissions");
    expect(text).not.toMatch(
      /secret-pass|secret-bearer|secret-token|secret-cookie|secret-query|secret-input|secret-script|secret-auth|secret-preview/,
    );
    expect(text).toContain("[redacted]");
  });
  it("reports exact malformed permission-document fields", () => {
    expect(
      permissionDocumentIssues({ userId: "w", overrides: [] }, "w", {
        role: "worker",
        workerType: "permanent",
      }),
    ).toEqual(
      expect.arrayContaining([
        "data.revision must be a non-empty string.",
        "data.serverTime must be a valid timestamp.",
        "data.baseline must be a permission map.",
        "data.effective must be a permission map.",
      ]),
    );
  });
});
