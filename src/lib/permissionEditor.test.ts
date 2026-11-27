import { describe, it, expect } from "vitest";
import {
  changePermission,
  expandedPermissions,
  validPermissionDocument,
} from "./permissionEditor";
import {
  eligible,
  can,
  canRequest,
  companyBookings,
  permissionRegistryV2,
  type AccessUser,
  type PermissionOverride,
} from "./permissions";
const worker = {
  role: "worker",
  workerType: "permanent",
  employeeAccessV2: true,
} as const;
const baseline = Object.fromEntries(
  permissionRegistryV2.map((p) => [p.key, false]),
);
const grant = (
  key: string,
  startsAt: string | null = null,
  endsAt: string | null = null,
): PermissionOverride => ({ key, mode: "on", startsAt, endsAt });
const session = (effective: Record<string, boolean>): AccessUser => ({
  ...worker,
  id: "w",
  name: "Ansil",
  phone: "+919000000001",
  status: "active",
  mustChangePassword: false,
  accessControl: {
    version: 1,
    enforced: true,
    revision: "1",
    serverTime: new Date().toISOString(),
    nextChangeAt: null,
    effective,
  },
});
describe("explicit permanent-worker delegation", () => {
  it("separates eligibility from defaults and preserves v1 and temporary restrictions", () => {
    for (const p of permissionRegistryV2)
      expect(eligible(worker, p.key)).toBe(true);
    expect(
      eligible({ ...worker, employeeAccessV2: false }, "bookings.create"),
    ).toBe(false);
    expect(
      eligible({ ...worker, workerType: "temporary" }, "bookings.company.view"),
    ).toBe(false);
    expect(
      eligible({ ...worker, workerType: "temporary" }, "finance.payroll"),
    ).toBe(false);
    expect(can(session({}), "bookings.create")).toBe(false);
  });
  it("requires a separate effective company grant without broadening normal booking access", () => {
    const personal = session({ "bookings.view": true });
    expect(companyBookings(personal)).toBe(false);
    expect(
      companyBookings(
        session({ "bookings.view": true, "bookings.company.view": true }),
      ),
    ).toBe(true);
    expect(companyBookings(session({ "bookings.company.view": true }))).toBe(
      false,
    );
    expect(
      companyBookings({
        ...personal,
        employeeAccessV2: false,
        accessControl: {
          ...personal.accessControl!,
          effective: { "bookings.view": true, "bookings.company.view": true },
        },
      }),
    ).toBe(false);
  });
  it("includes transitive prerequisites and preserves unrelated choices", () => {
    const next = changePermission(
      "bookings.create",
      grant("bookings.create"),
      [grant("stock.create")],
      baseline,
      worker,
    );
    expect(next.map((o) => o.key)).toEqual(
      expect.arrayContaining([
        "bookings.create",
        "bookings.company.view",
        "bookings.view",
        "stock.create",
      ]),
    );
    expect(new Set(next.map((o) => o.key)).size).toBe(next.length);
    expect(
      expandedPermissions([], next, baseline, worker).map((p) => p.key),
    ).toContain("bookings.company.view");
  });
  it("covers scheduled prerequisites and never shortens their existing windows", () => {
    const start = "2026-12-01T00:00:00.000Z",
      end = "2026-12-08T00:00:00.000Z";
    const next = changePermission(
      "assets.manage",
      grant("assets.manage", start, end),
      [
        grant(
          "assets.view",
          "2026-11-28T00:00:00.000Z",
          "2026-12-02T00:00:00.000Z",
        ),
      ],
      baseline,
      worker,
    );
    expect(next.find((o) => o.key === "assets.view")).toMatchObject({
      startsAt: "2026-11-28T00:00:00.000Z",
      endsAt: end,
    });
    const permanent = changePermission(
      "assets.manage",
      grant("assets.manage"),
      next,
      baseline,
      worker,
    );
    expect(permanent.find((o) => o.key === "assets.view")).toMatchObject({
      startsAt: null,
      endsAt: null,
    });
  });
  it("uses role default only to remove an override, while Off never grants prerequisites", () => {
    expect(
      changePermission(
        "vehicles.manage",
        undefined,
        [grant("vehicles.manage")],
        baseline,
        worker,
      ),
    ).toEqual([]);
    expect(
      changePermission(
        "vehicles.manage",
        { mode: "off", startsAt: null, endsAt: null },
        [],
        baseline,
        worker,
      ),
    ).toHaveLength(1);
  });
  it("keeps settings private while allowing minimal configuration only for creators/editors", () => {
    const creator = session({
      "bookings.create": true,
      "bookings.company.view": true,
      "bookings.view": true,
    });
    expect(canRequest(creator, "GET", "/bookings/form-options")).toBe(true);
    expect(canRequest(creator, "GET", "/settings")).toBe(false);
    expect(
      canRequest(
        session({ "bookings.view": true }),
        "GET",
        "/bookings/form-options",
      ),
    ).toBe(false);
    expect(canRequest(creator, "POST", "/staff")).toBe(false);
  });
  it("rejects incomplete or corrupt saved documents before losing the draft", () => {
    const doc = {
      userId: "w",
      revision: "r",
      baseline,
      effective: baseline,
      overrides: [],
      serverTime: new Date().toISOString(),
    };
    expect(validPermissionDocument(doc, "w", worker)).toBe(true);
    for (const partial of [
      { ...doc, baseline: undefined },
      { ...doc, effective: {} },
      { ...doc, userId: "other" },
      { ...doc, revision: "" },
      { ...doc, overrides: [grant("stock.view"), grant("stock.view")] },
    ])
      expect(validPermissionDocument(partial, "w", worker)).toBe(false);
  });
});
