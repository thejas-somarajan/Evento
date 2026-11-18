import { describe, expect, it } from "vitest";
import { buildSeed } from "./seed";
import { alertsFor } from "./services/alerts";
import { approveTempSettlement, payTempExpenseRequest, rejectTempExpenseRequest, reopenTempSettlement, requestTempExpense, submitTempSettlement } from "./services/tempExpenses";

const now = new Date("2026-11-18T12:00:00+05:30");
const date = "2026-11-18";

describe("Owner cash action alerts", () => {
  it("tracks request and settlement actions through payment, correction and approval", () => {
    const db = buildSeed(now);
    const owner = db.users.find((user) => user.role === "owner")!;
    const manager = db.users.find((user) => user.role === "manager")!;
    const worker = db.users.find((user) => user.id === "u-anil")!;
    const cashAlerts = () => alertsFor(db, owner, now).filter((alert) => alert.id.startsWith("temp-expense-"));
    const request = requestTempExpense(db, worker, { bookingId: "bk-today", amountPaise: 100000, reason: "Setup supplies" }, now);
    if (!request.ok || !request.id) throw new Error("Could not request cash");
    expect(cashAlerts()).toMatchObject([{ id: "temp-expense-requests", href: "/accounts/temp-expenses", dismissable: false }]);
    expect(alertsFor(db, manager, now).some((alert) => alert.id.startsWith("temp-expense-"))).toBe(false);
    expect(alertsFor(db, worker, now).some((alert) => alert.id.startsWith("temp-expense-"))).toBe(false);
    expect(payTempExpenseRequest(db, owner, request.id, date, now).ok).toBe(true);
    expect(cashAlerts()).toEqual([]);
    expect(submitTempSettlement(db, worker, request.id, { spentPaise: 0, returnedPaise: 100000, receipts: [] }, now).ok).toBe(true);
    expect(cashAlerts().map((alert) => alert.id)).toEqual(["temp-expense-settlements"]);
    expect(reopenTempSettlement(db, owner, request.id, "Confirm cash returned", now).ok).toBe(true);
    expect(cashAlerts()).toEqual([]);
    expect(submitTempSettlement(db, worker, request.id, { spentPaise: 0, returnedPaise: 100000, receipts: [] }, now).ok).toBe(true);
    expect(approveTempSettlement(db, owner, request.id, now).ok).toBe(true);
    expect(cashAlerts()).toEqual([]);
  });

  it("groups pending requests once, removes rejected requests and keeps warnings first", () => {
    const db = buildSeed(now);
    const owner = db.users.find((user) => user.role === "owner")!;
    const worker = db.users.find((user) => user.id === "u-anil")!;
    for (const reason of ["Supplies", "Transport"]) {
      expect(requestTempExpense(db, worker, { bookingId: "bk-today", amountPaise: 10000, reason }, now).ok).toBe(true);
    }
    const alerts = alertsFor(db, owner, now);
    const pending = alerts.filter((alert) => alert.id === "temp-expense-requests");
    expect(pending).toHaveLength(1);
    expect(pending[0].message).toBe("2 Temp expense requests waiting for approval");
    const firstApproval = alerts.findIndex((alert) => alert.kind === "Approval");
    expect(alerts.slice(firstApproval).every((alert) => alert.level !== "warn")).toBe(true);
    for (const record of db.tempExpenses) expect(rejectTempExpenseRequest(db, owner, record.id, "Already covered").ok).toBe(true);
    expect(alertsFor(db, owner, now).some((alert) => alert.id === "temp-expense-requests")).toBe(false);
  });
});
