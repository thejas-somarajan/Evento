import { uid } from "../format";
import { can, isAssigned } from "../policy";
import type { Db, LedgerCategory, LedgerEntry, Result, User } from "../types";
import { audit, denied, fail } from "./util";

export interface LedgerInput {
  type: "income" | "expense"; category: LedgerCategory; amountPaise: number; entryDate: string;
  bookingId?: string; vehicleId?: string; staffUserId?: string; note?: string; billPhoto?: string;
  purchaseLines?: { stockItemId: string; qty: number; ratePaise: number }[];
}
const DAY = 86_400_000;

function checkPermission(db: Db, actor: User, i: LedgerInput): Result | null {
  if (i.type === "income") return can(db, actor, "ledger.income") ? null : denied();
  if (i.category === "Petrol" || i.category === "Event expense") return can(db, actor, "ledger.field") ? null : denied();
  if (i.category === "Salary") return can(db, actor, "pay.permanent") ? null : denied();
  if (i.category === "Temp wage" || i.category === "Advance") {
    const staff = db.users.find((u) => u.id === i.staffUserId);
    if (!staff) return fail("Choose a staff member.");
    if (i.category === "Temp wage" && staff.workerType !== "temporary") return fail("Temp wages are for temporary workers.");
    if (staff.workerType === "temporary") return can(db, actor, "pay.temp") ? null : denied();
    return can(db, actor, "pay.permanent") ? null : fail("Only the Owner can give advances to permanent staff."); // O1 default
  }
  return can(db, actor, "ledger.expense") ? null : denied();
}

function validate(db: Db, actor: User, i: LedgerInput): Result | null {
  if (!Number.isInteger(i.amountPaise) || i.amountPaise <= 0) return fail("Enter an amount above zero.");
  if (i.category === "Petrol") {
    if (!i.vehicleId) return fail("Petrol needs a vehicle.");
    if (!i.billPhoto) return fail("Petrol needs a bill photo.");
  }
  if (i.category === "Event expense") {
    if (!i.bookingId) return fail("An event expense needs a booking.");
    if (!i.billPhoto) return fail("An event expense needs a bill photo.");
    if (actor.role === "worker" && !isAssigned(db, actor.id, i.bookingId)) return fail("You can only pick bookings you are assigned to.");
  }
  if (i.category === "Salary" && !i.staffUserId) return fail("Choose a staff member.");
  if (i.category === "Purchase") {
    if (!i.purchaseLines?.length) return fail("A purchase needs at least one item line.");
    if (i.purchaseLines.some((l) => !l.stockItemId || !Number.isInteger(l.qty) || l.qty <= 0)) return fail("Each item line needs an item and a quantity.");
  }
  return null;
}

/** LEDG-03: a Purchase and its stock movements save together. LEDG-07: nothing else adds stock. */
export function addEntry(db: Db, actor: User, i: LedgerInput, now = new Date()): Result {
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
  e.createdBy === actor.id && !e.voidedAt && e.category !== "Purchase" && +now - +new Date(e.createdAt) < DAY;

/** LEDG-06: own entries, within 24 hours of creation. */
export function editEntry(db: Db, actor: User, id: string, patch: { amountPaise?: number; note?: string; entryDate?: string }, now = new Date()): Result {
  const e = db.ledger.find((x) => x.id === id);
  if (!e) return fail("Entry not found.");
  if (!canEditOwn(e, actor, now)) return fail("This entry can no longer be edited. Entries can be edited for 24 hours.");
  if (patch.amountPaise !== undefined && patch.amountPaise <= 0) return fail("Enter an amount above zero.");
  const before = { amountPaise: e.amountPaise, note: e.note };
  Object.assign(e, patch);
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
  if (!reason.trim()) return fail("Enter a reason.");
  if (e.voidedAt) return fail("Already voided.");
  e.voidedAt = now.toISOString(); e.voidReason = reason;
  db.purchaseLines.filter((l) => l.ledgerEntryId === id).forEach((l) =>
    db.movements.push({ id: uid("mv"), stockItemId: l.stockItemId, qtyDelta: -l.qty, reason: "adjust", ledgerEntryId: id, note: `Purchase voided: ${reason}`, createdAt: now.toISOString(), createdBy: actor.id }));
  audit(db, actor, "void", "ledger_entry", id, `Voided ${e.category}: ${reason}`);
  return { ok: true };
}

export function saveVehicle(db: Db, actor: User, v: { id?: string; name: string; regNumber: string; active?: boolean }): Result {
  if (!can(db, actor, "ledger.expense")) return denied();
  if (!v.name.trim() || !v.regNumber.trim()) return fail("Enter a name and registration number.");
  if (v.id) { const x = db.vehicles.find((y) => y.id === v.id); if (x) Object.assign(x, v); return { ok: true }; }
  db.vehicles.push({ id: uid("vh"), name: v.name, regNumber: v.regNumber, active: true });
  return { ok: true };
}

const live = (db: Db) => db.ledger.filter((e) => !e.voidedAt);

/** PAY-03. Balance = wages recorded − advances (Prototype notes, N5). */
export function tempPay(db: Db, userId: string) {
  const mine = live(db).filter((e) => e.staffUserId === userId);
  const wages = mine.filter((e) => e.category === "Temp wage").reduce((n, e) => n + e.amountPaise, 0);
  const advances = mine.filter((e) => e.category === "Advance").reduce((n, e) => n + e.amountPaise, 0);
  return { wages, advances, balance: wages - advances };
}

/** PAY-04 */
export function staffPay(db: Db, user: User, ym: string) {
  const mine = live(db).filter((e) => e.staffUserId === user.id && e.entryDate.startsWith(ym));
  const paid = mine.filter((e) => e.category === "Salary").reduce((n, e) => n + e.amountPaise, 0);
  const advances = mine.filter((e) => e.category === "Advance").reduce((n, e) => n + e.amountPaise, 0);
  const salary = user.monthlySalaryPaise ?? 0;
  return { salary, advances, paid, balance: salary - paid - advances };
}
