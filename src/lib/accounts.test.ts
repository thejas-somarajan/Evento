import { describe, expect, it } from "vitest";
import { buildSeed } from "./seed";
import { ledgerForUser, userForViewer } from "./serializers";
import { cancelBooking, deleteBooking, setRentalCategory, updateBooking } from "./services/bookings";
import { saveCompanyAsset, saveVehicle } from "./services/infrastructure";
import { addEntry, bookingAccounts, canEditOwn, staffPay, staffPaymentEntries, tempPay, voidEntry } from "./services/ledger";
import { setSalary } from "./services/people";
import { bookingAnalytics, monthlyFinance, petrolByVehicle } from "./services/reports";
import {
  approveTempSettlement, cashAwaitingSettlement, issueTempCash, payTempExpenseRequest, rejectTempExpenseRequest,
  reopenTempSettlement, requestTempExpense, submitTempSettlement, tempExpensesForUser,
} from "./services/tempExpenses";

const today = "2026-11-17";
const now = new Date(`${today}T12:00:00+05:30`);
const month = "2026-11";

function fixture() {
  const db = buildSeed(now);
  const user = (id: string) => db.users.find((row) => row.id === `u-${id}`)!;
  return { db, owner: user("owner"), manager: user("manager"), lead: user("anil"), worker: user("biju"), temp: user("rahul") };
}

const cash = { bookingId: "bk-today", amountPaise: 200000, reason: "Supplies for setup" };
const settlement = { spentPaise: 150000, returnedPaise: 50000, spentOn: today, receipts: ["data:image/jpeg;base64,receipt"] };

describe("Temp expenses", () => {
  it("keeps requests and payments outside the ledger until settlement posts exactly once", () => {
    const { db, owner, manager, lead, worker, temp } = fixture();
    expect(requestTempExpense(db, temp, cash, now).ok).toBe(false);
    expect(requestTempExpense(db, worker, { ...cash, bookingId: "bk-today-rental" }, now).ok).toBe(false);
    expect(requestTempExpense(db, lead, { ...cash, bookingId: "bk-past1" }, now).ok).toBe(false);
    db.bookingStaff = db.bookingStaff.filter((row) => row.bookingId !== cash.bookingId || row.userId !== worker.id);
    expect(requestTempExpense(db, worker, cash, now).ok).toBe(false);
    expect(requestTempExpense(db, { ...lead, status: "inactive" }, cash, now).ok).toBe(false);

    const request = requestTempExpense(db, lead, cash, now);
    expect(request.ok).toBe(true);
    if (!request.ok || !request.id) throw new Error("Cash request failed");
    const id = request.id;
    const previousExpense = bookingAccounts(db, cash.bookingId).expense;
    const monthlyBefore = monthlyFinance(db, [month])[0].expense;
    expect(cashAwaitingSettlement(db.tempExpenses)).toBe(0);
    expect(payTempExpenseRequest(db, lead, id, today, now).ok).toBe(false);
    expect(payTempExpenseRequest(db, manager, id, today, now).ok).toBe(true);
    expect(payTempExpenseRequest(db, owner, id, today, now).ok).toBe(false);
    expect(tempExpensesForUser(db, lead)).toHaveLength(1);
    expect(tempExpensesForUser(db, worker)).toEqual([]);
    expect(tempExpensesForUser(db, manager)[0]).toMatchObject({ issuedBy: manager.id, issuedOn: today });
    expect(cashAwaitingSettlement(db.tempExpenses)).toBe(200000);
    expect(submitTempSettlement(db, worker, id, settlement, now).ok).toBe(false);
    expect(submitTempSettlement(db, lead, id, { ...settlement, returnedPaise: 1 }, now).ok).toBe(false);
    expect(submitTempSettlement(db, lead, id, { ...settlement, spentOn: "2026-11-31" }, now).ok).toBe(false);
    expect(submitTempSettlement(db, lead, id, settlement, now).ok).toBe(true);
    expect(submitTempSettlement(db, lead, id, settlement, now).ok).toBe(false);
    expect(bookingAccounts(db, cash.bookingId).expense).toBe(previousExpense);
    expect(approveTempSettlement(db, manager, id, now).ok).toBe(true);
    expect(approveTempSettlement(db, owner, id, now).ok).toBe(false);
    expect(cashAwaitingSettlement(db.tempExpenses)).toBe(0);
    expect(bookingAccounts(db, cash.bookingId).expense - previousExpense).toBe(150000);
    expect(monthlyFinance(db, [month])[0].expense - monthlyBefore).toBe(150000);
    const entry = db.ledger.find((row) => row.tempExpenseId === id)!;
    expect(entry).toMatchObject({ bookingId: cash.bookingId, category: "Temp expense", amountPaise: 150000, staffUserId: lead.id });
    expect(canEditOwn(entry, manager, now)).toBe(false);
    expect(voidEntry(db, owner, entry.id, "Use the linked correction flow", now).ok).toBe(false);
    expect(addEntry(db, owner, { ...entry, amountPaise: 1 }, now).ok).toBe(false);
  });

  it("closes unpaid requests on cancellation and lets a manager settle upfront cash for temp workers", () => {
    const { db, manager, owner, worker, temp } = fixture();
    const request = requestTempExpense(db, worker, cash, now);
    const rejected = requestTempExpense(db, worker, { ...cash, reason: "Duplicate request" }, now);
    if (!request.ok || !request.id || !rejected.ok || !rejected.id) throw new Error("Could not request cash");
    expect(rejectTempExpenseRequest(db, manager, rejected.id, "").ok).toBe(false);
    expect(rejectTempExpenseRequest(db, manager, rejected.id, "Already covered").ok).toBe(true);
    expect(payTempExpenseRequest(db, owner, rejected.id, today, now).ok).toBe(false);
    expect(issueTempCash(db, worker, { ...cash, workerId: temp.id, issuedOn: today }, now).ok).toBe(false);
    const paid = issueTempCash(db, owner, { ...cash, workerId: temp.id, issuedOn: today }, now);
    if (!paid.ok || !paid.id) throw new Error("Could not issue cash");
    expect(tempExpensesForUser(db, temp)).toEqual([]);
    expect(tempExpensesForUser(db, manager).some((row) => row.id === paid.id)).toBe(true);
    expect(updateBooking(db, owner, cash.bookingId, { type: "rental" }, now).ok).toBe(false);
    expect(deleteBooking(db, owner, cash.bookingId).ok).toBe(false);
    expect(cancelBooking(db, manager, cash.bookingId, now).ok).toBe(true);
    expect(db.tempExpenses.find((row) => row.id === request.id)?.status).toBe("cancelled");
    expect(payTempExpenseRequest(db, manager, request.id, today, now).ok).toBe(false);
    const fullReturn = { spentPaise: 0, returnedPaise: cash.amountPaise, receipts: [] };
    expect(submitTempSettlement(db, temp, paid.id, fullReturn, now).ok).toBe(false);
    expect(submitTempSettlement(db, manager, paid.id, fullReturn, now).ok).toBe(true);
    expect(approveTempSettlement(db, manager, paid.id, now).ok).toBe(true);
    expect(db.ledger.some((row) => row.tempExpenseId === paid.id)).toBe(false);
  });

  it("returns a settlement for correction, then voids and reposts through the linked workflow", () => {
    const { db, worker, manager, owner } = fixture();
    const paid = issueTempCash(db, owner, { ...cash, workerId: worker.id, issuedOn: today }, now);
    if (!paid.ok || !paid.id) throw new Error("Could not issue cash");
    const id = paid.id;
    expect(submitTempSettlement(db, manager, id, settlement, now).ok).toBe(false);
    db.bookings.find((booking) => booking.id === cash.bookingId)!.status = "completed";
    expect(submitTempSettlement(db, worker, id, settlement, now).ok).toBe(true);
    expect(reopenTempSettlement(db, manager, id, "Receipt needs a note", now).ok).toBe(true);
    expect(approveTempSettlement(db, owner, id, now).ok).toBe(false);
    expect(submitTempSettlement(db, worker, id, { ...settlement, note: "Purchased at the market" }, now).ok).toBe(true);
    expect(approveTempSettlement(db, owner, id, now).ok).toBe(true);
    expect(reopenTempSettlement(db, manager, id, "Amount needs correction", now).ok).toBe(true);
    expect(db.ledger.find((row) => row.tempExpenseId === id)?.voidReason).toBe("Amount needs correction");
    expect(db.audit.some((row) => row.entityId === id && row.action === "reopen_settlement")).toBe(true);
    expect(submitTempSettlement(db, worker, id, { ...settlement, spentPaise: 120000, returnedPaise: 80000 }, now).ok).toBe(true);
    expect(approveTempSettlement(db, manager, id, now).ok).toBe(true);
    expect(db.ledger.filter((row) => row.tempExpenseId === id && !row.voidedAt).map((row) => row.amountPaise)).toEqual([120000]);
  });
});

it("groups rentals by one category, uses entry dates, and gives managers booking totals without other ledger entries", () => {
  const { db, owner, manager, worker } = fixture();
  db.ledger = [];
  const record = (id: string, bookingId: string | undefined, entryDate: string, amountPaise: number, type: "income" | "expense", category: "Rental" | "Damage payment" | "Other", createdBy = owner.id, voidedAt?: string) =>
    db.ledger.push({ id, bookingId, entryDate, amountPaise, type, category, createdBy, createdAt: now.toISOString(), voidedAt });

  record("rental", "bk-past3", today, 12000, "income", "Rental");
  record("damage", "bk-past3", today, 1000, "income", "Damage payment", manager.id);
  record("cost", "bk-past3", today, 4000, "expense", "Other", manager.id);
  record("old", "bk-past3", "2026-09-01", 8000, "expense", "Other");
  record("unlinked", undefined, today, 2000, "expense", "Other");
  record("void", "bk-today", today, 1000, "expense", "Other", owner.id, now.toISOString());
  record("today-cost", "bk-today", today, 500, "expense", "Other");

  expect(ledgerForUser(db, manager).map((row) => row.id)).toEqual(["damage", "cost"]);
  expect(bookingAnalytics(db, worker, month).rentals.size).toBe(0);
  const uncategorized = bookingAnalytics(db, manager, month).rentals.get("Uncategorized")!.find((row) => row.booking.id === "bk-past3");
  expect(uncategorized).toMatchObject({ income: 13000, expense: 4000, net: 9000 });
  expect(bookingAnalytics(db, manager, month).events.find((row) => row.booking.id === "bk-today")).toMatchObject({ expense: 500, net: -500 });
  expect(bookingAnalytics(db, manager, month).rentals.get("Uncategorized")?.find((row) => row.booking.id === "bk-today-rental"))
    .toMatchObject({ income: 0, expense: 0, net: 0 });
  expect(setRentalCategory(db, worker, "bk-past3", "Lighting").ok).toBe(false);
  expect(setRentalCategory(db, manager, "bk-past3", "Mixed equipment").ok).toBe(true);
  expect(db.bookings.find((booking) => booking.id === "bk-past3")?.status).toBe("completed");
  const regrouped = bookingAnalytics(db, manager, month).rentals;
  expect(regrouped.get("Uncategorized")?.some((row) => row.booking.id === "bk-past3")).toBe(false);
  expect(regrouped.get("Mixed equipment")).toHaveLength(1);
  expect(regrouped.get("Mixed equipment")?.[0]).toMatchObject({ income: 13000, expense: 4000 });
});

it("allocates salary and permanent advances to the covered period while the ledger uses the cash date", () => {
  const { db, owner, manager, worker, temp } = fixture();
  const before = staffPay(db, worker, month);
  const payment = {
    type: "expense", category: "Salary", staffUserId: worker.id, amountPaise: 125000,
    entryDate: "2026-12-01", payrollMonth: month,
  } as const;
  expect(addEntry(db, worker, payment, now).ok).toBe(false);
  expect(addEntry(db, manager, { ...payment, staffUserId: manager.id }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...payment, staffUserId: temp.id }, now).ok).toBe(false);
  expect(addEntry(db, manager, { ...payment, category: "Advance" }, now).ok).toBe(false);
  expect(addEntry(db, manager, { ...payment, payrollMonth: "2026-13" }, now).ok).toBe(false);
  const recorded = addEntry(db, manager, payment, now);
  if (!recorded.ok || !recorded.id) throw new Error("Could not record salary");
  expect(ledgerForUser(db, manager).find((entry) => entry.id === recorded.id)).toMatchObject(payment);
  expect(staffPay(db, worker, month).paid).toBe(before.paid + payment.amountPaise);
  expect(staffPay(db, worker, "2026-12").paid).toBe(0);
  expect(monthlyFinance(db, ["2026-12"])[0].expense).toBe(payment.amountPaise);
  const advance = addEntry(db, owner, { ...payment, category: "Advance" }, now);
  if (!advance.ok || !advance.id) throw new Error("Could not record advance");
  expect(staffPay(db, worker, month).advances).toBe(before.advances + payment.amountPaise);
  expect(staffPaymentEntries(db, manager, worker.id, month).some((entry) => entry.id === advance.id)).toBe(false);
  expect(staffPaymentEntries(db, owner, worker.id, month).some((entry) => entry.id === advance.id)).toBe(true);
  expect(staffPaymentEntries(db, manager, manager.id, "2026-10")).toEqual([]);
  expect(staffPaymentEntries(db, owner, manager.id, "2026-10")[0].payrollMonth).toBeUndefined();
  expect(staffPay(db, manager, "2026-10").paid).toBeGreaterThan(0);
  expect(addEntry(db, manager, { ...payment, category: "Temp wage", staffUserId: temp.id, payrollMonth: undefined }, now).ok).toBe(true);
  expect(tempPay(db, temp.id, "2026-12").wages).toBe(payment.amountPaise);
});

it("keeps salary rates by effective month and exposes the history only through authorized payroll views", () => {
  const { db, owner, manager, worker, temp } = fixture();
  const original = staffPay(db, worker, month).salary;
  expect(setSalary(db, manager, worker.id, 500000, month).ok).toBe(false);
  expect(setSalary(db, owner, temp.id, 500000, month).ok).toBe(false);
  expect(setSalary(db, owner, worker.id, 500000, "bad").ok).toBe(false);
  expect(setSalary(db, owner, worker.id, 4500000, "2027-03").ok).toBe(true);
  expect(setSalary(db, owner, worker.id, 4200000, "2026-12").ok).toBe(true);
  expect(setSalary(db, owner, worker.id, 4300000, "2026-12").ok).toBe(true);
  expect(staffPay(db, worker, month).salary).toBe(original);
  expect(staffPay(db, worker, "2027-02").salary).toBe(4300000);
  expect(staffPay(db, worker, "2027-03").salary).toBe(4500000);
  expect(userForViewer(worker, manager)).not.toHaveProperty("salaryRateChanges");
});

it("manages company assets and keeps retired vehicles linked to previous petrol entries", () => {
  const { db, owner, manager, worker } = fixture();
  const input = { name: " Label printer ", category: "Office equipment", location: "Workshop" };
  expect(saveCompanyAsset(db, worker, input).ok).toBe(false);
  const saved = saveCompanyAsset(db, manager, input);
  if (!saved.ok || !saved.id) throw new Error("Could not save asset");
  expect(db.companyAssets[0]).toMatchObject({ id: saved.id, name: "Label printer", active: true });
  expect(saveCompanyAsset(db, owner, { ...input, id: saved.id, active: false }).ok).toBe(true);
  expect(db.companyAssets[0].active).toBe(false);
  expect(saveCompanyAsset(db, owner, { ...input, id: saved.id, active: true }).ok).toBe(true);
  expect(db.companyAssets[0].active).toBe(true);

  const van = db.vehicles.find((row) => row.id === "v-van")!;
  const petrol = petrolByVehicle(db, month).find((row) => row.vehicle.id === van.id)!.total;
  expect(petrol).toBeGreaterThan(0);
  expect(saveVehicle(db, manager, { ...van, active: false }).ok).toBe(true);
  expect(petrolByVehicle(db, month).find((row) => row.vehicle.id === van.id)).toMatchObject({ total: petrol, vehicle: { active: false } });
});

it("links new ledger entries to eligible current and past bookings using the payment period", () => {
  const { db, owner, manager, worker } = fixture();
  const bookable = [
    ["bk-tentative", "Event advance"],
    ["bk-today", "Event management"],
    ["bk-past4", "Event management"],
    ["bk-past3", "Rental"],
  ] as const;
  const paymentDate = "2026-12-01";
  for (const [bookingId, category] of bookable) {
    const income = addEntry(db, manager, { type: "income", category, bookingId, amountPaise: 5300, entryDate: paymentDate }, now);
    const expense = addEntry(db, owner, { type: "expense", category: "Other", bookingId, amountPaise: 2700, entryDate: paymentDate }, now);
    if (!income.ok || !expense.ok) throw new Error("Booking entry was rejected");
    expect(db.ledger.filter((entry) => entry.id === income.id || entry.id === expense.id)).toHaveLength(2);
    expect(ledgerForUser(db, manager).filter((entry) => entry.id === income.id || entry.id === expense.id)).toHaveLength(1);
  }
  const { events, rentals } = bookingAnalytics(db, manager, "2026-12");
  expect(events.find((row) => row.booking.id === "bk-past4")).toMatchObject({ income: 5300, expense: 2700 });
  expect([...rentals.values()].flat().find((row) => row.booking.id === "bk-past3")).toMatchObject({ income: 5300, expense: 2700 });
  const expense = { type: "expense", category: "Other", amountPaise: 1200, entryDate: paymentDate } as const;
  expect(addEntry(db, owner, { ...expense, bookingId: "bk-cancelled" }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, bookingId: "missing" }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, category: "Event expense", billPhoto: "receipt" }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, category: "Event expense", bookingId: "bk-past3", billPhoto: "receipt" }, now).ok).toBe(true);
  expect(addEntry(db, worker, { ...expense, category: "Event expense", bookingId: "bk-past4", billPhoto: "receipt" }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, type: "income", category: "Rental", bookingId: "bk-today" }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, category: "Salary", staffUserId: worker.id, bookingId: "bk-today" }, now).ok).toBe(false);
  expect(addEntry(db, owner, expense, now).ok).toBe(true);
});

it("requires allocation for booking income and rejects inconsistent fields before changing balances or stock", () => {
  const { db, owner, worker } = fixture();
  const expense = { type: "expense", category: "Other", amountPaise: 1000, entryDate: today } as const;
  const original = JSON.stringify(db);
  for (const category of ["Rental", "Event management"] as const) {
    expect(addEntry(db, owner, { ...expense, type: "income", category }, now).ok).toBe(false);
  }
  expect(addEntry(db, owner, { ...expense, staffUserId: worker.id }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, vehicleId: "v-van" }, now).ok).toBe(false);
  const purchaseLines = [{ stockItemId: "i-chairs", qty: 1, ratePaise: 1000 }];
  expect(addEntry(db, owner, { ...expense, purchaseLines }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, category: "Purchase", amountPaise: 500, purchaseLines }, now).ok).toBe(false);
  expect(addEntry(db, owner, { ...expense, category: "Purchase", purchaseLines: [{ ...purchaseLines[0], stockItemId: "missing" }] }, now).ok).toBe(false);
  expect(JSON.stringify(db)).toBe(original);
  expect(addEntry(db, owner, { ...expense, category: "Purchase", bookingId: "bk-today", purchaseLines }, now).ok).toBe(true);
  expect(db.purchaseLines.at(-1)).toMatchObject(purchaseLines[0]);
});
