import { addDays, istIso } from "./time";
import type { Attendance } from "./types";

/** Attendance occupies [check-in, check-out), so a midnight checkout belongs to the preceding day. */
export function attendanceForDay(records: Attendance[], day: string, now: Date): Attendance[] {
  const start = Date.parse(istIso(day, "00:00"));
  const end = Date.parse(istIso(addDays(day, 1), "00:00"));
  return records.filter((record) => {
    const checkIn = Date.parse(record.checkInAt);
    const checkOut = record.checkOutAt ? Date.parse(record.checkOutAt) : +now;
    if (!Number.isFinite(checkIn) || !Number.isFinite(checkOut) || checkOut < checkIn) return false;
    const continues = record.checkOutAt ? checkOut > start : checkOut >= start;
    return checkIn < end && continues;
  }).sort((first, second) => first.checkInAt.localeCompare(second.checkInAt));
}

export function attendanceCounts(records: Attendance[], days: string[], now: Date) {
  return new Map(days.map((day) => [day, new Set(attendanceForDay(records, day, now).map((record) => record.userId)).size]));
}
