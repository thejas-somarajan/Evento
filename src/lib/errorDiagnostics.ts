import { ApiError } from "./api/client";

/** Diagnostic reports never include request headers, cookies or general request bodies. */
export function redactDiagnosticText(value: string): string {
  return value
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/-]+=*/gi, "$1 [redacted]")
    .replace(
      /((?:set-cookie|cookie|authorization)\s*:\s*)[^\r\n]+/gi,
      "$1[redacted]",
    )
    .replace(
      /(["']?(?:password|currentPassword|newPassword|confirmPassword|secret|access[_-]?token|refresh[_-]?token|token|api[_-]?key|csrfToken|cookie|set-cookie|authorization|credentials?)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;&<}]+)/gi,
      "$1[redacted]",
    );
}
function clean(value: unknown, key = ""): unknown {
  if (
    /password|secret|token|cookie|authorization|credential|api.?key/i.test(key)
  )
    return "[redacted]";
  if (typeof value === "string") {
    const preview =
      key === "responsePreview"
        ? value
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "[script omitted]")
            .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
            .replace(/<[^>]*>/g, " ")
        : value;
    return redactDiagnosticText(preview).slice(0, 4000);
  }
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => clean(v));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 100)
        .map(([k, v]) => [k, clean(v, k)]),
    );
  return value;
}
const safeUrl = (value?: string) => {
  if (!value) return undefined;
  try {
    const url = new URL(value, "https://diagnostic.invalid");
    return `${url.origin === "https://diagnostic.invalid" ? "" : url.origin}${url.pathname}`;
  } catch {
    return value.split(/[?#]/)[0];
  }
};
export function diagnosticReport(
  error: unknown,
  context?: {
    operation?: string;
    employeeId?: string;
    revision?: string;
    overrides?: unknown[];
  },
) {
  const api = error instanceof ApiError ? error : undefined;
  const detail = api?.diagnostics;
  return clean({
    reportVersion: 1,
    operation: context?.operation || "Employee access",
    occurredAt: detail?.occurredAt || api?.occurredAt,
    source:
      detail?.source ||
      (api?.status && api.status >= 500 ? "response" : "client"),
    httpStatus:
      detail?.responseStatus ??
      (detail && detail.source !== "response"
        ? null
        : api?.status && api.status !== 502
          ? api.status
          : null),
    applicationStatus: api?.status,
    code: api?.code || (error instanceof Error ? error.name : "UNKNOWN_ERROR"),
    message: error instanceof Error ? error.message : String(error),
    method: detail?.method,
    endpoint: safeUrl(detail?.url || api?.requestPath),
    requestId: api?.requestId || detail?.requestId || null,
    contentType: detail?.contentType,
    fields: api?.fields,
    validationIssues: detail?.issues,
    responsePreview: detail?.responsePreview,
    employeeId: context?.employeeId,
    submittedRevision: context?.revision,
    // Only permission configuration is captured, never general request bodies.
    submittedOverrides: context?.overrides,
  }) as Record<string, unknown>;
}
export function diagnosticSummary(error: unknown): string {
  if (!(error instanceof ApiError))
    return "Access request failed · client error";
  const status = error.diagnostics?.responseStatus;
  const transport =
    status !== undefined
      ? `HTTP ${status}`
      : error.status === 0
        ? "Network error"
        : error.diagnostics?.source === "client"
          ? "Request blocked locally"
          : error.diagnostics?.source === "validation"
            ? "No HTTP status recorded"
            : `HTTP ${error.status}`;
  const prefix =
    error.diagnostics?.source === "validation"
      ? "Access response invalid"
      : "Access request failed";
  return `${prefix} · ${transport} · ${error.code}`;
}
