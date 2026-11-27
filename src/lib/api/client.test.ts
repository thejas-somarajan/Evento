import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiUrl,
  assertPage,
  createSubmission,
  errorText,
  getAll,
  getData,
  queryString,
  request,
  responseDiagnostics,
} from "./client";
import { validateScreenData } from "./adapters";
import type { Schema } from "./types";
const reply = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
describe("API transport", () => {
  it("sends credentials, no-store, JSON, and an idempotency key on authenticated POST", async () => {
    fetchMock.mockResolvedValue(reply({ data: { id: "booking" } }));
    await request("/bookings", {
      method: "POST",
      body: { title: "Test" },
      idempotencyKey: "same-submission",
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/bookings$/);
    expect(options.credentials).toBe("include");
    expect(options.cache).toBe("no-store");
    expect(options.body).toBe('{"title":"Test"}');
    expect(options.headers.get("Idempotency-Key")).toBe("same-submission");
    expect(options.headers.get("Content-Type")).toBe("application/json");
  });
  it("does not add idempotency headers to auth operations or non-POST writes", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await request("/auth/logout", { method: "POST" });
    await request("/stock/items/1", {
      method: "PATCH",
      body: { active: false },
    });
    expect(
      fetchMock.mock.calls.every(([, o]) => !o.headers.has("Idempotency-Key")),
    ).toBe(true);
  });
  it("handles a 204 without attempting JSON parsing", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await request("/bookings/1", { method: "DELETE" })).toBeUndefined();
  });
  it("preserves structured field errors and support request IDs", async () => {
    fetchMock.mockResolvedValue(
      reply(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Check fields.",
            fields: { title: "Required" },
            requestId: "req-test",
          },
        },
        422,
      ),
    );
    const error = await request("/bookings", { method: "POST" }).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "VALIDATION_FAILED",
      fields: { title: "Required" },
      requestId: "req-test",
    });
    expect(errorText(error)).toContain("Booking title: Please fill this in.");
    expect(errorText(error)).not.toContain("req-test");
    expect(errorText(error)).not.toContain("VALIDATION_FAILED");
  });
  it("exposes rate-limit retry information", async () => {
    fetchMock.mockResolvedValue(
      reply(
        { error: { code: "RATE_LIMITED", message: "Too many requests." } },
        429,
        { "Retry-After": "20" },
      ),
    );
    const error = await request("/auth/login", { method: "POST" }).catch(
      (e) => e,
    );
    expect((error as ApiError).retryAfter).toBe("20");
    expect(errorText(error)).toContain("20 seconds");
  });
  it("normalizes network failure without automatically retrying a write", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(
      request("/ledger/entries", { method: "POST" }),
    ).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("preserves cancellation", async () => {
    fetchMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    const signal = new AbortController().signal;
    await expect(request("/bookings", { signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock.mock.calls[0][1].signal).toBe(signal);
  });
  it("clears expired identity on protected 401 but not an incorrect login", async () => {
    const dispatch = vi.fn();
    vi.stubGlobal("dispatchEvent", dispatch);
    fetchMock.mockResolvedValue(
      reply({ error: { code: "UNAUTHORIZED", message: "Sign in." } }, 401),
    );
    await request("/staff").catch(() => {});
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][0].type).toBe("evento:session-expired");
    await request("/auth/login", { method: "POST" }).catch(() => {});
    expect(dispatch).toHaveBeenCalledTimes(1);
  });
  it("does not expire a staff session for a public gallery request", async () => {
    const dispatch = vi.fn();
    vi.stubGlobal("dispatchEvent", dispatch);
    fetchMock.mockResolvedValue(
      reply({ error: { code: "UNAUTHORIZED", message: "Unavailable" } }, 401),
    );
    await request("/public/galleries/token", { public: true }).catch(() => {});
    expect(dispatch).not.toHaveBeenCalled();
  });
  it("rejects malformed success envelopes and unreadable server responses", async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ wrong: [] }))
      .mockResolvedValueOnce(
        new Response("<html>error</html>", { status: 502 }),
      );
    await expect(request("/bookings")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
    await expect(request("/bookings")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
  it("retains method, endpoint, real HTTP status and request ID for failed and invalid responses", async () => {
    fetchMock.mockResolvedValueOnce(
      reply(
        {
          error: {
            code: "D1_ERROR",
            message: "Missing ends_at column",
            requestId: "req-body",
          },
        },
        500,
        { "X-Request-Id": "req-header" },
      ),
    );
    const failure = await request("/staff/w/permissions", {
      method: "PUT",
      body: { revision: "r", overrides: [] },
    }).catch((e) => e);
    expect(failure).toMatchObject({
      requestPath: "/staff/w/permissions",
      requestId: "req-body",
      diagnostics: { method: "PUT", responseStatus: 500, source: "response" },
    });
    fetchMock.mockResolvedValueOnce(
      reply({ data: { userId: "w" } }, 200, { "X-Request-Id": "req-success" }),
    );
    const success = await request("/staff/w/permissions", {
      method: "PUT",
      body: {},
    });
    expect(responseDiagnostics(success)).toMatchObject({
      responseStatus: 200,
      method: "PUT",
      requestId: "req-success",
    });
    fetchMock.mockResolvedValueOnce(
      new Response("<h1>Worker exception</h1>", {
        status: 502,
        headers: { "Content-Type": "text/html", "X-Request-Id": "req-edge" },
      }),
    );
    const html = await request("/staff/w/permissions", { method: "PUT" }).catch(
      (e) => e,
    );
    expect(html).toMatchObject({
      requestPath: "/staff/w/permissions",
      requestId: "req-edge",
      diagnostics: {
        responseStatus: 502,
        method: "PUT",
        responsePreview: "<h1>Worker exception</h1>",
      },
    });
  });
  it("resolves API-relative image paths without duplicating /api/v1", () => {
    expect(apiUrl("/api/v1/photos/p/content")).toMatch(
      /workers\.dev\/api\/v1\/photos\/p\/content$/,
    );
    expect(apiUrl("/stock/items")).toMatch(/api\/v1\/stock\/items$/);
  });
  it("serializes booleans and encodes filters while omitting blank optional values", () => {
    expect(
      queryString({
        active: false,
        q: "chairs & tables",
        cursor: null,
        unused: "",
        limit: 25,
      }),
    ).toBe("?active=false&q=chairs+%26+tables&limit=25");
  });
});
describe("cursor pagination and submission identity", () => {
  it("follows every cursor without losing the original filters", async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({ data: [{ id: 1 }], nextCursor: "next+/=" }),
      )
      .mockResolvedValueOnce(reply({ data: [{ id: 2 }], nextCursor: null }));
    expect(await getAll("/staff?status=active")).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
    expect(fetchMock.mock.calls[1][0]).toContain(
      "status=active&cursor=next%2B%2F%3D",
    );
  });
  it("rejects malformed lists and repeated cursors", async () => {
    expect(() => assertPage({ data: {} as never, nextCursor: null })).toThrow(
      ApiError,
    );
    fetchMock.mockImplementation(() =>
      Promise.resolve(reply({ data: [], nextCursor: "repeat" })),
    );
    await expect(getAll("/staff")).rejects.toMatchObject({
      code: "INVALID_CURSOR",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("keeps a key for an exact retry and rotates it for changed input or a new submission", () => {
    const s = createSubmission();
    const key = s.keyFor("POST", "/bookings", { title: "A" });
    expect(s.keyFor("POST", "/bookings", { title: "A" })).toBe(key);
    expect(s.keyFor("POST", "/bookings", { title: "B" })).not.toBe(key);
    s.reset();
    expect(s.keyFor("POST", "/bookings", { title: "A" })).not.toBe(key);
  });
});
describe("verified screen adapters", () => {
  it("accepts populated worker assignments and rejects the old flat prototype shape", () => {
    expect(() =>
      validateScreenData("/me/today", {
        date: "2026-11-20",
        assignments: [{ booking: { id: "b" } }],
        checkInChoices: [],
        canCheckIn: true,
        openAttendance: null,
      }),
    ).not.toThrow();
    expect(() => validateScreenData("/me/today", { assignments: [] })).toThrow(
      ApiError,
    );
  });
  it("validates return and gallery envelopes", () => {
    expect(() =>
      validateScreenData("/bookings/b/return-checklist", {
        state: "submitted",
        allocations: [],
        checklist: {},
      }),
    ).not.toThrow();
    expect(() =>
      validateScreenData("/bookings/b/gallery", {
        photos: [],
        publication: null,
      }),
    ).not.toThrow();
    expect(() =>
      validateScreenData("/public/galleries/t", {
        title: "Event",
        date: "2026-11-20",
        photos: [],
      }),
    ).not.toThrow();
    expect(() => validateScreenData("/calendar", { bookings: [] })).toThrow(
      ApiError,
    );
  });
  it("validates screen data before handing it to the UI", async () => {
    fetchMock.mockResolvedValue(reply({ data: { bookings: [] } }));
    await expect(getData("/dashboard")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});
it("reads the published stock shortage schema without requiring holders", async () => {
  const shortages = [
    {
      stockItemId: "chairs",
      name: "Chairs",
      requestedQuantity: 20,
      availableQuantity: 5,
      shortageQuantity: 15,
    } satisfies Schema<"ShortageItem">,
  ];
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        error: {
          code: "STOCK_CONFLICT",
          message: "Not enough Chairs.",
          requestId: "conflict",
          shortages,
        },
      }),
      { status: 409 },
    ),
  );
  await expect(
    request("/bookings/b/confirm", { method: "POST" }),
  ).rejects.toMatchObject({ code: "STOCK_CONFLICT", shortages });
});
it("normalizes previous staging shortage quantities and preserves optional holders", async () => {
  const shortages = [
    {
      stockItemId: "chairs",
      name: "Chairs",
      neededQty: 20,
      availableQty: 5,
      holders: [{ bookingId: "held", title: "Other booking", qty: 15 }],
    },
  ];
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        error: {
          code: "STOCK_CONFLICT",
          message: "Not enough Chairs.",
          requestId: "conflict",
          shortages,
        },
      }),
      { status: 409 },
    ),
  );
  await expect(
    request("/bookings/b/confirm", { method: "POST" }),
  ).rejects.toMatchObject({
    code: "STOCK_CONFLICT",
    shortages: [
      {
        stockItemId: "chairs",
        name: "Chairs",
        requestedQuantity: 20,
        availableQuantity: 5,
        shortageQuantity: 15,
        holders: shortages[0].holders,
      },
    ],
  });
});
it.each([
  null,
  {},
  "invalid",
  [
    null,
    {},
    {
      stockItemId: "chairs",
      name: "Chairs",
      requestedQuantity: "20",
      availableQuantity: 5,
      shortageQuantity: 15,
    },
  ],
])(
  "keeps malformed shortage details from hiding the original API error: %j",
  async (shortages) => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "STOCK_CONFLICT",
            message: "Not enough stock.",
            shortages,
          },
        }),
        { status: 409 },
      ),
    );
    await expect(
      request("/bookings/b/confirm", { method: "POST" }),
    ).rejects.toMatchObject({
      code: "STOCK_CONFLICT",
      message: "Not enough stock.",
    });
  },
);
