// REP-02 to REP-04. Owner only; pages check reports.view first.
import { addMonths, istIso, istYmd, monthKey, validMonth } from "../time";
import { rentalCategoryLabel } from "../rentalCategories";
import type { Db, LedgerEntry, User } from "../types";
import { can } from "../policy";
import { inRepair, onHand } from "./availability";
import { bookingAccounts, ledgerTotals } from "./ledger";

const live = (db: Db) => db.ledger.filter((e) => !e.voidedAt);

export function financeTrend(entries: LedgerEntry[], months: string[]) {
  return months.map((m) => {
    const { income, expense, net } = ledgerTotals(entries.filter((e) => monthKey(e.entryDate) === m));
    return { month: m, income, expense, profit: net };
  });
}
export const monthlyFinance = (db: Db, months: string[]) => financeTrend(db.ledger, months);

export const lastMonths = (ym: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(ym, i - n + 1));

export function ledgerByCategory(entries: LedgerEntry[], ym: string) {
  const map = new Map<LedgerEntry["category"], { category: LedgerEntry["category"]; type: LedgerEntry["type"]; total: number }>();
  entries.filter((e) => !e.voidedAt && monthKey(e.entryDate) === ym).forEach((e) => {
    const r = map.get(e.category) ?? { category: e.category, type: e.type, total: 0 };
    r.total += e.amountPaise; map.set(e.category, r);
  });
  return [...map.values()].sort((a, b) => a.type.localeCompare(b.type) * -1 || b.total - a.total);
}
export const byCategory = (db: Db, ym: string) => ledgerByCategory(db.ledger, ym);

export function bookingProfit(db: Db) {
  return db.bookings.flatMap((b) => {
    const { income, expense, net, hasEntries } = bookingAccounts(db, b.id);
    if (!hasEntries) return [];
    return [{ booking: b, income, expense, profit: net }];
  }).sort((a, b) => b.booking.startAt.localeCompare(a.booking.startAt));
}

export function bookingAnalytics(db: Db, actor: User, month: string) {
  const events: ReturnType<typeof bookingFinanceRows> = [];
  const rentals = new Map<string, ReturnType<typeof bookingFinanceRows>>();
  if (!can(db, actor, "ledger.expense") || (month && !validMonth(month))) return { events, rentals };
  for (const row of bookingFinanceRows(db, month)) {
    if (row.booking.type === "event") events.push(row);
    else {
      const category = rentalCategoryLabel(row.booking);
      const group = rentals.get(category) ?? [];
      group.push(row);
      rentals.set(category, group);
    }
  }
  return { events, rentals };
}

function bookingFinanceRows(db: Db, month: string) {
  const start = month ? Date.parse(istIso(`${month}-01`, "00:00")) : -Infinity;
  const end = month ? Date.parse(istIso(`${addMonths(month, 1)}-01`, "00:00")) : Infinity;
  const byBooking = new Map<string, LedgerEntry[]>();
  for (const entry of db.ledger) {
    if (!entry.bookingId || entry.voidedAt || (month && monthKey(entry.entryDate) !== month)) continue;
    const rows = byBooking.get(entry.bookingId) ?? [];
    rows.push(entry);
    byBooking.set(entry.bookingId, rows);
  }
  return [...db.bookings].sort((a, b) => b.startAt.localeCompare(a.startAt)).flatMap((booking) => {
    const rows = byBooking.get(booking.id);
    const overlaps = Date.parse(booking.startAt) < end && Date.parse(booking.endAt) > start;
    return rows || overlaps ? [{ booking, ...ledgerTotals(rows ?? []) }] : [];
  });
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
