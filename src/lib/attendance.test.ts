import { describe, expect, it } from "vitest";
import { attendanceCounts, attendanceForDay } from "./attendance";
import { buildSeed } from "./seed";
import { bookingsForDay, checkIn, checkOut, editAttendance } from "./services/people";
import { istIso } from "./time";
import type { Attendance } from "./types";

const now = new Date(istIso("2026-11-18", "15:00"));
const record = (id: string, userId: string, checkInAt: string, checkOutAt?: string): Attendance => ({ id, userId, checkInAt, checkOutAt });

describe("attendance calendar dates", () => {
  const records = [
    record("overnight", "worker-1", istIso("2026-10-31", "22:30"), istIso("2026-11-01", "01:15")),
    record("second-shift", "worker-1", istIso("2026-11-01", "09:00"), istIso("2026-11-01", "18:00")),
    record("midnight-checkout", "worker-2", istIso("2026-10-31", "19:00"), istIso("2026-11-01", "00:00")),
    record("still-open", "worker-3", istIso("2026-10-30", "08:00")),
  ];

  it("counts distinct staff per IST date and includes every overlapping overnight session", () => {
    const counts = attendanceCounts(records, ["2026-10-31", "2026-11-01", "2026-11-18", "2026-11-19"], now);
    expect([...counts.values()]).toEqual([3, 2, 1, 0]);
    expect(attendanceForDay(records, "2026-11-01", now).map((row) => row.id)).toEqual(["still-open", "overnight", "second-shift"]);
    expect(attendanceForDay(records, "2026-10-31", now).some((row) => row.id === "midnight-checkout")).toBe(true);
  });

  it("ends open attendance at the present date and handles leap-day and invalid legacy timestamps", () => {
    const midnight = new Date(istIso("2026-11-18", "00:00"));
    expect(attendanceForDay(records, "2026-11-18", midnight).map((row) => row.id)).toEqual(["still-open"]);
    const leap = [record("leap", "worker-1", istIso("2028-02-29", "23:00"), istIso("2028-03-01", "01:00"))];
    expect(attendanceForDay(leap, "2028-02-29", now)).toHaveLength(1);
    expect(attendanceForDay(leap, "2028-03-01", now)).toHaveLength(1);
    expect(attendanceForDay([record("invalid", "worker-1", "bad")], "2026-11-18", now)).toEqual([]);
  });
});

describe("attendance corrections and assignment checks", () => {
  it("rejects invalid corrections and duplicate open sessions without altering the record", () => {
    const db = buildSeed(now);
    const owner = db.users.find((user) => user.role === "owner")!;
    const worker = db.users.find((user) => user.id === "u-biju")!;
    const original = db.attendance.find((row) => row.userId === worker.id && row.checkOutAt)!;
    const prior = JSON.stringify(db);
    expect(editAttendance(db, worker, original.id, istIso("2026-11-01", "08:00"), undefined, "Wrong time").ok).toBe(false);
    expect(editAttendance(db, owner, original.id, "bad", undefined, "Wrong time").ok).toBe(false);
    expect(editAttendance(db, owner, original.id, "2026-02-30T08:00:00Z", undefined, "Wrong time").ok).toBe(false);
    expect(editAttendance(db, owner, original.id, original.checkInAt, "bad", "Wrong time").ok).toBe(false);
    expect(editAttendance(db, owner, original.id, original.checkInAt, original.checkInAt, "Wrong time").ok).toBe(false);
    expect(editAttendance(db, owner, original.id, original.checkInAt, original.checkOutAt, " ").ok).toBe(false);
    expect(JSON.stringify(db)).toBe(prior);
    db.attendance.push(record("open-worker", worker.id, istIso("2026-11-18", "09:00")));
    expect(editAttendance(db, owner, original.id, original.checkInAt, undefined, "Reopen").ok).toBe(false);
  });

  it("recomputes day membership after a correction and retains its audit history", () => {
    const db = buildSeed(now);
    const manager = db.users.find((user) => user.role === "manager")!;
    const open = db.attendance.find((row) => row.userId === "u-suresh" && !row.checkOutAt)!;
    const input = "2026-10-31T22:00:00+05:30";
    expect(editAttendance(db, manager, open.id, input, istIso("2026-11-01", "01:00"), "Corrected from timesheet").ok).toBe(true);
    expect(open.checkInAt).toBe(istIso("2026-10-31", "22:00"));
    expect(open.editedBy).toBe(manager.id);
    expect(open.editReason).toBe("Corrected from timesheet");
    expect(attendanceForDay([open], "2026-11-01", now)).toHaveLength(1);
    expect(attendanceForDay([open], "2026-11-18", now)).toHaveLength(0);
    expect(db.audit[0]).toMatchObject({ action: "edit", entity: "attendance", entityId: open.id });
  });

  it("accepts eligible assigned check-ins, rejects invalid selections, and removes active status on checkout", () => {
    const db = buildSeed(now);
    const worker = db.users.find((user) => user.id === "u-anil")!;
    const snapshot = JSON.stringify(db);
    expect(checkIn(db, worker, "missing", now).ok).toBe(false);
    expect(checkIn(db, worker, "bk-cancelled", now).ok).toBe(false);
    expect(checkIn(db, worker, "bk-tentative", now).ok).toBe(false);
    expect(checkIn(db, worker, "bk-rental", now).ok).toBe(false);
    expect(JSON.stringify(db)).toBe(snapshot);
    expect(checkIn(db, worker, "bk-today", now).ok).toBe(true);
    expect(checkIn(db, worker, "bk-today", now).ok).toBe(false);
    expect(checkOut(db, worker, new Date(+now + 60_000)).ok).toBe(true);
    expect(db.attendance.some((row) => row.userId === worker.id && !row.checkOutAt)).toBe(false);
  });

  it("excludes bookings ending at midnight from the next day's assignments", () => {
    const db = buildSeed(now);
    const booking = db.bookings.find((row) => row.id === "bk-today")!;
    booking.startAt = istIso("2026-11-17", "18:00");
    booking.endAt = istIso("2026-11-18", "00:00");
    expect(bookingsForDay(db, "u-anil", "2026-11-17").some((row) => row.id === booking.id)).toBe(true);
    expect(bookingsForDay(db, "u-anil", "2026-11-18").some((row) => row.id === booking.id)).toBe(false);
  });
});
