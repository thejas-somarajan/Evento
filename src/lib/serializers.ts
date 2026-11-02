// Section 8.2: serializer.forRole strips customer_*, amounts and totals. In the real build this runs on the server.
import { can, isAssigned } from "./policy";
import type { Booking, Db, LedgerEntry, User } from "./types";

export type WorkerBooking = Omit<Booking, "customerName" | "customerPhone" | "notes" | "headcount">;

/** Party names are usually customer names, so workers get a neutral title (D20, STAFF-05). */
export function bookingForWorker(b: Booking): WorkerBooking {
  const { customerName: _c, customerPhone: _p, notes: _n, headcount: _h, ...rest } = b;
  return { ...rest, title: `${b.type === "event" ? "Event" : "Rental"} at ${b.venueName}` };
}

export function assignedBookings(db: Db, user: User): WorkerBooking[] {
  return db.bookings
    .filter((b) => isAssigned(db, user.id, b.id) && b.status !== "cancelled" && b.status !== "tentative")
    .map(bookingForWorker)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

export function userForViewer<T extends User>(u: T, viewer: User): T | Omit<T, "monthlySalaryPaise"> {
  if (viewer.role === "owner") return u;
  const { monthlySalaryPaise: _s, ...rest } = u;
  return rest;
}

/** LEDG-06, LEDG-08: Owner sees all; everyone else only what they created. Temps have no ledger. */
export function ledgerForUser(db: Db, user: User): LedgerEntry[] {
  if (can(db, user, "ledger.viewAll")) return db.ledger;
  if (!can(db, user, "ledger.viewOwn")) return [];
  return db.ledger.filter((e) => e.createdBy === user.id);
}
