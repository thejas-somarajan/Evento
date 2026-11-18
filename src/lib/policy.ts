// Permission matrix, section 2.1. Column order: owner, manager, lead, permanent, temp.
import type { Booking, Db, User } from "./types";

type Cols = readonly [boolean, boolean, boolean, boolean, boolean];
const Y = true, N = false;
export const MATRIX = {
  "booking.viewAll":      [Y, Y, N, N, N],
  "booking.viewAssigned": [Y, Y, Y, Y, Y],
  "booking.customer":     [Y, Y, N, N, N],
  "booking.logistics":    [Y, Y, Y, Y, Y],
  "booking.edit":         [Y, Y, N, N, N],
  "booking.delete":       [Y, N, N, N, N],
  "stock.allocate":       [Y, Y, N, N, N],
  "stock.viewAssigned":   [Y, Y, Y, Y, N],
  "dispatch.tick":        [Y, Y, Y, N, N],
  "staff.assign":         [Y, Y, N, N, N],
  "checklist.submit":     [Y, Y, Y, N, N],
  "photo.upload":         [Y, Y, Y, N, N],
  "gallery.upload":       [Y, Y, Y, Y, N],
  "leave.request":        [N, N, Y, Y, N], // ATT-06: permanent staff
  "gallery.manage":       [Y, Y, N, N, N],
  "stock.manage":         [Y, Y, N, N, N],
  "ledger.income":        [Y, Y, N, N, N],
  "ledger.expense":       [Y, Y, N, N, N],
  "ledger.field":         [Y, Y, Y, Y, N],
  "pay.temp":             [Y, Y, N, N, N],
  "pay.permanent":        [Y, N, N, N, N],
  "pay.salary":           [Y, Y, N, N, N],
  "ledger.viewAll":       [Y, N, N, N, N],
  "ledger.viewOwn":       [Y, Y, Y, Y, N],
  "tempExpense.manage":   [Y, Y, N, N, N],
  "tempExpense.request":  [N, N, Y, Y, N],
  "infrastructure.manage":[Y, Y, N, N, N],
  "reports.view":         [Y, N, N, N, N],
  "approvals.decide":     [Y, Y, N, N, N],
  "attendance.self":      [N, Y, Y, Y, Y], // Changed from the FRD: the Owner has no attendance of their own (N12)
  "attendance.editAny":   [Y, Y, N, N, N],
  "settings.manage":      [Y, N, N, N, N],
} as const satisfies Record<string, Cols>;
export type Action = keyof typeof MATRIX;

export const isSalariedStaff = (user: User) => user.role === "manager" ||
  (user.role === "worker" && user.workerType === "permanent");

export const canViewSalary = (db: Pick<Db, "bookingStaff">, actor: User, target: User) =>
  can(db, actor, "pay.salary") && target.status !== "pending" && isSalariedStaff(target) &&
  (actor.role === "owner" || target.role === "worker");

export const isAssigned = (db: Pick<Db, "bookingStaff">, userId: string, bookingId: string) =>
  db.bookingStaff.some((s) => s.userId === userId && s.bookingId === bookingId);

/** Lead powers apply only where this permanent worker is the lead, until the booking is completed. */
export const isLeadOf = (db: Pick<Db, "bookingStaff">, user: User, booking: Booking) =>
  user.role === "worker" && user.workerType === "permanent" && booking.status !== "completed" && booking.status !== "cancelled" &&
  db.bookingStaff.some((s) => s.bookingId === booking.id && s.userId === user.id && s.isLead);

export function can(db: Pick<Db, "bookingStaff">, user: User | undefined, action: Action, booking?: Booking): boolean {
  if (!user || user.status !== "active") return false;
  const cols: Cols = MATRIX[action];
  if (action === "gallery.upload") {
    if (!booking || booking.type !== "event" || (booking.status !== "confirmed" && booking.status !== "completed")) return false;
    if (user.role === "worker") return user.workerType === "permanent" && isAssigned(db, user.id, booking.id);
  }
  if (user.role === "owner") return cols[0];
  if (user.role === "manager") return cols[1];
  if (user.workerType === "temporary") {
    if (action === "booking.viewAssigned" || action === "booking.logistics") return !booking || isAssigned(db, user.id, booking.id);
    return cols[4];
  }
  if (action === "booking.viewAssigned" || action === "booking.logistics" || action === "stock.viewAssigned") return !booking || isAssigned(db, user.id, booking.id);
  if (cols[3]) return true;
  return cols[2] && !!booking && isLeadOf(db, user, booking);
}
