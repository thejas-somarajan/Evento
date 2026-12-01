import { policyResponse, PolicyResponseError } from "./privacy";
import { canActiveRequest, currentAccessUser } from "../permissions";
import { validateScreenData } from "./adapters";
import type { Page, Response, Schema } from "./types";
import { friendlyApiError, GENERIC_ERROR, UserInputError } from "../errors";
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "https://evento-backend-stage.evento-backend.workers.dev/api/v1"
).replace(/\/$/, "");
export type Shortage = Schema<"ShortageItem"> & {
  holders?: { bookingId: string; title: string; qty: number }[];
};
/** Accept the previous staging shape while exposing the current contract to screens. */
function normalizeShortages(value: unknown): Shortage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  const quantity = (v: unknown): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
  return value.flatMap((row): Shortage[] => {
    if (!object(row)) return [];
    const requestedQuantity = row.requestedQuantity ?? row.neededQty;
    const availableQuantity = row.availableQuantity ?? row.availableQty;
    if (
      typeof row.stockItemId !== "string" ||
      typeof row.name !== "string" ||
      !quantity(requestedQuantity) ||
      !quantity(availableQuantity)
    )
      return [];
    const shortageQuantity =
      row.shortageQuantity ??
      Math.max(0, requestedQuantity - availableQuantity);
    if (!quantity(shortageQuantity) || shortageQuantity === 0) return [];
    const holders = Array.isArray(row.holders)
      ? row.holders.filter(
          (holder): holder is NonNullable<Shortage["holders"]>[number] =>
            object(holder) &&
            typeof holder.bookingId === "string" &&
            typeof holder.title === "string" &&
            quantity(holder.qty),
        )
      : undefined;
    return [
      {
        stockItemId: row.stockItemId,
        name: row.name,
        requestedQuantity,
        availableQuantity,
        shortageQuantity,
        ...(holders ? { holders } : {}),
      },
    ];
  });
}
export type ApiDiagnostics = {
  source: "client" | "network" | "response" | "validation";
  method?: string;
  url?: string;
  responseStatus?: number;
  contentType?: string;
  responsePreview?: string;
  issues?: string[];
  requestId?: string;
  occurredAt?: string;
};
const responseMetadata = new WeakMap<object, ApiDiagnostics>();
export function responseDiagnostics(
  value: unknown,
): ApiDiagnostics | undefined {
  return value && typeof value === "object"
    ? responseMetadata.get(value)
    : undefined;
}
export class ApiError extends Error {
  readonly occurredAt = new Date().toISOString();
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public requestId?: string,
    public retryAfter?: string,
    public shortages?: Shortage[],
    public requestPath?: string,
    public diagnostics?: ApiDiagnostics,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export function errorText(error: unknown): string {
  if (error instanceof UserInputError) return error.message;
  if (error instanceof ApiError) return friendlyApiError(error);
  return GENERIC_ERROR;
}
export function apiUrl(path: string) {
  if (/^https?:\/\//.test(path)) return new URL(path).href;
  const base = new URL(API_BASE);
  return path.startsWith("/api/")
    ? new URL(path, base.origin).href
    : `${API_BASE}/${path.replace(/^\//, "")}`;
}
export function queryString(values: Record<string, unknown> = {}) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "")
      params.set(key, String(value));
  });
  return params.size ? `?${params}` : "";
}
export function refreshPermissionsOnDenial(status: number, code?: string) {
  if (
    status === 403 &&
    ["PERMISSION_DENIED", "PERMISSION_EXPIRED", "ACCESS_REVOKED"].includes(
      code || "",
    )
  )
    globalThis.dispatchEvent?.(new Event("evento:permissions-changed"));
}
export function assertRequestAccess(
  method: string,
  path: string,
  body?: unknown,
) {
  if (!canActiveRequest(method, path, body))
    throw new ApiError(
      403,
      "PERMISSION_DENIED",
      "Your access to this feature is off or has expired.",
      {},
      undefined,
      undefined,
      undefined,
      path,
    );
}
export async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    idempotencyKey?: string;
    headers?: HeadersInit;
    binary?: Blob;
    public?: boolean;
  } = {},
): Promise<T> {
  const method = options.method || "GET";
  const requestUser = currentAccessUser();
  const annotate = (
    error: ApiError,
    diagnostics: Partial<ApiDiagnostics> = {},
  ) => {
    error.requestPath ||= path;
    error.diagnostics = {
      source: "client",
      method,
      url: apiUrl(path),
      occurredAt: error.occurredAt,
      ...error.diagnostics,
      ...diagnostics,
    };
    return error;
  };
  if (!options.public) {
    try {
      assertRequestAccess(method, path, options.body);
    } catch (error) {
      if (error instanceof ApiError) throw annotate(error);
      throw error;
    }
  }
  const headers = new Headers(options.headers);
  if (options.body !== undefined)
    headers.set("Content-Type", "application/json");
  if (method === "POST" && !path.startsWith("/auth/"))
    headers.set(
      "Idempotency-Key",
      options.idempotencyKey || crypto.randomUUID(),
    );
  let response: globalThis.Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers,
      body:
        options.binary ??
        (options.body === undefined ? undefined : JSON.stringify(options.body)),
      signal: options.signal,
      credentials: "include",
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw annotate(
      new ApiError(
        0,
        "NETWORK_ERROR",
        "Cannot reach Golden Leaf. Check your connection and try again.",
      ),
      {
        source: "network",
        issues: [
          error instanceof Error ? error.message : "Browser fetch failed",
        ],
      },
    );
  }
  if (response.status === 204) return undefined as T;
  const metadata: ApiDiagnostics = {
    source: "response",
    method,
    url: apiUrl(path),
    responseStatus: response.status,
    contentType: response.headers.get("Content-Type") || undefined,
    requestId:
      response.headers.get("X-Request-Id") ||
      response.headers.get("CF-Ray") ||
      undefined,
    occurredAt: new Date().toISOString(),
  };
  let value: unknown;
  let raw = "";
  try {
    raw = await response.text();
    value = JSON.parse(raw);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw annotate(
      new ApiError(
        response.status,
        "INVALID_RESPONSE",
        "The server returned an unreadable response.",
        {},
        metadata.requestId,
      ),
      {
        ...metadata,
        responsePreview: raw.slice(0, 4000),
        issues: [
          raw
            ? "Expected JSON but the response could not be parsed."
            : "Response body was empty or could not be read.",
        ],
      },
    );
  }
  if (response.ok && !options.public && !path.startsWith("/auth/")) {
    try {
      value = policyResponse(path, value, requestUser);
    } catch (error) {
      if (!(error instanceof PolicyResponseError)) throw error;
      throw annotate(
        new ApiError(
          error.kind === "contract" ? 502 : 403,
          error.kind === "contract" ? "INVALID_RESPONSE" : "PERMISSION_DENIED",
          error.message,
          {},
          metadata.requestId,
        ),
        { ...metadata, source: "validation", issues: [error.message] },
      );
    }
  }
  if (value && typeof value === "object") {
    responseMetadata.set(value, metadata);
    if ("data" in value && value.data && typeof value.data === "object")
      responseMetadata.set(value.data, metadata);
  }
  if (!response.ok) {
    const payload = (value && typeof value === "object" ? value : {}) as {
      error?: {
        code?: string;
        message?: string;
        fields?: Record<string, string>;
        requestId?: string;
        shortages?: unknown;
      };
    };
    const error = annotate(
      new ApiError(
        response.status,
        payload.error?.code || "REQUEST_FAILED",
        payload.error?.message || "Request failed.",
        payload.error?.fields,
        payload.error?.requestId || metadata.requestId,
        response.headers.get("Retry-After") || undefined,
        normalizeShortages(payload.error?.shortages),
        path,
      ),
      {
        ...metadata,
        ...(!payload.error ||
        typeof payload.error !== "object" ||
        typeof payload.error.message !== "string"
          ? { responsePreview: raw.slice(0, 4000) }
          : {}),
      },
    );
    if (
      response.status === 401 &&
      !options.public &&
      !path.startsWith("/auth/") &&
      !path.startsWith("/public/")
    )
      globalThis.dispatchEvent?.(new Event("evento:session-expired"));
    if (!options.public && !path.startsWith("/public/"))
      refreshPermissionsOnDenial(response.status, error.code);
    throw error;
  }
  if (typeof value !== "object" || value === null || !("data" in value))
    throw annotate(
      new ApiError(
        502,
        "INVALID_RESPONSE",
        "The server response did not match the API contract.",
        {},
        metadata.requestId,
      ),
      {
        ...metadata,
        source: "validation",
        responsePreview: raw.slice(0, 4000),
        issues: ["Expected a response object containing data."],
      },
    );
  return value as T;
}
export async function getData<T>(path: string, signal?: AbortSignal) {
  const data = (await request<Response<T>>(path, { signal })).data;
  try {
    validateScreenData(path, data);
  } catch (error) {
    if (error instanceof ApiError) {
      const metadata = responseDiagnostics(data);
      error.requestPath ||= path;
      error.requestId ||= metadata?.requestId;
      error.diagnostics = {
        ...metadata,
        source: "validation",
        issues: [error.message],
      };
    }
    throw error;
  }
  return data;
}
export function assertPage<T>(value: Page<T>): Page<T> {
  if (
    !Array.isArray(value.data) ||
    !(value.nextCursor === null || typeof value.nextCursor === "string")
  )
    throw new ApiError(
      502,
      "INVALID_RESPONSE",
      "The list response did not match the API contract.",
    );
  return value;
}
export async function getAll<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | null = null;
  const seen = new Set<string>();
  do {
    const page: Page<T> = assertPage(
      await request<Page<T>>(
        path +
          (cursor
            ? `${path.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}`
            : ""),
        { signal },
      ),
    );
    rows.push(...page.data);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor))
      throw new ApiError(
        502,
        "INVALID_CURSOR",
        "The server repeated a pagination cursor.",
      );
    if (cursor) seen.add(cursor);
  } while (cursor);
  return rows;
}
/** A key lives with an exact logical submission, including an explicit retry after an uncertain network result. */
export function createSubmission() {
  let signature = "";
  let key = "";
  return {
    keyFor(method: string, path: string, body: unknown) {
      const next = JSON.stringify([method, path, body]);
      if (signature !== next) {
        signature = next;
        key = crypto.randomUUID();
      }
      return key;
    },
    reset() {
      signature = "";
      key = "";
    },
  };
}
