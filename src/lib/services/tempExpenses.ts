import { uid } from "../format";
import { can, isAssigned } from "../policy";
import { istYmd, validDate } from "../time";
import type { Db, Result, TempExpense, TempSettlement, User } from "../types";
import { audit, denied, fail } from "./util";

const positiveAmount = (value: number) => Number.isSafeInteger(value) && value > 0;
const confirmedEvent = (db: Db, id: string) =>
  db.bookings.some((booking) => booking.id === id && booking.type === "event" && booking.status === "confirmed");

export function canRequestTempExpense(db: Db, actor: User, bookingId: string) {
  return can(db, actor, "tempExpense.request") && confirmedEvent(db, bookingId) && isAssigned(db, actor.id, bookingId);
}

export function tempExpenseRecipients(db: Db, bookingId: string) {
  return db.users.filter((user) => user.role === "worker" && user.status === "active" && isAssigned(db, user.id, bookingId));
}

export function tempExpensesForUser(db: Db, actor: User) {
  if (can(db, actor, "tempExpense.manage")) return db.tempExpenses;
  if (actor.role !== "worker" || actor.workerType !== "permanent" || actor.status !== "active") return [];
  return db.tempExpenses.filter((record) => record.workerId === actor.id);
}

export function cashAwaitingSettlement(records: TempExpense[]) {
  return records.reduce((total, record) =>
    record.status === "issued" || record.status === "review" ? total + record.amountPaise : total, 0);
}

type CashInput = Pick<TempExpense, "bookingId" | "amountPaise" | "reason">;

function createRecord(db: Db, actor: User, workerId: string, input: CashInput, now: Date, issuedOn?: string): Result {
  if (!positiveAmount(input.amountPaise)) return fail("Enter an amount above zero.");
  const reason = input.reason.trim();
  if (!reason) return fail("Enter a reason for the cash.");
  const { bookingId, amountPaise } = input;
  const id = uid("te");
  const timestamp = now.toISOString();
  db.tempExpenses.push({
    id, bookingId, amountPaise, reason, workerId, createdBy: actor.id, createdAt: timestamp,
    status: issuedOn ? "issued" : "pending",
    ...(issuedOn ? { issuedOn, issuedAt: timestamp, issuedBy: actor.id } : {}),
  });
  audit(db, actor, issuedOn ? "issue" : "request", "temp_expense", id, reason);
  return { ok: true, id };
}

export function requestTempExpense(db: Db, actor: User, input: CashInput, now = new Date()): Result {
  if (!canRequestTempExpense(db, actor, input.bookingId)) return denied();
  return createRecord(db, actor, actor.id, input, now);
}

export function issueTempCash(db: Db, actor: User, input: CashInput & { workerId: string; issuedOn: string }, now = new Date()): Result {
  if (!can(db, actor, "tempExpense.manage")) return denied();
  if (!confirmedEvent(db, input.bookingId)) return fail("Choose a confirmed event.");
  if (!tempExpenseRecipients(db, input.bookingId).some((worker) => worker.id === input.workerId)) return fail("Choose an active worker assigned to this event.");
  if (!validDate(input.issuedOn) || input.issuedOn > istYmd(now)) return fail("Enter a valid handover date.");
  return createRecord(db, actor, input.workerId, input, now, input.issuedOn);
}

export function payTempExpenseRequest(db: Db, actor: User, id: string, issuedOn: string, now = new Date()): Result {
  if (!can(db, actor, "tempExpense.manage")) return denied();
  const record = db.tempExpenses.find((item) => item.id === id);
  if (!record || record.status !== "pending") return fail("This request is no longer pending.");
  if (!confirmedEvent(db, record.bookingId)) return fail("Cash can only be issued for confirmed events.");
  if (!tempExpenseRecipients(db, record.bookingId).some((worker) => worker.id === record.workerId)) return fail("The worker must be active and assigned to this event.");
  if (!validDate(issuedOn) || issuedOn > istYmd(now)) return fail("Enter a valid handover date.");
  Object.assign(record, { status: "issued", issuedOn, issuedAt: now.toISOString(), issuedBy: actor.id });
  audit(db, actor, "approve_and_pay", "temp_expense", id, "Approved the request and recorded the cash handover");
  return { ok: true, id };
}

export function rejectTempExpenseRequest(db: Db, actor: User, id: string, reason: string): Result {
  if (!can(db, actor, "tempExpense.manage")) return denied();
  const record = db.tempExpenses.find((item) => item.id === id);
  if (!record || record.status !== "pending") return fail("This request is no longer pending.");
  if (!reason.trim()) return fail("Enter a reason.");
  record.status = "rejected";
  record.decisionNote = reason.trim();
  audit(db, actor, "reject", "temp_expense", id, record.decisionNote);
  return { ok: true, id };
}

export function canSubmitTempSettlement(db: Db, actor: User, record: TempExpense) {
  if (record.status !== "issued") return false;
  const booking = db.bookings.find((item) => item.id === record.bookingId);
  if (booking?.type !== "event" || booking.status === "tentative") return false;
  const worker = db.users.find((user) => user.id === record.workerId);
  return (actor.id === record.workerId && can(db, actor, "tempExpense.request")) ||
    (worker?.workerType === "temporary" && can(db, actor, "tempExpense.manage"));
}

type SettlementInput = Pick<TempSettlement, "spentPaise" | "returnedPaise" | "spentOn" | "note" | "receipts">;

export function submitTempSettlement(db: Db, actor: User, id: string, input: SettlementInput, now = new Date()): Result {
  const record = db.tempExpenses.find((item) => item.id === id);
  if (!record || !canSubmitTempSettlement(db, actor, record)) return denied();
  const { spentPaise, returnedPaise, spentOn, note, receipts } = input;
  if (![spentPaise, returnedPaise].every((value) => Number.isSafeInteger(value) && value >= 0) ||
      spentPaise + returnedPaise !== record.amountPaise) return fail("Spending and returned cash must add up to the amount issued.");
  if (spentPaise > 0 && (!spentOn || !validDate(spentOn) || spentOn < (record.issuedOn ?? "") || spentOn > istYmd(now))) {
    return fail("Enter a spending date from the handover date through today.");
  }
  record.settlement = {
    spentPaise, returnedPaise, spentOn: spentPaise > 0 ? spentOn : undefined, note: note?.trim() || undefined,
    receipts: [...receipts], submittedAt: now.toISOString(), submittedBy: actor.id,
  };
  record.status = "review";
  record.decisionNote = undefined;
  audit(db, actor, "submit_settlement", "temp_expense", id, "Submitted event cash for settlement");
  return { ok: true, id };
}

export function approveTempSettlement(db: Db, actor: User, id: string, now = new Date()): Result {
  if (!can(db, actor, "tempExpense.manage")) return denied();
  const record = db.tempExpenses.find((item) => item.id === id);
  if (!record || record.status !== "review" || !record.settlement) return fail("This settlement is no longer awaiting review.");
  const settlement = record.settlement;
  if (db.ledger.some((entry) => entry.tempExpenseId === id && !entry.voidedAt)) return fail("Spending has already been posted for this cash issue.");
  const timestamp = now.toISOString();
  if (settlement.spentPaise > 0) {
    const ledgerEntryId = uid("le");
    db.ledger.push({
      id: ledgerEntryId, type: "expense", category: "Temp expense", amountPaise: settlement.spentPaise,
      entryDate: settlement.spentOn!, bookingId: record.bookingId, staffUserId: record.workerId,
      tempExpenseId: id, note: settlement.note ?? record.reason, createdBy: actor.id, createdAt: timestamp,
    });
    settlement.ledgerEntryId = ledgerEntryId;
    audit(db, actor, "create", "ledger_entry", ledgerEntryId, "Posted approved Temp expense spending");
  }
  settlement.approvedBy = actor.id;
  settlement.approvedAt = timestamp;
  record.status = "settled";
  audit(db, actor, "approve_settlement", "temp_expense", id, "Approved event cash settlement");
  return { ok: true, id };
}

export function reopenTempSettlement(db: Db, actor: User, id: string, reason: string, now = new Date()): Result {
  if (!can(db, actor, "tempExpense.manage")) return denied();
  const record = db.tempExpenses.find((item) => item.id === id);
  if (!record?.settlement || (record.status !== "review" && record.status !== "settled")) return fail("This settlement cannot be reopened.");
  const note = reason.trim();
  if (!note) return fail("Enter a reason.");
  const ledgerId = record.settlement.ledgerEntryId;
  if (ledgerId) {
    const entry = db.ledger.find((row) => row.id === ledgerId && row.tempExpenseId === id && !row.voidedAt);
    if (!entry) return fail("The linked expense entry could not be found.");
    entry.voidedAt = now.toISOString();
    entry.voidReason = note;
    audit(db, actor, "void", "ledger_entry", entry.id, note);
    record.settlement.ledgerEntryId = undefined;
  }
  audit(db, actor, "reopen_settlement", "temp_expense", id, note);
  record.settlement.approvedBy = undefined;
  record.settlement.approvedAt = undefined;
  record.status = "issued";
  record.decisionNote = note;
  return { ok: true, id };
}

export function closeUnpaidTempRequests(db: Db, actor: User, bookingId: string) {
  for (const record of db.tempExpenses) {
    if (record.bookingId !== bookingId || record.status !== "pending") continue;
    record.status = "cancelled";
    record.decisionNote = "Event cancelled";
    audit(db, actor, "cancel", "temp_expense", record.id, record.decisionNote);
  }
}
