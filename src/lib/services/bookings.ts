import { uid } from "../format";
import { can } from "../policy";
import { rentalCategories } from "../rentalCategories";
import type { Booking, Db, RentalCategory, Result, Shortage, User } from "../types";
import { allocationShortage, reservationWindow, shortagesFor } from "./availability";
import { audit, denied, fail } from "./util";
import { closeUnpaidTempRequests } from "./tempExpenses";

export type BookingInput = Omit<Booking, "id" | "createdAt" | "createdBy">;

const shortageMsg = (s: Shortage[]) => `Not enough stock: ${s.map((x) => `${x.itemName} (need ${x.needed}, ${x.free} free)`).join(", ")}.`;
const rentalIsDispatched = (db: Db, booking: Booking) => booking.type === "rental" && db.bookingItems.some(
  (line) => line.bookingId === booking.id && line.dispatchStatus === "dispatched" && !line.releasedAt,
);

export function createBooking(db: Db, actor: User, input: BookingInput): Result {
  if (!can(db, actor, "booking.edit")) return denied();
  if (!input.title.trim()) return fail("Enter a party name.");
  if (input.rentalCategory && (input.type !== "rental" || !rentalCategories.includes(input.rentalCategory))) return fail("Choose a valid rental category.");
  if (+new Date(input.endAt) <= +new Date(input.startAt)) return fail("End time must be after start time.");
  const b: Booking = { ...input, id: uid("bk"), createdAt: new Date().toISOString(), createdBy: actor.id };
  db.bookings.push(b);
  audit(db, actor, "create", "booking", b.id, `Created ${b.status} booking "${b.title}"`);
  return { ok: true, id: b.id };
}

/** BOOK-07: changing the time of a Confirmed booking re-checks all its items. */
export function updateBooking(db: Db, actor: User, id: string, input: Partial<BookingInput>, now = new Date()): Result {
  const b = db.bookings.find((x) => x.id === id);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "booking.edit")) return denied();
  if (b.status === "completed" || b.status === "cancelled") return fail(`A ${b.status} booking can't be edited.`);
  if (input.status && input.status !== b.status) return fail("Use the booking's status actions to change its status.");
  const startAt = input.startAt ?? b.startAt, endAt = input.endAt ?? b.endAt;
  if (!(Date.parse(startAt) < Date.parse(endAt))) return fail("End time must be after start time.");
  const updated = { ...b, ...input };
  if (input.rentalCategory && (updated.type !== "rental" || !rentalCategories.includes(input.rentalCategory))) return fail("Choose a valid rental category.");
  if (updated.type !== b.type && db.tempExpenses.some((record) => record.bookingId === id)) return fail("An event with Temp expense history cannot become a rental.");
  if (updated.type === "event") updated.rentalCategory = undefined;
  if (b.status === "confirmed" && (startAt !== b.startAt || endAt !== b.endAt || updated.type !== b.type)) {
    const shortages = shortagesFor(db, updated, now);
    if (shortages.length) return fail(`This booking can't be saved. ${shortageMsg(shortages)}`, { shortages });
  }
  const before = { startAt: b.startAt, endAt: b.endAt };
  Object.assign(b, updated);
  audit(db, actor, "update", "booking", id, `Edited booking "${b.title}"`, before, { startAt: b.startAt, endAt: b.endAt });
  return { ok: true, id };
}

export function setRentalCategory(db: Db, actor: User, id: string, rentalCategory: RentalCategory): Result {
  if (!can(db, actor, "booking.edit")) return denied();
  const booking = db.bookings.find((item) => item.id === id && item.type === "rental");
  if (!booking || booking.status === "cancelled") return fail("Choose an active or returned rental.");
  if (!rentalCategories.includes(rentalCategory)) return fail("Choose a valid rental category.");
  const previous = booking.rentalCategory;
  booking.rentalCategory = rentalCategory;
  audit(db, actor, "update", "booking", id, "Changed rental category", previous, rentalCategory);
  return { ok: true, id };
}

/** BOOK-06: confirming re-checks stock; shortages are listed with the bookings holding them. */
export function confirmBooking(db: Db, actor: User, id: string, now = new Date()): Result {
  const b = db.bookings.find((x) => x.id === id);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "booking.edit")) return denied();
  if (b.status !== "tentative") return fail("Only a Tentative booking can be confirmed.");
  const shortages = shortagesFor(db, b, now);
  if (shortages.length) return fail(`Can't confirm. ${shortageMsg(shortages)}`, { shortages });
  b.status = "confirmed";
  db.alerts.forEach((a) => { if (a.bookingId === id && !a.resolvedAt) a.resolvedAt = now.toISOString(); });
  audit(db, actor, "confirm", "booking", id, `Confirmed "${b.title}"`);
  return { ok: true, id };
}

/** BOOK-08: cancelling releases all allocations. */
export function cancelBooking(db: Db, actor: User, id: string, now = new Date()): Result {
  const b = db.bookings.find((x) => x.id === id);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "booking.edit")) return denied();
  if (b.status === "completed" || b.status === "cancelled") return fail(`This booking is already ${b.status}.`);
  if (rentalIsDispatched(db, b)) return fail("Collect the dispatched rental stock before closing this booking.");
  b.status = "cancelled";
  closeUnpaidTempRequests(db, actor, id);
  db.bookingItems.forEach((l) => { if (l.bookingId === id && !l.releasedAt) l.releasedAt = now.toISOString(); });
  db.alerts.forEach((a) => { if (a.bookingId === id && !a.resolvedAt) a.resolvedAt = now.toISOString(); });
  audit(db, actor, "cancel", "booking", id, `Cancelled "${b.title}" and released its stock`);
  return { ok: true, id };
}

export function deleteBooking(db: Db, actor: User, id: string): Result {
  const b = db.bookings.find((x) => x.id === id);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "booking.delete")) return denied();
  if (db.tempExpenses.some((record) => record.bookingId === id)) return fail("Bookings with Temp expense history cannot be deleted.");
  if (db.workerTasks.some((record) => record.bookingId === id)) return fail("Bookings with worker task history cannot be deleted.");
  if (rentalIsDispatched(db, b)) return fail("Collect the dispatched rental stock before deleting this booking.");
  const lines = new Set(db.bookingItems.filter((l) => l.bookingId === id).map((l) => l.id));
  db.bookings = db.bookings.filter((x) => x.id !== id);
  db.bookingItems = db.bookingItems.filter((l) => l.bookingId !== id);
  db.bookingStaff = db.bookingStaff.filter((s) => s.bookingId !== id);
  db.returnLines = db.returnLines.filter((r) => !lines.has(r.bookingItemId));
  db.checklists = db.checklists.filter((c) => c.bookingId !== id);
  db.galleryLinks = db.galleryLinks.filter((g) => g.bookingId !== id);
  db.alerts = db.alerts.filter((a) => a.bookingId !== id);
  db.photos = db.photos.filter((p) => p.bookingId !== id || !!p.ledgerEntryId);
  db.ledger.forEach((e) => { if (e.bookingId === id) e.bookingId = undefined; });
  db.attendance.forEach((a) => { if (a.bookingId === id) a.bookingId = undefined; });
  audit(db, actor, "delete", "booking", id, `Deleted booking "${b.title}"`);
  return { ok: true };
}

/** ALLOC-01/02: add or change a line. A Confirmed booking can't exceed availability. */
export function setAllocation(db: Db, actor: User, bookingId: string, itemId: string, qty: number, unitIds: string[], now = new Date()): Result {
  const b = db.bookings.find((x) => x.id === bookingId);
  const item = db.stockItems.find((i) => i.id === itemId);
  if (!b || !item) return fail("Booking or item not found.");
  if (!can(db, actor, "stock.allocate")) return denied();
  if (b.status === "completed" || b.status === "cancelled") return fail(`A ${b.status} booking's stock can't be changed.`);
  const finalQty = item.isSerialised ? unitIds.length : qty;
  if (!Number.isInteger(finalQty) || finalQty <= 0) return fail(item.isSerialised ? "Pick at least one unit." : "Enter a quantity above zero.");
  if (item.isSerialised && (new Set(unitIds).size !== unitIds.length ||
    unitIds.some((id) => !db.stockUnits.some((unit) => unit.id === id && unit.stockItemId === itemId)))) {
    return fail("Pick distinct units of this item.");
  }
  const selectedUnits = item.isSerialised ? unitIds : [];
  const existing = db.bookingItems.find((l) => l.bookingId === bookingId && l.stockItemId === itemId && !l.releasedAt);
  if (existing && existing.dispatchStatus !== "pending") return fail("This line is already dispatched and can't be changed.");
  if (b.status === "confirmed") {
    const shortage = allocationShortage(db, bookingId, itemId, finalQty, selectedUnits, reservationWindow(b), now);
    if (shortage) return fail(shortageMsg([shortage]), { shortages: [shortage] });
  }
  if (existing) { existing.qty = finalQty; existing.unitIds = selectedUnits; }
  else db.bookingItems.push({ id: uid("li"), bookingId, stockItemId: itemId, qty: finalQty, unitIds: selectedUnits, dispatchStatus: "pending" });
  audit(db, actor, "allocate", "booking_item", bookingId, `${item.name} × ${finalQty} on "${b.title}"`);
  return { ok: true };
}

export function removeAllocation(db: Db, actor: User, lineId: string): Result {
  const line = db.bookingItems.find((l) => l.id === lineId);
  if (!line) return fail("Line not found.");
  if (!can(db, actor, "stock.allocate")) return denied();
  if (line.dispatchStatus !== "pending") return fail("A dispatched line can't be removed.");
  db.bookingItems = db.bookingItems.filter((l) => l.id !== lineId);
  audit(db, actor, "deallocate", "booking_item", line.bookingId, "Removed an allocation line");
  return { ok: true };
}

export function setDispatched(db: Db, actor: User, lineId: string, dispatched: boolean, now = new Date()): Result {
  const line = db.bookingItems.find((l) => l.id === lineId);
  const b = line && db.bookings.find((x) => x.id === line.bookingId);
  if (!line || !b) return fail("Line not found.");
  if (!can(db, actor, "dispatch.tick", b)) return denied();
  if (b.status !== "confirmed") return fail("Only a Confirmed booking can be dispatched.");
  if (line.dispatchStatus === "returned") return fail("This line is already returned.");
  if (dispatched === (line.dispatchStatus === "dispatched")) return { ok: true };
  const pickup = reservationWindow(b).start;
  if (dispatched && +now < Date.parse(pickup)) {
    const shortage = allocationShortage(db, b.id, line.stockItemId, line.qty, line.unitIds, { start: now.toISOString(), end: pickup }, now);
    if (shortage) return fail(`Stock is unavailable for early pickup. ${shortageMsg([shortage])}`, { shortages: [shortage] });
  }
  line.dispatchStatus = dispatched ? "dispatched" : "pending";
  line.dispatchedAt = dispatched ? now.toISOString() : undefined;
  line.dispatchedBy = dispatched ? actor.id : undefined;
  audit(db, actor, dispatched ? "dispatch" : "undo_dispatch", "booking_item", b.id, `${dispatched ? "Dispatched" : "Un-ticked"} a line on "${b.title}"`);
  return { ok: true };
}

/** STAFF-02/03: one lead per booking, always permanent. */
export function assignStaff(db: Db, actor: User, bookingId: string, userId: string, roleId: string, isLead: boolean): Result {
  const b = db.bookings.find((x) => x.id === bookingId);
  const u = db.users.find((x) => x.id === userId);
  if (!b || !u) return fail("Booking or worker not found.");
  if (!can(db, actor, "staff.assign")) return denied();
  if (u.status !== "active") return fail("Only active staff can be assigned.");
  if (isLead && u.workerType !== "permanent") return fail("Only a permanent worker can be the team lead.");
  if (isLead) db.bookingStaff.forEach((s) => { if (s.bookingId === bookingId) s.isLead = false; });
  const existing = db.bookingStaff.find((s) => s.bookingId === bookingId && s.userId === userId);
  if (existing) { existing.assignmentRoleId = roleId; existing.isLead = isLead; }
  else db.bookingStaff.push({ id: uid("bs"), bookingId, userId, assignmentRoleId: roleId, isLead });
  audit(db, actor, "assign", "booking_staff", bookingId, `${u.name} on "${b.title}"${isLead ? " as lead" : ""}`);
  return { ok: true };
}

export function unassignStaff(db: Db, actor: User, assignmentId: string): Result {
  if (!can(db, actor, "staff.assign")) return denied();
  db.bookingStaff = db.bookingStaff.filter((s) => s.id !== assignmentId);
  return { ok: true };
}
