// Section 8.2: serializer.forRole strips customer_*, amounts and totals. In the real build this runs on the server.
import { can, isAssigned } from "./policy";
import type { Booking, Db, LedgerEntry, User } from "./types";

export type WorkerBooking = Pick<Booking, "id" | "type" | "status" | "slot" | "startAt" | "endAt" | "venueName" | "venueAddress" | "mapUrl" | "rentalCategory"> & { title: string };

/** Party names are usually customer names, so workers get a neutral title (D20, STAFF-05). */
export function bookingForWorker(b: Booking): WorkerBooking {
  const { id, type, status, slot, startAt, endAt, venueName, venueAddress, mapUrl, rentalCategory } = b;
  return { id, type, status, slot, startAt, endAt, venueName, venueAddress, mapUrl, rentalCategory,
    title: `${type === "event" ? "Event" : "Rental"} at ${venueName}` };
}

export function assignmentItemsForWorker(db: Db, actor: User, bookingId: string) {
  const booking = db.bookings.find((row) => row.id === bookingId);
  const viewer = db.users.find((user) => user.id === actor.id && user.status === "active");
  return actor.status === "active" && viewer && booking && can(db, viewer, "stock.viewAssigned", booking)
    ? db.bookingItems.filter((row) => row.bookingId === bookingId) : [];
}

export function assignedBookings(db: Db, user: User): WorkerBooking[] {
  if (user.status !== "active" || !db.users.some((row) => row.id === user.id && row.status === "active")) return [];
  return db.bookings
    .filter((b) => isAssigned(db, user.id, b.id) && b.status !== "tentative" && (b.status !== "cancelled" ||
      db.workerTasks.some((task) => task.bookingId === b.id && (
        task.workerId === user.id ||
        (user.workerType === "permanent" && db.bookingStaff.some((row) => row.bookingId === b.id && row.userId === user.id && row.isLead))))))
    .map(bookingForWorker)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

export function userForViewer<T extends User>(u: T, viewer: User): T | Omit<T, "monthlySalaryPaise" | "salaryRateChanges"> {
  if (viewer.role === "owner") return u;
  const { monthlySalaryPaise: _s, salaryRateChanges: _rates, ...rest } = u;
  return rest;
}

/** LEDG-06, LEDG-08: Owner sees all; everyone else only what they created. Temps have no ledger. */
export function ledgerForUser(db: Db, user: User): LedgerEntry[] {
  if (can(db, user, "ledger.viewAll")) return db.ledger;
  if (!can(db, user, "ledger.viewOwn")) return [];
  return db.ledger.filter((e) => e.createdBy === user.id);
}
