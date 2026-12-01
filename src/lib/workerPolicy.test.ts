import { describe, it, expect } from "vitest";
import {
  baselinePermission,
  can,
  canRequest,
  eligible,
  permissionRegistryV3,
  permissionRegistryV2,
  companyBookings,
  companyFinance,
  type AccessUser,
} from "./permissions";
import { changePermission, validPermissionDocument } from "./permissionEditor";
import { policyResponse, PolicyResponseError } from "./api/privacy";
import catalog from "../../Docs/permission-catalog-v3.json";
const viewer = (
  role: "owner" | "manager" | "worker" = "worker",
  temporary = false,
): AccessUser => {
  const user: AccessUser = {
    id: "w",
    name: "Worker",
    phone: "+919000000001",
    role,
    workerType:
      role === "worker" ? (temporary ? "temporary" : "permanent") : null,
    status: "active",
    mustChangePassword: false,
    employeeAccessV2: true,
    employeeAccessV3: true,
  };
  user.accessControl = {
    version: 1,
    enforced: true,
    revision: "v3",
    serverTime: new Date().toISOString(),
    nextChangeAt: null,
    effective: Object.fromEntries(
      permissionRegistryV3.map((p) => [p.key, baselinePermission(user, p.key)]),
    ),
  };
  return user;
};
describe("permanent worker policy v3", () => {
  it("ships the exact backend catalog and rejects malformed policy sessions", () => {
    expect(catalog.data.permissions).toEqual(permissionRegistryV3);
    const malformed = { ...viewer(), accessControl: undefined };
    expect(can(malformed, "bookings.create", true)).toBe(false);
    expect(canRequest(malformed, "POST", "/bookings")).toBe(false);
    expect(canRequest(malformed, "GET", "/auth/session")).toBe(true);
    const manager = viewer("manager");
    expect(
      policyResponse(
        "/salary-advances",
        {
          data: [
            {
              id: "a",
              amountPaise: 500,
              salaryPaise: 999,
              summary: { paidPaise: 999 },
            },
          ],
        },
        manager,
      ),
    ).toEqual({ data: [{ id: "a", amountPaise: 500 }] });
    expect(
      policyResponse(
        "/temp-expenses?workerId=w",
        { data: [{ workerId: "other", amountPaise: 999 }] },
        manager,
      ),
    ).toEqual({ data: [] });
  });
  it("enables full operations but never inventory administration or payroll by default", () => {
    const user = viewer();
    for (const key of [
      "bookings.company.view",
      "bookings.create",
      "bookings.edit",
      "bookings.status",
      "bookings.allocate",
      "bookings.dispatch",
      "bookings.return",
      "staff.assign",
      "tasks.manage",
      "galleries.upload",
      "galleries.work",
      "finance.create",
    ])
      expect(can(user, key), key).toBe(true);
    for (const key of [
      "stock.create",
      "stock.edit",
      "vehicles.manage",
      "assets.manage",
      "galleries.publish",
      "staff.status",
      "finance.payroll",
      "salary_advances.manage",
      "cash.issue",
      "cash.approve",
    ])
      expect(can(user, key), key).toBe(false);
    expect(companyBookings(user)).toBe(true);
    expect(companyFinance(user)).toBe(false);
    expect(canRequest(user, "GET", "/bookings/form-options")).toBe(true);
  });
  it("preserves denial, prerequisite revocation, expiry and reset semantics", () => {
    const user = viewer(),
      baseline = { ...user.accessControl!.effective };
    user.accessControl!.effective["stock.view"] = false;
    expect(can(user, "bookings.allocate")).toBe(false);
    user.accessControl!.effective["bookings.create"] = false;
    expect(can(user, "bookings.create")).toBe(false);
    const document = {
      userId: user.id,
      revision: "2",
      serverTime: new Date().toISOString(),
      baseline,
      effective: baseline,
      overrides: [],
    };
    expect(validPermissionDocument(document, user.id, user)).toBe(true);
    expect(
      changePermission(
        "bookings.create",
        undefined,
        [{ key: "bookings.create", mode: "off", startsAt: null, endsAt: null }],
        baseline,
        user,
      ),
    ).toEqual([]);
    user.accessControl!.effective = baseline;
    expect(can(user, "bookings.create")).toBe(true);
    user.accessControl!.nextChangeAt = "2000-01-01T00:00:00Z";
    expect(can(user, "bookings.create")).toBe(false);
  });
  it("does not invent grants from defaults, or alter legacy or temporary defaults", () => {
    const user = viewer();
    user.accessControl!.effective = {};
    expect(can(user, "bookings.create")).toBe(false);
    const legacy = { ...viewer(), employeeAccessV3: false };
    expect(baselinePermission(legacy, "bookings.create")).toBe(false);
    for (const p of permissionRegistryV2)
      expect(baselinePermission(viewer("worker", true), p.key), p.key).toBe(
        baselinePermission(
          { ...viewer("worker", true), employeeAccessV3: false },
          p.key,
        ),
      );
  });
  it("keeps company money owner-only despite forged effective grants", () => {
    for (const user of [viewer(), viewer("manager")]) {
      user.accessControl!.effective["finance.payroll"] = true;
      expect(can(user, "finance.payroll")).toBe(false);
      expect(canRequest(user, "GET", "/ledger/entries?createdBy=other")).toBe(
        false,
      );
      expect(canRequest(user, "GET", "/ledger/entries?type=income")).toBe(
        false,
      );
      expect(
        canRequest(user, "POST", "/ledger/entries", {
          category: "event_expense",
        }),
      ).toBe(false);
      expect(eligible(user, "finance.payroll")).toBe(false);
      for (const path of [
        "/accounts/dashboard",
        "/payroll",
        "/reports/finance",
        "/bookings/b/accounts",
        "/temp-expenses/summary",
      ])
        expect(canRequest(user, "GET", path), path).toBe(false);
      for (const body of [
        { type: "income", category: "event_advance" },
        { type: "expense", category: "salary" },
        { type: "expense", category: "purchase" },
        { type: "expense", category: "event_expense", staffUserId: "other" },
      ])
        expect(canRequest(user, "POST", "/ledger/entries", body)).toBe(false);
      expect(
        canRequest(user, "POST", "/ledger/entries", {
          type: "expense",
          category: "event_expense",
        }),
      ).toBe(true);
    }
    expect(canRequest(viewer("owner"), "GET", "/accounts/dashboard")).toBe(
      true,
    );
    expect(
      canRequest(viewer("manager"), "POST", "/salary-advances/a/payment"),
    ).toBe(true);
    expect(canRequest(viewer(), "POST", "/salary-advances/a/payment")).toBe(
      false,
    );
    expect(canRequest(viewer(), "GET", "/me/payroll")).toBe(true);
    expect(canRequest(viewer("worker", true), "GET", "/me/payroll")).toBe(
      false,
    );
  });
  it("redacts operational monetary fields and filters leaked personal records before caching", () => {
    const user = viewer();
    expect(
      policyResponse(
        "/staff",
        { data: [{ id: "other", name: "Crew", monthlySalaryPaise: 99900 }] },
        user,
      ),
    ).toEqual({ data: [{ id: "other", name: "Crew" }] });
    expect(
      policyResponse(
        "/bookings/b",
        {
          data: {
            capabilities: { canViewAccounts: true },
            accounts: { incomePaise: 999 },
            stock: [{ ratePaise: 100, qty: 5 }],
          },
        },
        user,
      ),
    ).toEqual({
      data: { capabilities: { canViewAccounts: false }, stock: [{ qty: 5 }] },
    });
    const own = {
      id: "own",
      createdBy: "w",
      type: "expense",
      category: "event_expense",
      amountPaise: 123,
    };
    expect(
      policyResponse(
        "/ledger/entries",
        { data: [own, { ...own, createdBy: "other" }], nextCursor: null },
        user,
      ),
    ).toEqual({ data: [own], nextCursor: null });
    expect(() =>
      policyResponse(
        "/temp-expenses/other",
        { data: { workerId: "other" } },
        user,
      ),
    ).toThrow(PolicyResponseError);
    const salary = { data: { summary: { salaryPaise: 10000 } } };
    expect(policyResponse("/me/payroll", salary, user)).toEqual(salary);
    const alert = {
      kind: "salary_due",
      target: { type: "payroll", id: "other" },
      message: "Confidential balance",
    };
    expect(
      policyResponse("/alerts", { data: [alert] }, viewer("manager")),
    ).toEqual({ data: [] });
  });
});
