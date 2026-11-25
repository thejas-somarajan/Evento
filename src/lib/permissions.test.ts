import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accessNow,
  can,
  canRequest,
  eligible,
  overrideStatus,
  permissionRegistry,
  requestPermission,
  routeAllowed,
  setAccessUser,
  supportsAccess,
  validateOverrides,
  type AccessUser,
  type PermissionOverride,
} from "./permissions";
import { inputToIso, isoToInput } from "./time";
import { request } from "./api/client";
import { uploadImage, type SelectedImage } from "./api/media";

const now = Date.parse("2026-11-24T12:00:00Z");
const staff = (role: AccessUser["role"] = "worker"): AccessUser => ({
  id: "employee",
  name: "Employee",
  phone: "+919000000001",
  role,
  workerType: role === "worker" ? "permanent" : null,
  status: "active",
  mustChangePassword: false,
});
const modern = (
  effective: Record<string, boolean>,
  role: AccessUser["role"] = "worker",
): AccessUser => ({
  ...staff(role),
  accessControl: {
    version: 1,
    enforced: true,
    revision: "1",
    serverTime: new Date(now).toISOString(),
    nextChangeAt: null,
    effective,
  },
});
const override = (
  key: string,
  startsAt: string | null = null,
  endsAt: string | null = null,
): PermissionOverride => ({ key, mode: "on", startsAt, endsAt });
afterEach(() => {
  setAccessUser(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("employee permissions", () => {
  it("retains legacy role defaults and preserves contextual legacy capabilities", () => {
    expect(can(staff("manager"), "stock.view")).toBe(true);
    expect(can(staff(), "stock.view")).toBe(false);
    expect(can(staff(), "bookings.dispatch", true)).toBe(true);
    expect(canRequest(staff(), "POST", "/stock/items")).toBe(true); // existing role guards still apply
    expect(supportsAccess(staff("owner"))).toBe(false);
  });
  it("keeps registry keys unique and dependencies known", () => {
    const keys = new Set(permissionRegistry.map((p) => p.key));
    expect(keys.size).toBe(permissionRegistry.length);
    for (const p of permissionRegistry)
      for (const key of p.dependencies)
        expect(keys.has(key as typeof p.key)).toBe(true);
  });
  it("lets a worker create stock with photos without editing existing stock", () => {
    const user = modern({ "stock.view": true, "stock.create": true });
    expect(canRequest(user, "GET", "/stock/items?active=true")).toBe(true);
    expect(
      canRequest(
        user,
        "PATCH",
        "https://api.example.test/api/v1/stock/items/old",
      ),
    ).toBe(false);
    expect(canRequest(user, "POST", "/stock/items")).toBe(true);
    expect(routeAllowed(user, "/stock/new")).toBe(true);
    expect(canRequest(user, "POST", "/uploads", { purpose: "stock" })).toBe(
      true,
    );
    expect(
      canRequest(user, "POST", "/uploads", {
        purpose: "stock",
        stockItemId: "old",
      }),
    ).toBe(false);
    expect(canRequest(user, "PATCH", "/stock/items/old")).toBe(false);
    expect(canRequest(user, "PUT", "/stock/items/old/photos")).toBe(false);
    expect(canRequest(user, "POST", "/stock/items/old/movements")).toBe(false);
  });
  it("denies missing permissions and unmet viewing prerequisites", () => {
    expect(can(modern({ "stock.create": true }), "stock.create")).toBe(false);
    expect(can(modern({}), "stock.view", true)).toBe(false);
    expect(
      can(
        modern({ "stock.view": false, "stock.create": true }),
        "stock.create",
      ),
    ).toBe(false);
  });
  it("deactivation and forced password changes override every feature grant", () => {
    for (const role of ["worker", "manager", "owner"] as const) {
      const user = modern({ "stock.view": true }, role);
      expect(can({ ...user, status: "inactive" }, "stock.view")).toBe(false);
      expect(can({ ...user, mustChangePassword: true }, "stock.view")).toBe(
        false,
      );
    }
  });
  it("keeps owner-only endpoints protected even if a manager has all feature permissions", () => {
    const user = modern(
      Object.fromEntries(permissionRegistry.map((p) => [p.key, true])),
      "manager",
    );
    for (const [method, path] of [
      ["GET", "/permissions/catalog"],
      ["PUT", "/staff/other/permissions"],
      ["POST", "/staff"],
      ["PUT", "/staff/other/salary"],
      ["POST", "/staff/other/password/reset"],
      ["GET", "/settings"],
      ["GET", "/reports/stock"],
      ["DELETE", "/bookings/b"],
      ["POST", "/ledger/entries/e/void"],
    ])
      expect(canRequest(user, method, path)).toBe(false);
    expect(
      canRequest(modern({}, "owner"), "PUT", "/staff/other/permissions"),
    ).toBe(true);
  });
  it("preserves staff-type restrictions and keeps global booking creation off for workers", () => {
    expect(eligible(staff(), "bookings.create")).toBe(false);
    expect(eligible(staff(), "staff.status")).toBe(false);
    expect(eligible(staff(), "stock.create")).toBe(true);
    expect(
      eligible({ ...staff(), workerType: "temporary" }, "finance.create"),
    ).toBe(false);
    expect(eligible(staff("manager"), "leave.request")).toBe(false);
  });
  it("guards direct stock, gallery, finance, and settings links", () => {
    const user = modern({ "stock.view": true });
    expect(routeAllowed(user, "/stock/item")).toBe(true);
    expect(routeAllowed(user, "/stock/new")).toBe(false);
    expect(routeAllowed(user, "/galleries/event")).toBe(false);
    expect(routeAllowed(user, "/accounts/events")).toBe(false);
    expect(routeAllowed(user, "/settings")).toBe(false);
    for (const route of ["/me", "/today", "/more"])
      expect(routeAllowed(user, route)).toBe(true);
  });
  it("fails closed at a scheduled boundary before a fresh server decision arrives", () => {
    const user = modern({ "stock.view": true }, "manager");
    user.accessControl!.nextChangeAt = new Date(now + 1000).toISOString();
    expect(can(user, "stock.view", false, now + 999)).toBe(true);
    expect(can(user, "stock.view", false, now + 1000)).toBe(false);
    expect(can(user, "stock.view", true, now + 2000)).toBe(false);
  });
  it("compensates for browser clock skew using server time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(now + 3600000);
    setAccessUser(modern({ "stock.view": true }));
    expect(accessNow()).toBe(now);
    vi.advanceTimersByTime(1000);
    expect(accessNow()).toBe(now + 1000);
  });
});

describe("timed access editing", () => {
  it("uses inclusive starts and exclusive ends, with expiry staying off for managers", () => {
    const grant = override(
      "stock.view",
      new Date(now).toISOString(),
      new Date(now + 1000).toISOString(),
    );
    expect(overrideStatus(grant, true, now - 1)).toBe("Scheduled");
    expect(overrideStatus(grant, true, now)).toBe("On");
    expect(overrideStatus(grant, true, now + 1000)).toBe("Expired");
    expect(overrideStatus({ ...grant, mode: "off" }, true, now)).toBe("Off");
    expect(overrideStatus(undefined, true, now)).toBe("On");
  });
  it("converts IST editor dates to UTC and back", () => {
    expect(inputToIso("2026-11-27T18:00")).toBe("2026-11-27T12:30:00.000Z");
    expect(isoToInput("2026-11-27T12:30:00.000Z")).toBe("2026-11-27T18:00");
  });
  it("rejects blank, reversed, duplicate, unknown, and ineligible schedules", () => {
    for (const grants of [
      [override("stock.view", "", null)],
      [override("stock.view", null, "")],
      [override("stock.view", "2026-11-25T00:00:00Z", "2026-11-24T00:00:00Z")],
      [override("stock.view"), override("stock.view")],
      [override("unknown")],
      [override("bookings.create")],
    ])
      expect(validateOverrides(grants, {}, staff()).length).toBeGreaterThan(0);
  });
  it("requires dependencies to cover the whole action window", () => {
    const action = override(
      "stock.create",
      "2026-11-24T12:00:00Z",
      "2026-11-25T12:00:00Z",
    );
    const short = override(
      "stock.view",
      "2026-11-24T12:00:00Z",
      "2026-11-25T11:00:00Z",
    );
    expect(validateOverrides([action, short], {}, staff())).toHaveLength(1);
    expect(
      validateOverrides(
        [action, { ...short, endsAt: action.endsAt }],
        {},
        staff(),
      ),
    ).toEqual([]);
    expect(
      validateOverrides([action], { "stock.view": true }, staff()),
    ).toEqual([]);
    expect(validateOverrides([action], {}, staff())).toHaveLength(1);
  });
  it("allows a prerequisite to be switched off without deleting dependent grants", () => {
    expect(
      validateOverrides(
        [override("stock.create"), { ...override("stock.view"), mode: "off" }],
        {},
        staff(),
      ),
    ).toEqual([]);
  });
});

describe("protected transport and in-flight uploads", () => {
  it("blocks forbidden mutations before any network call", async () => {
    setAccessUser(modern({ "stock.view": true }));
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(
      request("/stock/items", { method: "POST" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not complete an upload that expires while its bytes are being sent", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const user = modern({ "stock.view": true, "stock.create": true });
    user.accessControl!.nextChangeAt = new Date(now + 1000).toISOString();
    setAccessUser(user);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              uploadId: "up",
              uploadUrl: "/api/v1/uploads/up/binary",
              headers: {},
              expiresAt: "2030-01-01T00:00:00Z",
            },
          }),
        ),
      )
      .mockImplementationOnce(async () => {
        vi.advanceTimersByTime(1000);
        return new Response(null, { status: 204 });
      });
    vi.stubGlobal("fetch", fetch);
    const image: SelectedImage = {
      file: new File(["img"], "chair.png", { type: "image/png" }),
      preview: "blob:preview",
      intentKey: "intent",
      completeKey: "complete",
    };
    await expect(
      uploadImage(image, { purpose: "stock" }),
    ).rejects.toMatchObject({ status: 403 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(image.photoId).toBeUndefined();
  });
  it("rechecks permissions before reusing a completed photo", async () => {
    setAccessUser(modern({}));
    const image: SelectedImage = {
      file: new File(["img"], "chair.png", { type: "image/png" }),
      preview: "blob:preview",
      intentKey: "intent",
      completeKey: "complete",
      photoId: "ready",
    };
    await expect(
      uploadImage(image, { purpose: "stock" }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("maps settlement, payroll, and contextual task actions separately", () => {
    expect(
      requestPermission("POST", "/temp-expenses/c/settlement/approval"),
    ).toBe("cash.approve");
    expect(
      requestPermission("POST", "/ledger/entries", {
        category: "staff_advance",
      }),
    ).toBe("finance.payroll");
    expect(
      requestPermission("PUT", "/bookings/b/tasks/t/completion", {
        completed: false,
      }),
    ).toBe("tasks.manage");
    expect(
      requestPermission("PUT", "/bookings/b/tasks/t/completion", {
        completed: true,
      }),
    ).toBe("tasks.complete");
  });
});
