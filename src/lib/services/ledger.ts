import { uid } from "../format";
import { ledgerCategories } from "../ledgerCategories";
import { can, canViewSalary, isAssigned, isSalariedStaff } from "../policy";
import { monthKey, validDate, validMonth } from "../time";
import type { Booking, Db, LedgerCategory, LedgerEntry, Result, User } from "../types";
import { audit, denied, fail } from "./util";
import { rentalHasDamage } from "./checklist";

export interface LedgerInput {
  type: "income" | "expense"; category: LedgerCategory; amountPaise: number; entryDate: string;
  bookingId?: string; vehicleId?: string; staffUserId?: string; note?: string; billPhoto?: string;
  payrollMonth?: string;
  purchaseLines?: { stockItemId: string; qty: number; ratePaise: number }[];
}
const DAY = 86_400_000;

function checkPermission(db: Db, actor: User, i: LedgerInput): Result | null {
  if (i.type === "income") return can(db, actor, "ledger.income") ? null : denied();
  if (i.category === "Petrol" || i.category === "Event expense") return can(db, actor, "ledger.field") ? null : denied();
  if (i.category === "Salary" || i.category === "Temp wage" || i.category === "Advance") {
    const staff = db.users.find((u) => u.id === i.staffUserId);
    if (!staff || staff.status !== "active") return fail("Choose an active staff member.");
    if (i.category === "Salary") return canViewSalary(db, actor, staff) ? null : denied();
    if (i.category === "Temp wage" && staff.workerType !== "temporary") return fail("Temp wages are for temporary workers.");
    if (staff.workerType === "temporary") return can(db, actor, "pay.temp") ? null : denied();
    return isSalariedStaff(staff) && can(db, actor, "pay.permanent") ? null : fail("Only the owner can give advances to salaried staff.");
  }
  return can(db, actor, "ledger.expense") ? null : denied();
}

export function bookingLinkRule(category: LedgerCategory) {
  if (category === "Salary" || category === "Advance" || category === "Temp expense") return "none";
  if (category === "Rental" || category === "Event management" || category === "Event advance" ||
      category === "Damage payment" || category === "Event expense") return "required";
  return "optional";
}

/** The picker and the write service apply the same rules to each booking. */
export function ledgerBookingError(db: Db, actor: User, category: LedgerCategory, booking?: Booking): string | undefined {
  const link = bookingLinkRule(category);
  if (!booking) return link === "required" ? "Choose a booking." : undefined;
  if (link === "none") return "This category cannot be linked to a booking.";
  if (booking.status === "cancelled") return "Choose a booking that has not been cancelled.";
  if (actor.role === "worker" && (booking.status === "tentative" || !isAssigned(db, actor.id, booking.id))) {
    return "Choose a confirmed or completed booking you are assigned to.";
  }
  if ((category === "Event management" || category === "Event advance") && booking.type !== "event") return "Choose an event booking.";
  if (category === "Rental" && booking.type !== "rental") return "Choose a rental booking.";
  if (category === "Damage payment") {
    if (booking.type !== "rental" || booking.status !== "completed" || !rentalHasDamage(db, booking.id)) {
      return "Choose a returned rental with recorded damage.";
    }
    if (db.ledger.some((entry) => entry.bookingId === booking.id && entry.category === "Damage payment" && !entry.voidedAt)) {
      return "A damage payment has already been recorded for this rental.";
    }
  }
}

function validate(db: Db, actor: User, i: LedgerInput): Result | null {
  if (!Number.isSafeInteger(i.amountPaise) || i.amountPaise <= 0) return fail("Enter an amount above zero.");
  if (!validDate(i.entryDate)) return fail("Enter a valid payment date.");
  const booking = i.bookingId ? db.bookings.find((entry) => entry.id === i.bookingId) : undefined;
  if (i.bookingId && !booking) return fail("Choose an existing booking.");
  const bookingError = ledgerBookingError(db, actor, i.category, booking);
  if (bookingError) return fail(bookingError);
  const staff = db.users.find((entry) => entry.id === i.staffUserId);
  const payroll = i.category === "Salary" || i.category === "Advance" && staff && isSalariedStaff(staff);
  if (i.payrollMonth !== undefined && (!payroll || !validMonth(i.payrollMonth))) return fail("Choose a valid payroll month.");
  if (i.vehicleId && i.category !== "Petrol") return fail("Only petrol entries can reference a vehicle.");
  if (i.staffUserId && i.category !== "Salary" && i.category !== "Advance" && i.category !== "Temp wage") {
    return fail("Choose a staff payment category for this person.");
  }
  if (i.purchaseLines !== undefined && i.category !== "Purchase") return fail("Only purchases can add stock.");
  if (i.category === "Petrol") {
    if (!db.vehicles.some((vehicle) => vehicle.id === i.vehicleId && vehicle.active)) return fail("Petrol needs an active vehicle from Infrastructure.");
    if (!i.billPhoto) return fail("Petrol needs a bill photo.");
  }
  if (i.category === "Event expense") {
    if (!i.billPhoto) return fail("An event expense needs a bill photo.");
  }
  if (i.category === "Purchase") {
    if (!i.purchaseLines?.length) return fail("A purchase needs at least one item line.");
    if (i.purchaseLines.some((line) => !db.stockItems.some((item) => item.id === line.stockItemId && item.active) ||
      !Number.isSafeInteger(line.qty) || line.qty <= 0 || !Number.isSafeInteger(line.ratePaise) || line.ratePaise < 0)) {
      return fail("Each purchase line needs an active stock item, a whole quantity, and a valid rate.");
    }
    const total = i.purchaseLines.reduce((sum, line) => sum + line.qty * line.ratePaise, 0);
    if (!Number.isSafeInteger(total) || total !== i.amountPaise) return fail("The purchase amount must match its item lines.");
  }
  return null;
}

/** LEDG-03: a Purchase and its stock movements save together. LEDG-07: nothing else adds stock. */
export function addEntry(db: Db, actor: User, i: LedgerInput, now = new Date()): Result {
  if (i.category === "Temp expense") return fail("Post this expense through its cash settlement.");
  if (!ledgerCategories[i.type]?.includes(i.category)) return fail("Choose a category for this entry type.");
  const err = checkPermission(db, actor, i) ?? validate(db, actor, i);
  if (err) return err;
  const id = uid("le");
  const { billPhoto, purchaseLines, ...fields } = i;
  db.ledger.push({ ...fields, id, createdAt: now.toISOString(), createdBy: actor.id });
  if (billPhoto) db.photos.push({ id: uid("ph"), ledgerEntryId: id, bookingId: i.bookingId, kind: "bill", src: billPhoto, uploadedBy: actor.id, selected: false, createdAt: now.toISOString() });
  purchaseLines?.forEach((l) => {
    db.purchaseLines.push({ ...l, id: uid("pl"), ledgerEntryId: id });
    db.movements.push({ id: uid("mv"), stockItemId: l.stockItemId, qtyDelta: l.qty, reason: "purchase", ledgerEntryId: id, createdAt: now.toISOString(), createdBy: actor.id });
    const item = db.stockItems.find((s) => s.id === l.stockItemId);
    if (item?.isSerialised) {
      const n = db.stockUnits.filter((u) => u.stockItemId === item.id).length;
      for (let k = 1; k <= l.qty; k++) db.stockUnits.push({ id: uid("un"), stockItemId: item.id, code: `${item.name.slice(0, 3).toUpperCase()}-${n + k}`, label: `${item.name} #${n + k}`, status: "available" });
    }
  });
  audit(db, actor, "create", "ledger_entry", id, `${i.category} ${i.amountPaise / 100}`);
  return { ok: true, id };
}

export const canEditOwn = (e: LedgerEntry, actor: User, now = new Date()) =>
  actor.status === "active" && e.createdBy === actor.id && !e.voidedAt && e.category !== "Purchase" && e.category !== "Temp expense" && +now - +new Date(e.createdAt) < DAY;

/** LEDG-06: own entries, within 24 hours of creation. */
export function editEntry(db: Db, actor: User, id: string, patch: { amountPaise?: number; note?: string; entryDate?: string }, now = new Date()): Result {
  const e = db.ledger.find((x) => x.id === id);
  if (!e) return fail("Entry not found.");
  if (!canEditOwn(e, actor, now)) return fail("This entry can no longer be edited. Entries can be edited for 24 hours.");
  if (patch.amountPaise !== undefined && (!Number.isSafeInteger(patch.amountPaise) || patch.amountPaise <= 0)) return fail("Enter an amount above zero.");
  if (patch.entryDate !== undefined && !validDate(patch.entryDate)) return fail("Enter a valid payment date.");
  const before = { amountPaise: e.amountPaise, note: e.note };
  if (patch.amountPaise !== undefined) e.amountPaise = patch.amountPaise;
  if (patch.entryDate !== undefined) e.entryDate = patch.entryDate;
  if (patch.note !== undefined) e.note = patch.note;
  audit(db, actor, "update", "ledger_entry", id, "Edited an entry", before, { amountPaise: e.amountPaise, note: e.note });
  return { ok: true };
}

export function deleteEntry(db: Db, actor: User, id: string, now = new Date()): Result {
  const e = db.ledger.find((x) => x.id === id);
  if (!e) return fail("Entry not found.");
  if (!canEditOwn(e, actor, now)) return fail("This entry can no longer be deleted. Entries can be deleted for 24 hours.");
  db.ledger = db.ledger.filter((x) => x.id !== id);
  db.photos = db.photos.filter((p) => p.ledgerEntryId !== id);
  audit(db, actor, "delete", "ledger_entry", id, `Deleted ${e.category} entry within 24 hours`);
  return { ok: true };
}

/** LEDG-09: Owner voids with a reason. Voiding a purchase reverses its stock (Prototype notes, N6). */
export function voidEntry(db: Db, actor: User, id: string, reason: string, now = new Date()): Result {
  const e = db.ledger.find((x) => x.id === id);
  if (!e) return fail("Entry not found.");
  if (!can(db, actor, "ledger.viewAll")) return denied();
  if (e.category === "Temp expense") return fail("Correct this entry through its cash settlement.");
  if (!reason.trim()) return fail("Enter a reason.");
  if (e.voidedAt) return fail("Already voided.");
  e.voidedAt = now.toISOString(); e.voidReason = reason;
  db.purchaseLines.filter((l) => l.ledgerEntryId === id).forEach((l) =>
    db.movements.push({ id: uid("mv"), stockItemId: l.stockItemId, qtyDelta: -l.qty, reason: "adjust", ledgerEntryId: id, note: `Purchase voided: ${reason}`, createdAt: now.toISOString(), createdBy: actor.id }));
  audit(db, actor, "void", "ledger_entry", id, `Voided ${e.category}: ${reason}`);
  return { ok: true };
}

const live = (db: Db) => db.ledger.filter((e) => !e.voidedAt);

export function ledgerTotals(entries: LedgerEntry[]) {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.voidedAt) continue;
    if (entry.type === "income") income += entry.amountPaise;
    else expense += entry.amountPaise;
  }
  return { income, expense, net: income - expense };
}

export function bookingAccounts(db: Db, bookingId: string) {
  const rows = live(db).filter((entry) => entry.bookingId === bookingId);
  const advances = rows.filter((entry) => entry.category === "Event advance").reduce((total, entry) => total + entry.amountPaise, 0);
  const damagePayment = rows.find((entry) => entry.category === "Damage payment");
  return { ...ledgerTotals(rows), advances, damagePayment, hasEntries: rows.length > 0 };
}

/** PAY-03. Balance = wages recorded − advances (Prototype notes, N5). */
export function tempPay(db: Db, userId: string, month = "") {
  const mine = live(db).filter((e) => e.staffUserId === userId && (!month || monthKey(e.entryDate) === month));
  const wages = mine.filter((e) => e.category === "Temp wage").reduce((n, e) => n + e.amountPaise, 0);
  const advances = mine.filter((e) => e.category === "Advance").reduce((n, e) => n + e.amountPaise, 0);
  return { wages, advances, balance: wages - advances };
}

/** PAY-04 */
export function salaryRateAt(user: User, month: string) {
  const change = (user.salaryRateChanges ?? []).reduce<NonNullable<User["salaryRateChanges"]>[number] | undefined>((latest, rate) =>
    rate.effectiveMonth <= month && (!latest || rate.effectiveMonth > latest.effectiveMonth) ? rate : latest, undefined);
  return change?.amountPaise ?? user.monthlySalaryPaise ?? 0;
}

export function staffPaymentEntries(db: Db, actor: User, staffId: string, month: string) {
  const staff = db.users.find((user) => user.id === staffId);
  if (!staff) return [];
  const temporary = staff.role === "worker" && staff.workerType === "temporary";
  if (staff.status === "pending" || !(temporary ? can(db, actor, "pay.temp") : canViewSalary(db, actor, staff))) return [];
  return db.ledger.filter((entry) => entry.staffUserId === staff.id &&
    (entry.category === (temporary ? "Temp wage" : "Salary") ||
      entry.category === "Advance" && (temporary || can(db, actor, "pay.permanent"))) &&
    (!month || (temporary ? monthKey(entry.entryDate) : payrollMonthOf(entry)) === month));
}

const payrollMonthOf = (entry: LedgerEntry) => entry.payrollMonth ?? monthKey(entry.entryDate);

export function staffPay(db: Db, user: User, ym: string) {
  const mine = live(db).filter((e) => e.staffUserId === user.id && payrollMonthOf(e) === ym);
  const paid = mine.filter((e) => e.category === "Salary").reduce((n, e) => n + e.amountPaise, 0);
  const advances = mine.filter((e) => e.category === "Advance").reduce((n, e) => n + e.amountPaise, 0);
  const salary = salaryRateAt(user, ym);
  return { salary, advances, paid, balance: salary - paid - advances };
}
