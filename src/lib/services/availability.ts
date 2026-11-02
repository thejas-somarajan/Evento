// Section 7: stock availability logic.
import type { Booking, BookingItem, Db, Shortage, StockUnit } from "../types";

const ON_HAND_REASONS = new Set(["purchase", "adjust", "missing", "write_off"]);

/** to_repair / repaired move stock between buckets, so they stay out of on-hand (see Prototype notes, N1). */
export function onHand(db: Db, itemId: string) {
  return db.movements.filter((m) => m.stockItemId === itemId && ON_HAND_REASONS.has(m.reason)).reduce((n, m) => n + m.qtyDelta, 0);
}

export function inRepair(db: Db, itemId: string) {
  const item = db.stockItems.find((i) => i.id === itemId);
  if (item?.isSerialised) return db.stockUnits.filter((u) => u.stockItemId === itemId && u.status === "repair").length;
  return db.movements
    .filter((m) => m.stockItemId === itemId && (m.reason === "to_repair" || m.reason === "repaired" || (m.reason === "write_off" && m.fromRepair)))
    .reduce((n, m) => n + m.qtyDelta, 0);
}

export function isConflicting(existing: Booking, line: BookingItem, S: string, E: string, now: Date) {
  if (existing.status !== "confirmed" || line.releasedAt) return false;
  const s = +new Date(S), e = +new Date(E), xs = +new Date(existing.startAt), xe = +new Date(existing.endAt);
  return xs < e && (xe > s || xe <= +now); // overlap, or event over with checklist not yet submitted
}

export function conflictingLines(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string) {
  return db.bookingItems.flatMap((line) => {
    if (line.stockItemId !== itemId || line.bookingId === excludeBookingId) return [];
    const b = db.bookings.find((x) => x.id === line.bookingId);
    return b && isConflicting(b, line, S, E, now) ? [{ line, booking: b }] : [];
  });
}

export function availability(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string) {
  const hand = onHand(db, itemId);
  const repair = inRepair(db, itemId);
  const conflicts = conflictingLines(db, itemId, S, E, now, excludeBookingId);
  const allocated = conflicts.reduce((n, c) => n + c.line.qty, 0);
  return {
    onHand: hand, inRepair: repair, allocated,
    available: hand - repair - allocated,
    holders: conflicts.map((c) => ({ bookingId: c.booking.id, title: c.booking.title, qty: c.line.qty })),
  };
}

/** A serialised unit may sit in only one unreleased, conflicting allocation. */
export function freeUnits(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string): StockUnit[] {
  const busy = new Set(conflictingLines(db, itemId, S, E, now, excludeBookingId).flatMap((c) => c.line.unitIds));
  return db.stockUnits.filter((u) => u.stockItemId === itemId && u.status === "available" && !busy.has(u.id));
}

export function shortagesFor(db: Db, bookingId: string, S: string, E: string, now: Date): Shortage[] {
  const out: Shortage[] = [];
  for (const line of db.bookingItems.filter((l) => l.bookingId === bookingId && !l.releasedAt)) {
    const item = db.stockItems.find((i) => i.id === line.stockItemId);
    if (!item) continue;
    const a = availability(db, item.id, S, E, now, bookingId);
    let short = line.qty > a.available;
    if (item.isSerialised) {
      const free = new Set(freeUnits(db, item.id, S, E, now, bookingId).map((u) => u.id));
      short = short || line.unitIds.some((id) => !free.has(id));
    }
    if (short) out.push({ itemId: item.id, itemName: item.name, needed: line.qty, free: Math.max(0, a.available), holders: a.holders });
  }
  return out;
}

/** Bookings ending shortly before S that this window depends on being returned in time (section 7). */
export function backToBack(db: Db, itemId: string, S: string, now: Date, excludeBookingId?: string) {
  const s = +new Date(S), DAY = 86_400_000;
  return db.bookingItems.flatMap((line) => {
    if (line.stockItemId !== itemId || line.bookingId === excludeBookingId || line.releasedAt) return [];
    const b = db.bookings.find((x) => x.id === line.bookingId);
    if (!b || b.status !== "confirmed") return [];
    const end = +new Date(b.endAt);
    return end <= s && end > +now && s - end <= DAY ? [{ bookingId: b.id, title: b.title, endAt: b.endAt }] : [];
  });
}

/** Stock currently out: allocated to a Confirmed booking that has started and not been released. */
export function stockOut(db: Db, now: Date) {
  return db.bookingItems.flatMap((line) => {
    const b = db.bookings.find((x) => x.id === line.bookingId);
    const item = db.stockItems.find((i) => i.id === line.stockItemId);
    if (!b || !item || line.releasedAt || b.status !== "confirmed") return [];
    if (line.dispatchStatus !== "dispatched" && +new Date(b.startAt) > +now) return [];
    return [{ line, booking: b, item }];
  });
}
