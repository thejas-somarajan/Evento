// Section 7.1: checklist submission, all or nothing.
import { uid } from "../format";
import { can } from "../policy";
import type { Db, Result, User } from "../types";
import { audit, denied, fail } from "./util";

export interface ChecklistLineInput {
  lineId: string; returned: number; damaged: number; missing: number; note?: string;
  photos: string[]; damagedUnitIds?: string[]; missingUnitIds?: string[];
}

export function submitChecklist(db: Db, actor: User, bookingId: string, lines: ChecklistLineInput[], now = new Date()): Result {
  const b = db.bookings.find((x) => x.id === bookingId);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "checklist.submit", b)) return denied();
  if (b.status !== "confirmed") return fail("Only a Confirmed booking has a checklist to submit.");
  const bookingLines = db.bookingItems.filter((l) => l.bookingId === bookingId && !l.releasedAt);
  if (+new Date(b.startAt) > +now && (b.type !== "rental" || !bookingLines.some((line) => line.dispatchStatus === "dispatched"))) {
    return fail("The checklist opens once the booking has started.");
  }
  for (const line of bookingLines) {
    const input = lines.find((i) => i.lineId === line.id);
    const name = db.stockItems.find((i) => i.id === line.stockItemId)?.name ?? "Item";
    if (!input) return fail(`Enter counts for ${name}.`);
    const nums = [input.returned, input.damaged, input.missing];
    if (nums.some((n) => !Number.isInteger(n) || n < 0)) return fail(`${name}: counts must be whole numbers, zero or more.`);
    if (input.returned + input.damaged + input.missing !== line.qty)
      return fail(`${name}: returned + damaged + missing must equal ${line.qty} sent.`);
    if (input.damaged + input.missing > 0 && input.photos.length === 0)
      return fail(`${name}: add a photo of the damaged or missing items.`);
    const damagedUnits = input.damagedUnitIds ?? [];
    const missingUnits = input.missingUnitIds ?? [];
    const affectedUnits = [...damagedUnits, ...missingUnits];
    if (line.unitIds.length && (damagedUnits.length !== input.damaged || missingUnits.length !== input.missing ||
      new Set(affectedUnits).size !== affectedUnits.length || affectedUnits.some((id) => !line.unitIds.includes(id)))) {
      return fail(`${name}: choose the damaged or missing units from this booking.`);
    }
  }

  for (const line of bookingLines) {
    const input = lines.find((i) => i.lineId === line.id)!;
    const item = db.stockItems.find((i) => i.id === line.stockItemId)!;
    const base = { stockItemId: item.id, bookingId, createdAt: now.toISOString(), createdBy: actor.id, note: input.note };
    if (item.isSerialised) {
      for (const unitId of input.missingUnitIds ?? []) {
        db.movements.push({ ...base, id: uid("mv"), stockUnitId: unitId, qtyDelta: -1, reason: "missing" });
        const u = db.stockUnits.find((x) => x.id === unitId); if (u) u.status = "retired";
      }
      for (const unitId of input.damagedUnitIds ?? []) {
        db.movements.push({ ...base, id: uid("mv"), stockUnitId: unitId, qtyDelta: 1, reason: "to_repair" });
        const u = db.stockUnits.find((x) => x.id === unitId); if (u) u.status = "repair";
      }
    } else {
      if (input.missing > 0) db.movements.push({ ...base, id: uid("mv"), qtyDelta: -input.missing, reason: "missing" });
      if (input.damaged > 0) db.movements.push({ ...base, id: uid("mv"), qtyDelta: input.damaged, reason: "to_repair" });
    }
    const returnLineId = uid("rl");
    db.returnLines.push({ id: returnLineId, bookingItemId: line.id, returnedQty: input.returned, damagedQty: input.damaged, missingQty: input.missing, note: input.note });
    input.photos.forEach((src) => db.photos.push({ id: uid("ph"), bookingId, returnLineId, kind: "damage", src, uploadedBy: actor.id, selected: false, createdAt: now.toISOString() }));
    line.dispatchStatus = "returned";
    line.releasedAt = now.toISOString();
  }
  db.checklists.push({ id: uid("cl"), bookingId, submittedBy: actor.id, submittedAt: now.toISOString() });
  b.status = "completed";
  db.alerts.forEach((a) => { if (a.bookingId === bookingId && !a.resolvedAt) a.resolvedAt = now.toISOString(); });
  audit(db, actor, "submit_checklist", "return_checklist", bookingId, `Checklist submitted for "${b.title}"; stock released`);
  return { ok: true };
}

export function rentalHasDamage(db: Db, bookingId: string) {
  const damagedLines = new Set(db.returnLines.filter((entry) => entry.damagedQty > 0).map((entry) => entry.bookingItemId));
  return db.bookingItems.some((line) => line.bookingId === bookingId && damagedLines.has(line.id));
}
