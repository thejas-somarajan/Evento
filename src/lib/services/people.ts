import { uid } from "../format";
import { can, isSalariedStaff } from "../policy";
import type { Db, Result, Role, User, WorkerType } from "../types";
import { addDays, istIso, istYmd, monthKey, validDate, validMonth } from "../time";
import { audit, denied, fail } from "./util";

const LOCK_MS = 15 * 60_000;
const validPassword = (v: string) => v.trim().length >= 4 && v === v.trim();
const PASSWORD_RULE = "Password must be at least 4 characters, with no spaces at the start or end.";

/** AUTH-01, AUTH-02: five wrong PINs lock the account for 15 minutes. */
export function login(db: Db, phone: string, pin: string, now = new Date()): Result {
  const u = db.users.find((x) => x.phone === phone.trim());
  if (!u) return fail("Phone number or password is wrong.");
  if (u.lockedUntil && +new Date(u.lockedUntil) > +now) {
    const mins = Math.ceil((+new Date(u.lockedUntil) - +now) / 60_000);
    return fail(`Too many wrong tries. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
  if (u.pin !== pin) {
    u.failedPins += 1;
    if (u.failedPins >= 5) { u.lockedUntil = new Date(+now + LOCK_MS).toISOString(); u.failedPins = 0; return fail("Too many wrong tries. This account is locked for 15 minutes."); }
    return fail(`Phone number or password is wrong. ${5 - u.failedPins} tries left.`);
  }
  if (u.status === "inactive") return fail("This account has been deactivated. Contact your manager.");
  u.failedPins = 0; u.lockedUntil = undefined;
  return { ok: true, id: u.id };
}

/** AUTH-03 */
export function signupTemp(db: Db, name: string, phone: string, pin: string): Result {
  if (!name.trim()) return fail("Enter your name.");
  if (!/^\d{10}$/.test(phone.trim())) return fail("Enter a 10-digit phone number.");
  if (!/^\d{4}$/.test(pin)) return fail("PIN must be 4 digits.");
  if (db.users.some((u) => u.phone === phone.trim())) return fail("This phone number is already registered.");
  const id = uid("usr");
  db.users.push({ id, name: name.trim(), phone: phone.trim(), pin, role: "worker", workerType: "temporary", status: "pending", failedPins: 0, createdAt: new Date().toISOString() });
  return { ok: true, id };
}

export function decideSignup(db: Db, actor: User, userId: string, approve: boolean): Result {
  if (!can(db, actor, "approvals.decide")) return denied();
  const u = db.users.find((x) => x.id === userId);
  if (!u || u.status !== "pending") return fail("This sign-up has already been handled.");
  u.status = approve ? "active" : "inactive";
  audit(db, actor, approve ? "approve" : "reject", "user", u.id, `${approve ? "Approved" : "Rejected"} sign-up for ${u.name}`);
  return { ok: true };
}

/** AUTH-06: sessions end at once because the shell re-checks status on every render. */
export function setActive(db: Db, actor: User, userId: string, active: boolean): Result {
  const u = db.users.find((x) => x.id === userId);
  if (!u) return fail("User not found.");
  if (!can(db, actor, "approvals.decide")) return denied();
  if (u.role === "owner") return fail("The Owner account can't be deactivated.");
  if (u.role === "manager" && actor.role !== "owner") return denied();
  u.status = active ? "active" : "inactive";
  audit(db, actor, active ? "reactivate" : "deactivate", "user", u.id, `${active ? "Reactivated" : "Deactivated"} ${u.name}`);
  return { ok: true };
}

/** AUTH-08, extended (N11): Owner adds any role below them, active at once, with a password they set. */
export function createUser(db: Db, actor: User, i: { name: string; phone: string; password: string; role: Exclude<Role, "owner">; workerType?: WorkerType; monthlySalaryPaise?: number }): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  const name = i.name.trim(), phone = i.phone.trim();
  if (!name) return fail("Enter a name.");
  if (!/^\d{10}$/.test(phone)) return fail("Enter a 10-digit phone number.");
  if (!validPassword(i.password)) return fail(PASSWORD_RULE);
  if (i.role === "worker" && !i.workerType) return fail("Choose the account type.");
  if (db.users.some((u) => u.phone === phone)) return fail("This phone number is already registered.");
  const id = uid("usr");
  const salary = i.workerType === "temporary" ? undefined : i.monthlySalaryPaise; // D15: temps have no monthly salary
  db.users.push({ id, name, phone, pin: i.password, role: i.role, workerType: i.role === "worker" ? i.workerType : undefined, monthlySalaryPaise: salary, status: "active", failedPins: 0, createdAt: new Date().toISOString() });
  audit(db, actor, "create", "user", id, `Created ${i.workerType ?? i.role} account for ${name}`);
  return { ok: true, id };
}

export function setSalary(db: Db, actor: User, userId: string, paise: number, effectiveMonth = monthKey(istYmd())): Result {
  if (!can(db, actor, "pay.permanent")) return denied();
  const u = db.users.find((x) => x.id === userId);
  if (!u || !isSalariedStaff(u) || u.status === "pending") return fail("Choose a salaried staff member.");
  if (!validMonth(effectiveMonth)) return fail("Choose a valid effective month.");
  if (!Number.isSafeInteger(paise) || paise < 0) return fail("Enter a valid salary amount.");
  const changes = u.salaryRateChanges ?? [];
  const previous = changes.find((change) => change.effectiveMonth === effectiveMonth);
  const next = { effectiveMonth, amountPaise: paise };
  u.salaryRateChanges = [...changes.filter((change) => change.effectiveMonth !== effectiveMonth), next];
  audit(db, actor, "set_salary", "user", u.id, `Updated salary for ${u.name} effective ${effectiveMonth}`, previous, next);
  return { ok: true };
}

/** AUTH-07 */
export function resetPin(db: Db, actor: User, userId: string, pin: string): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  if (!validPassword(pin)) return fail(PASSWORD_RULE);
  const u = db.users.find((x) => x.id === userId);
  if (!u) return fail("User not found.");
  u.pin = pin; u.failedPins = 0; u.lockedUntil = undefined;
  audit(db, actor, "reset_pin", "user", u.id, `Reset password for ${u.name}`);
  return { ok: true };
}

export function changeOwnPin(db: Db, actor: User, current: string, next: string): Result {
  const u = db.users.find((x) => x.id === actor.id);
  if (!u) return fail("User not found.");
  if (u.pin !== current) return fail("Current password is wrong.");
  if (!validPassword(next)) return fail(PASSWORD_RULE);
  u.pin = next;
  return { ok: true };
}

export const openCheckIn = (db: Db, userId: string) => db.attendance.find((a) => a.userId === userId && !a.checkOutAt);

/** Bookings the person works on this date (ATT-01). */
export function bookingsForDay(db: Db, userId: string, ymd: string) {
  const start = Date.parse(istIso(ymd, "00:00"));
  const end = Date.parse(istIso(addDays(ymd, 1), "00:00"));
  return db.bookings.filter((b) =>
    b.status === "confirmed" && db.bookingStaff.some((s) => s.bookingId === b.id && s.userId === userId) &&
    Date.parse(b.startAt) < end && Date.parse(b.endAt) > start);
}

export function checkIn(db: Db, actor: User, bookingId: string | undefined, now = new Date()): Result {
  if (!can(db, actor, "attendance.self")) return denied();
  if (openCheckIn(db, actor.id)) return fail("You are already checked in. Check out first."); // ATT-02
  const options = bookingsForDay(db, actor.id, istYmd(now));
  if (bookingId && !options.some((booking) => booking.id === bookingId)) return fail("Choose a confirmed booking you are assigned to on this date.");
  if (options.length > 1 && !bookingId) return fail("Choose which booking you are checking in for.");
  const id = uid("at");
  db.attendance.push({ id, userId: actor.id, bookingId: bookingId ?? options[0]?.id, checkInAt: now.toISOString() });
  audit(db, actor, "check_in", "attendance", id, `${actor.name} checked in`);
  return { ok: true, id };
}

export function checkOut(db: Db, actor: User, now = new Date()): Result {
  if (!can(db, actor, "attendance.self")) return denied();
  const a = openCheckIn(db, actor.id);
  if (!a) return fail("You aren't checked in.");
  a.checkOutAt = now.toISOString();
  audit(db, actor, "check_out", "attendance", a.id, `${actor.name} checked out`);
  return { ok: true };
}

/** ATT-04 */
const validAttendanceTimestamp = (value: string) =>
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) &&
  validDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));

export function editAttendance(db: Db, actor: User, id: string, checkInAt: string, checkOutAt: string | undefined, reason: string): Result {
  if (!can(db, actor, "attendance.editAny")) return denied();
  if (!reason.trim()) return fail("Enter a reason for the edit.");
  const a = db.attendance.find((x) => x.id === id);
  if (!a) return fail("Record not found.");
  if (!validAttendanceTimestamp(checkInAt) || (checkOutAt !== undefined && !validAttendanceTimestamp(checkOutAt))) {
    return fail("Enter valid check-in and checkout dates and times.");
  }
  if (checkOutAt && +new Date(checkOutAt) <= +new Date(checkInAt)) return fail("Check-out must be after check-in.");
  if (!checkOutAt && db.attendance.some((x) => x.id !== id && x.userId === a.userId && !x.checkOutAt)) return fail("This person already has an open check-in.");
  const before = { checkInAt: a.checkInAt, checkOutAt: a.checkOutAt };
  a.checkInAt = new Date(checkInAt).toISOString();
  a.checkOutAt = checkOutAt ? new Date(checkOutAt).toISOString() : undefined;
  a.editedBy = actor.id; a.editReason = reason.trim();
  audit(db, actor, "edit", "attendance", id, `Edited attendance: ${reason}`, before, { checkInAt, checkOutAt });
  return { ok: true };
}

/** ATT-06 */
export function requestLeave(db: Db, actor: User, fromDate: string, toDate: string, reason: string): Result {
  if (!can(db, actor, "leave.request")) return denied();
  if (!fromDate || !toDate) return fail("Choose the from and to dates.");
  if (toDate < fromDate) return fail("The to date can't be before the from date.");
  if (!reason.trim()) return fail("Enter a reason.");
  db.leave.push({ id: uid("lv"), userId: actor.id, fromDate, toDate, reason, status: "pending" });
  return { ok: true };
}

export function decideLeave(db: Db, actor: User, id: string, approve: boolean): Result {
  if (!can(db, actor, "approvals.decide")) return denied();
  const l = db.leave.find((x) => x.id === id);
  if (!l) return fail("Request not found.");
  l.status = approve ? "approved" : "rejected"; l.decidedBy = actor.id;
  audit(db, actor, approve ? "approve" : "reject", "leave_request", id, `${approve ? "Approved" : "Rejected"} leave`);
  return { ok: true };
}

export const nextDay = (ymd: string) => addDays(ymd, 1);
