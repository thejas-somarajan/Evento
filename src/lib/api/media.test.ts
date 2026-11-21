import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_IMAGE_SIZE,
  uploadImage,
  validateImage,
  type SelectedImage,
} from "./media";
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), { status });
let mock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  mock = vi.fn();
  vi.stubGlobal("fetch", mock);
});
afterEach(() => vi.unstubAllGlobals());
const image = (): SelectedImage => ({
  file: new File(["image"], "test.png", { type: "image/png" }),
  preview: "blob:preview",
  intentKey: "intent-key",
  completeKey: "complete-key",
});
const intent = {
  uploadId: "u",
  method: "PUT",
  uploadUrl: "/api/v1/uploads/u/binary",
  headers: { "Content-Type": "image/png", "X-Upload": "test" },
  expiresAt: "2099-01-01T00:00:00Z",
};
describe("private uploads", () => {
  it("enforces the exact image cap and supported types before a request", () => {
    expect(() =>
      validateImage({ size: MAX_IMAGE_SIZE, type: "image/jpeg" }),
    ).not.toThrow();
    expect(() =>
      validateImage({ size: MAX_IMAGE_SIZE + 1, type: "image/png" }),
    ).toThrow(/10 MB/);
    expect(() => validateImage({ size: 5, type: "image/svg+xml" })).toThrow(
      /JPEG/,
    );
    expect(() => validateImage({ size: 0, type: "image/png" })).toThrow(
      /Choose another photo/,
    );
  });
  it("uploads raw bytes with returned headers and attaches only a completed ID", async () => {
    mock
      .mockResolvedValueOnce(reply(intent, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        reply({ photoId: "p", purpose: "gallery", state: "ready" }),
      );
    const i = image();
    expect(await uploadImage(i, { purpose: "gallery", bookingId: "b" })).toBe(
      "p",
    );
    const [url, options] = mock.mock.calls[1];
    expect(url).toMatch(/\/api\/v1\/uploads\/u\/binary$/);
    expect(options.body).toBe(i.file);
    expect(options.headers.get("Content-Type")).toBe("image/png");
    expect(options.headers.get("X-Upload")).toBe("test");
    expect(options.credentials).toBe("include");
    expect(mock.mock.calls[2][1].headers.get("Idempotency-Key")).toBe(
      "complete-key",
    );
    expect(await uploadImage(i, { purpose: "gallery", bookingId: "b" })).toBe(
      "p",
    );
    expect(mock).toHaveBeenCalledTimes(3);
  });
  it("retries completion with the same key without resending accepted bytes", async () => {
    mock
      .mockResolvedValueOnce(reply(intent, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(reply({ photoId: "p", state: "ready" }));
    const i = image();
    await expect(uploadImage(i, { purpose: "bill" })).rejects.toThrow();
    expect(await uploadImage(i, { purpose: "bill" })).toBe("p");
    expect(mock.mock.calls.filter(([, o]) => o.method === "PUT")).toHaveLength(
      1,
    );
    expect(mock.mock.calls[2][1].headers.get("Idempotency-Key")).toBe(
      mock.mock.calls[3][1].headers.get("Idempotency-Key"),
    );
  });
  it("renews expired intents with a new identity", async () => {
    const i = image();
    i.intent = { ...intent, method: "PUT", expiresAt: "2000-01-01T00:00:00Z" };
    mock
      .mockResolvedValueOnce(reply(intent, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(reply({ photoId: "p", state: "ready" }));
    await uploadImage(i, { purpose: "stock" });
    expect(mock.mock.calls[0][1].headers.get("Idempotency-Key")).not.toBe(
      "intent-key",
    );
  });
});
it("creates a new bound intent when a retried form changes resource context", async () => {
  const i = image();
  i.photoId = "old";
  i.contextKey = JSON.stringify({ purpose: "bill", bookingId: "old-booking" });
  mock
    .mockResolvedValueOnce(reply(intent, 201))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(reply({ photoId: "new", state: "ready" }));
  expect(
    await uploadImage(i, { purpose: "bill", bookingId: "new-booking" }),
  ).toBe("new");
  expect(JSON.parse(mock.mock.calls[0][1].body).bookingId).toBe("new-booking");
});
