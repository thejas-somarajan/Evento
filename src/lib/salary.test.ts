import { describe, expect, it } from "vitest";
import { salaryAdvanceInput } from "./salary";
import { alertHref } from "./alerts";
import { canRequest, type AccessUser } from "./permissions";
import type { SalaryAlert } from "./salary";

describe("salary advances", () => {
  it("preserves paise and salary month independently of the payment date", () => {
    expect(
      salaryAdvanceInput({
        amount: " 5000.25 ",
        payrollMonth: "2027-01",
        reason: " Family expenses ",
      }),
    ).toEqual({
      amountPaise: 500025,
      payrollMonth: "2027-01",
      reason: "Family expenses",
    });
  });
  it.each([
    "0",
    "-1",
    "1.234",
    "NaN",
    "Infinity",
    "",
    "1e3",
    "90071992547409910",
  ])("rejects invalid monetary amount %s", (amount) => {
    expect(() =>
      salaryAdvanceInput({
        amount,
        payrollMonth: "2026-11",
        reason: "Expenses",
      }),
    ).toThrow();
  });
  it("rejects impossible months and blank reasons", () => {
    expect(() =>
      salaryAdvanceInput({
        amount: "1",
        payrollMonth: "2026-13",
        reason: "Expenses",
      }),
    ).toThrow();
    expect(() =>
      salaryAdvanceInput({
        amount: "1",
        payrollMonth: "2026-11",
        reason: "   ",
      }),
    ).toThrow();
  });
  it("retains exact paise at the JSON safe-integer boundary", () => {
    expect(
      salaryAdvanceInput({
        amount: "90071992547409.91",
        payrollMonth: "2026-11",
        reason: "Expenses",
      }).amountPaise,
    ).toBe(Number.MAX_SAFE_INTEGER);
    expect(() =>
      salaryAdvanceInput({
        amount: "90071992547409.92",
        payrollMonth: "2026-11",
        reason: "Expenses",
      }),
    ).toThrow();
  });
  it("keeps personal salary requests restricted to active permanent workers", () => {
    const worker: AccessUser = {
      id: "w",
      name: "Worker",
      phone: "9000000000",
      role: "worker",
      workerType: "permanent",
      status: "active",
      mustChangePassword: false,
    };
    expect(canRequest(worker, "POST", "/me/salary-advances")).toBe(true);
    for (const patch of [
      { workerType: "temporary" },
      { role: "manager" },
      { status: "inactive" },
      { mustChangePassword: true },
    ] as Partial<AccessUser>[])
      expect(
        canRequest({ ...worker, ...patch }, "GET", "/me/payroll?month=2026-11"),
      ).toBe(false);
  });
  it("opens the correct month and worker from a salary due alert", () => {
    const alert: SalaryAlert = {
      id: "due",
      kind: "salary_due",
      level: "warn",
      message: "Salary due",
      dismissible: false,
      createdAt: "2026-11-27T00:00:00Z",
      target: { type: "payroll", id: "worker/id", month: "2026-11" },
    };
    expect(alertHref(alert)).toBe(
      "/accounts/salaries?month=2026-11&staff=worker%2Fid",
    );
    expect(alertHref({ ...alert, target: { type: "salary_advances" } })).toBe(
      "/accounts/salaries#salary-advance-requests",
    );
  });
});
