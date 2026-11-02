// REP-02 to REP-04. Owner only; pages check reports.view first.
import { addMonths, istYmd, monthKey } from "../time";
import type { Db } from "../types";
import { inRepair, onHand } from "./availability";

const live = (db: Db) => db.ledger.filter((e) => !e.voidedAt);

export function monthlyFinance(db: Db, months: string[]) {
  return months.map((m) => {
    const rows = live(db).filter((e) => monthKey(e.entryDate) === m);
    const income = rows.filter((e) => e.type === "income").reduce((n, e) => n + e.amountPaise, 0);
    const expense = rows.filter((e) => e.type === "expense").reduce((n, e) => n + e.amountPaise, 0);
    return { month: m, income, expense, profit: income - expense };
  });
}

export const lastMonths = (ym: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(ym, i - n + 1));

export function byCategory(db: Db, ym: string) {
  const map = new Map<string, { category: string; type: string; total: number }>();
  live(db).filter((e) => monthKey(e.entryDate) === ym).forEach((e) => {
    const r = map.get(e.category) ?? { category: e.category, type: e.type, total: 0 };
    r.total += e.amountPaise; map.set(e.category, r);
  });
  return [...map.values()].sort((a, b) => a.type.localeCompare(b.type) * -1 || b.total - a.total);
}

export function bookingProfit(db: Db) {
  return db.bookings.flatMap((b) => {
    const rows = live(db).filter((e) => e.bookingId === b.id);
    if (!rows.length) return [];
    const income = rows.filter((e) => e.type === "income").reduce((n, e) => n + e.amountPaise, 0);
    const expense = rows.filter((e) => e.type === "expense").reduce((n, e) => n + e.amountPaise, 0);
    return [{ booking: b, income, expense, profit: income - expense }];
  }).sort((a, b) => b.booking.startAt.localeCompare(a.booking.startAt));
}

/** Share of on-hand stock out on an average day across the last 30 days. */
export function utilisation(db: Db, now = new Date()) {
  const DAYS = 30, DAY = 86_400_000;
  const from = +now - DAYS * DAY;
  return db.stockItems.filter((i) => i.active).map((i) => {
    const hand = onHand(db, i.id);
    let qtyDays = 0;
    for (const l of db.bookingItems.filter((x) => x.stockItemId === i.id)) {
      const b = db.bookings.find((x) => x.id === l.bookingId);
      if (!b || (b.status !== "confirmed" && b.status !== "completed")) continue;
      const s = Math.max(+new Date(b.startAt), from), e = Math.min(+new Date(l.releasedAt ?? b.endAt), +now);
      if (e > s) qtyDays += (l.qty * Math.max(1, Math.ceil((e - s) / DAY)));
    }
    const pct = hand > 0 ? Math.min(100, Math.round((qtyDays / (hand * DAYS)) * 100)) : 0;
    return { item: i, onHand: hand, inRepair: inRepair(db, i.id), pct };
  }).sort((a, b) => b.pct - a.pct);
}

export function damageHistory(db: Db) {
  return db.returnLines.filter((r) => r.damagedQty + r.missingQty > 0).flatMap((r) => {
    const line = db.bookingItems.find((l) => l.id === r.bookingItemId);
    const b = line && db.bookings.find((x) => x.id === line.bookingId);
    const item = line && db.stockItems.find((i) => i.id === line.stockItemId);
    return b && item ? [{ id: r.id, booking: b, item, damaged: r.damagedQty, missing: r.missingQty, note: r.note }] : [];
  }).sort((a, b) => b.booking.startAt.localeCompare(a.booking.startAt));
}

export function attendanceByPerson(db: Db, ym: string) {
  return db.users.filter((u) => u.status !== "pending").flatMap((u) => {
    const rows = db.attendance.filter((a) => a.userId === u.id && monthKey(istYmd(a.checkInAt)) === ym);
    if (!rows.length) return [];
    const hours = rows.reduce((n, a) => n + (a.checkOutAt ? (+new Date(a.checkOutAt) - +new Date(a.checkInAt)) / 3_600_000 : 0), 0);
    return [{ user: u, days: new Set(rows.map((a) => istYmd(a.checkInAt))).size, hours: Math.round(hours), open: rows.filter((a) => !a.checkOutAt).length }];
  }).sort((a, b) => b.days - a.days);
}

export function petrolByVehicle(db: Db, ym: string) {
  return db.vehicles.map((v) => ({
    vehicle: v,
    total: live(db).filter((e) => e.category === "Petrol" && e.vehicleId === v.id && monthKey(e.entryDate) === ym).reduce((n, e) => n + e.amountPaise, 0),
  })).sort((a, b) => b.total - a.total);
}
