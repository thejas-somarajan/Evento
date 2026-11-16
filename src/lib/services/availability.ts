// Section 7: stock availability logic.
import type { Booking, BookingItem, Db, Shortage, StockUnit } from "../types";
import { addDays, istIso, istYmd } from "../time";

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

type BookingWindow = Pick<Booking, "type" | "startAt" | "endAt">;

export function reservationWindow(booking: BookingWindow, dispatchedAt?: string) {
  const { type, startAt, endAt } = booking;
  const start = type === "event" ? istIso(istYmd(startAt), "00:00") : startAt;
  // The booking end is exclusive, so midnight does not reserve another date.
  const end = type === "event" ? istIso(addDays(istYmd(new Date(Date.parse(endAt) - 1)), 1), "00:00") : endAt;
  return { start: dispatchedAt && Date.parse(dispatchedAt) < Date.parse(start) ? dispatchedAt : start, end };
}

function reservation(db: Db, booking: Booking, line: BookingItem, now: Date) {
  if (booking.status !== "confirmed" && (booking.status !== "completed" || booking.type !== "event")) return null;
  const window = reservationWindow(booking, line.dispatchedAt);
  const start = Date.parse(window.start);
  const end = Date.parse(window.end);
  if (booking.status === "confirmed" && !line.releasedAt) {
    return { start, end: Date.parse(booking.endAt) <= +now ? Infinity : end, qty: line.qty, unitIds: line.unitIds };
  }
  if (booking.status !== "completed" || !line.releasedAt || end <= +now) return null;
  const returned = db.returnLines.find((entry) => entry.bookingItemId === line.id);
  if (!returned?.returnedQty) return null;

  // Damaged and missing units already affect on-hand or repair counts.
  const affected = new Set(db.movements
    .filter((move) => move.bookingId === booking.id && move.stockItemId === line.stockItemId
      && (move.reason === "missing" || move.reason === "to_repair"))
    .map((move) => move.stockUnitId));
  return {
    start: Math.max(start, Date.parse(line.releasedAt)), end,
    qty: returned.returnedQty, unitIds: line.unitIds.filter((id) => !affected.has(id)),
  };
}

function conflictingLines(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string) {
  const start = Date.parse(S), end = Date.parse(E);
  return db.bookingItems.flatMap((line) => {
    if (line.stockItemId !== itemId || line.bookingId === excludeBookingId) return [];
    const booking = db.bookings.find((entry) => entry.id === line.bookingId);
    if (!booking) return [];
    const hold = reservation(db, booking, line, now);
    if (!hold) return [];
    const clippedStart = Math.max(start, hold.start);
    const clippedEnd = Math.min(end, hold.end);
    return clippedStart < clippedEnd ? [{ ...hold, start: clippedStart, end: clippedEnd, booking }] : [];
  });
}

export function availability(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string) {
  const hand = onHand(db, itemId);
  const repair = inRepair(db, itemId);
  const conflicts = conflictingLines(db, itemId, S, E, now, excludeBookingId);
  const changes = conflicts.flatMap(({ start, end, qty }) => [{ at: start, delta: qty }, { at: end, delta: -qty }]);
  changes.sort((a, b) => a.at - b.at || a.delta - b.delta);
  let held = 0;
  let allocated = 0;
  for (const { delta } of changes) {
    held += delta;
    allocated = Math.max(allocated, held);
  }
  const serialised = db.stockItems.some((item) => item.id === itemId && item.isSerialised);
  let available = hand - repair - allocated;
  if (serialised) {
    const availableUnits = freeUnitsFromConflicts(db, itemId, conflicts).length;
    allocated = db.stockUnits.filter((unit) => unit.stockItemId === itemId && unit.status === "available").length - availableUnits;
    available = Math.min(availableUnits, hand - repair - allocated);
  }
  return {
    onHand: hand, inRepair: repair, allocated, available,
    holders: conflicts.map(({ booking, qty }) => ({ bookingId: booking.id, title: booking.title, qty })),
  };
}

function freeUnitsFromConflicts(db: Db, itemId: string, conflicts: { unitIds: string[] }[]): StockUnit[] {
  const busy = new Set(conflicts.flatMap((entry) => entry.unitIds));
  return db.stockUnits.filter((unit) => unit.stockItemId === itemId && unit.status === "available" && !busy.has(unit.id));
}

/** Each selected unit must be free throughout the entire proposed window. */
export function freeUnits(db: Db, itemId: string, S: string, E: string, now: Date, excludeBookingId?: string) {
  return freeUnitsFromConflicts(db, itemId, conflictingLines(db, itemId, S, E, now, excludeBookingId));
}

export function allocationShortage(db: Db, bookingId: string, itemId: string, qty: number, unitIds: string[], window: ReturnType<typeof reservationWindow>, now: Date): Shortage | undefined {
  const item = db.stockItems.find((entry) => entry.id === itemId);
  if (!item) return;
  const { start, end } = window;
  const result = availability(db, item.id, start, end, now, bookingId);
  const free = item.isSerialised ? new Set(freeUnits(db, item.id, start, end, now, bookingId).map((unit) => unit.id)) : undefined;
  if (qty > result.available || (free && unitIds.some((id) => !free.has(id)))) {
    return { itemId, itemName: item.name, needed: qty, free: Math.max(0, result.available), holders: result.holders };
  }
}

export function shortagesFor(db: Db, booking: Booking, now: Date): Shortage[] {
  return db.bookingItems.flatMap((line) => {
    if (line.bookingId !== booking.id || line.releasedAt) return [];
    const shortage = allocationShortage(db, booking.id, line.stockItemId, line.qty, line.unitIds, reservationWindow(booking, line.dispatchedAt), now);
    return shortage ? [shortage] : [];
  });
}

/** Nearby holds that need to finish and be returned on time. */
export function backToBack(db: Db, itemId: string, S: string, now: Date, excludeBookingId?: string) {
  const start = Date.parse(S), day = 86_400_000;
  return db.bookingItems.flatMap((line) => {
    if (line.stockItemId !== itemId || line.bookingId === excludeBookingId || line.releasedAt) return [];
    const booking = db.bookings.find((entry) => entry.id === line.bookingId);
    if (booking?.status !== "confirmed" || Date.parse(booking.endAt) <= +now) return [];
    const { end } = reservationWindow(booking);
    const endAt = Date.parse(end);
    return endAt <= start && start - endAt <= day ? [{ bookingId: booking.id, title: booking.title, endAt: end }] : [];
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
