// ALERT-01 to 05. The real build raises these from scheduled jobs; here they are computed on read.
import { istYmd, fmtDateShort } from "../time";
import type { Db, User } from "../types";
import { bookingForWorker } from "../serializers";
import { inRepair, onHand } from "./availability";

export interface AlertView { id: string; kind: string; message: string; href: string; level: "warn" | "info"; dismissable: boolean; action: string }

export function alertsFor(db: Db, user: User, now = new Date()): AlertView[] {
  const out: AlertView[] = [];
  const staffOffice = user.role === "owner" || user.role === "manager";

  for (const b of db.bookings) {
    if (b.status !== "confirmed") continue;
    const hours = (+now - +new Date(b.endAt)) / 3_600_000;
    if (hours < db.settings.notReturnedHours) continue;
    const isLead = db.bookingStaff.some((s) => s.bookingId === b.id && s.userId === user.id && s.isLead);
    if (!staffOffice && !isLead) continue;
    const title = staffOffice ? b.title : bookingForWorker(b).title;
    out.push({
      id: `nr-${b.id}`, kind: "Not returned", level: "warn", dismissable: false, action: "Submit checklist",
      message: `${title}, ${fmtDateShort(b.endAt)} (${Math.floor(hours)} h overdue)`,
      href: staffOffice ? `/bookings/${b.id}?tab=checklist` : `/assignment/${b.id}`,
    });
  }
  if (!staffOffice) return out;

  for (const a of db.alerts.filter((x) => !x.resolvedAt)) {
    out.push({ id: a.id, kind: "Stock conflict", level: "warn", action: "Sort out stock", message: a.message, href: `/bookings/${a.bookingId}?tab=stock`, dismissable: true });
  }
  for (const i of db.stockItems.filter((s) => s.active)) {
    const left = onHand(db, i.id) - inRepair(db, i.id);
    if (left < i.lowStockThreshold) out.push({ id: `low-${i.id}`, kind: "Low stock", level: "warn", action: "View item", message: `${i.name} (${left} left)`, href: `/stock/${i.id}`, dismissable: false });
  }
  const today = istYmd(now);
  for (const a of db.attendance.filter((x) => !x.checkOutAt && istYmd(x.checkInAt) < today)) {
    const u = db.users.find((x) => x.id === a.userId);
    out.push({ id: `open-${a.id}`, kind: "Open check-in", level: "info", action: "Fix attendance", message: `${u?.name} has not checked out since ${fmtDateShort(a.checkInAt)}`, href: "/attendance", dismissable: false });
  }
  const signups = db.users.filter((u) => u.status === "pending").length;
  if (signups) out.push({ id: "signups", kind: "Approval", level: "info", action: "Review sign-ups", message: `${signups} temp sign-up${signups > 1 ? "s" : ""} waiting for approval`, href: "/staff", dismissable: false });
  const leave = db.leave.filter((l) => l.status === "pending").length;
  if (leave) out.push({ id: "leave", kind: "Approval", level: "info", action: "Review leave", message: `${leave} leave request${leave > 1 ? "s" : ""} waiting for approval`, href: "/attendance?tab=leave", dismissable: false });
  if (user.role === "owner") {
    const requests = db.tempExpenses.filter((record) => record.status === "pending").length;
    const settlements = db.tempExpenses.filter((record) => record.status === "review").length;
    if (requests) out.push({ id: "temp-expense-requests", kind: "Approval", level: "info", action: "Review Temp expenses", message: `${requests} Temp expense request${requests > 1 ? "s" : ""} waiting for approval`, href: "/accounts/temp-expenses", dismissable: false });
    if (settlements) out.push({ id: "temp-expense-settlements", kind: "Approval", level: "info", action: "Review settlements", message: `${settlements} Temp expense settlement${settlements > 1 ? "s" : ""} waiting for review`, href: "/accounts/temp-expenses", dismissable: false });
  }
  return out;
}
