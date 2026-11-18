"use client";

import clsx from "clsx";
import { CalendarDays, ChevronLeft, ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Avatar, Badge, Button, Card, Empty, Select } from "@/components/ui";
import { attendanceCounts, attendanceForDay } from "@/lib/attendance";
import { roleLabel } from "@/lib/format";
import { useDb } from "@/lib/store";
import { addDays, addMonths, fmtDate, fmtDateTime, istYmd, monthKey, monthLabel } from "@/lib/time";
import type { Attendance } from "@/lib/types";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AttendanceHistory({ onEdit }: { onEdit: (record: Attendance) => void }) {
  const db = useDb();
  const [now, setNow] = useState(() => new Date());
  const [person, setPerson] = useState("");
  const [date, setDate] = useState(() => istYmd());
  useEffect(() => {
    const update = () => setNow(new Date());
    const interval = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, []);

  const viewTime = useMemo(() => new Date(), [now, db.attendance]);
  const today = istYmd(viewTime);
  const month = monthKey(date);
  const firstOfMonth = `${month}-01`;
  const nextMonth = `${addMonths(month, 1)}-01`;
  const daysInMonth = new Date(`${nextMonth}T00:00:00Z`).getTime() - new Date(`${firstOfMonth}T00:00:00Z`).getTime();
  const leading = new Date(`${firstOfMonth}T00:00:00Z`).getUTCDay();
  const weeks = Math.ceil((leading + daysInMonth / 86_400_000) / 7);
  const gridStart = addDays(firstOfMonth, -leading);
  const days = Array.from({ length: weeks * 7 }, (_, index) => addDays(gridStart, index));
  const people = db.users.filter((user) => user.status !== "pending" && user.role !== "owner");
  const records = db.attendance.filter((record) => !person || record.userId === person);
  const active = records.filter((record) => !record.checkOutAt && Date.parse(record.checkInAt) <= +viewTime)
    .sort((first, second) => first.checkInAt.localeCompare(second.checkInAt));
  const activeCount = new Set(active.map((record) => record.userId)).size;
  const counts = attendanceCounts(records, days, viewTime);
  const daily = attendanceForDay(records, date, viewTime);

  function moveMonth(offset: number) {
    const target = addMonths(month, offset);
    setDate(target === monthKey(today) ? today : `${target}-01`);
  }

  return (
    <div className="space-y-5">
      <section aria-labelledby="active-attendance">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="active-attendance" className="flex items-center gap-2 text-base font-bold">
            <Users size={20} className="text-brand" />Active now <Badge tone="ok">{activeCount}</Badge>
          </h2>
          <Select aria-label="Filter by person" className="w-auto max-w-full" value={person} onValueChange={setPerson}>
            <option value="">Everyone</option>
            {people.map((user) => <option key={user.id} value={user.id}>{user.name}{user.status === "inactive" ? " (inactive)" : ""}</option>)}
          </Select>
        </div>
        {active.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Staff currently checked in">
            {active.map((record) => (
              <li key={record.id}><AttendanceCard record={record} today={today} onEdit={onEdit} /></li>
            ))}
          </ul>
        ) : <Card><Empty icon={Users}>{person ? "This person is not checked in." : "Everyone has checked out."}</Empty></Card>}
      </section>

      <section aria-labelledby="attendance-calendar" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="attendance-calendar" className="flex items-center gap-2 text-base font-bold"><CalendarDays size={20} className="text-brand" />Attendance history</h2>
          <Button variant="secondary" className="px-3" onClick={() => setDate(today)}>Today</Button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <div className="flex items-center justify-between gap-1 border-b border-line p-2">
            <Button variant="ghost" aria-label="Previous month" className="size-11 px-0" onClick={() => moveMonth(-1)}><ChevronLeft size={22} /></Button>
            <h3 aria-live="polite" className="text-sm font-bold">{monthLabel(month)}</h3>
            <Button variant="ghost" aria-label="Next month" className="size-11 px-0" onClick={() => moveMonth(1)}><ChevronRight size={22} /></Button>
          </div>
          <div className="grid grid-cols-7 border-b border-line bg-paper px-1 py-2 sm:px-2" aria-hidden="true">
            {weekdays.map((day) => <span key={day} className="text-center text-[11px] font-semibold text-muted sm:text-xs">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5 p-1 sm:gap-1 sm:p-2" role="group" aria-label={`Attendance dates for ${monthLabel(month)}`}>
            {days.map((day) => {
              const count = counts.get(day) ?? 0;
              const selected = day === date;
              const currentMonth = monthKey(day) === month;
              return (
                <button key={day} type="button" onClick={() => setDate(day)}
                  aria-pressed={selected} aria-current={day === today ? "date" : undefined}
                  aria-label={`${fmtDate(day)}, ${count ? `${count} staff with attendance` : "no recorded attendance"}`}
                  className={clsx("tnum flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-xs transition-colors sm:min-h-20 sm:rounded-xl",
                    selected ? "bg-brand text-white" : day === today ? "bg-brand-soft text-brand ring-1 ring-inset ring-brand/30" :
                      currentMonth ? "text-ink hover:bg-paper" : "text-faint hover:bg-paper")}>
                  <span className={clsx("text-sm font-bold", !currentMonth && !selected && "text-faint")}>{Number(day.slice(-2))}</span>
                  <span className={clsx("text-[10px] leading-tight sm:text-xs", selected ? "text-white/90" : "text-muted")}>
                    {count ? <>{count}<span className="hidden min-[400px]:inline"> staff</span></> : <span aria-hidden="true">—</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="border-t border-line px-3 py-2 text-xs text-muted">Daily counts show distinct staff. Select a date for check-in and checkout details.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1">
          <h3 id="selected-attendance-date" aria-live="polite" className="text-sm font-bold">{fmtDate(date)}</h3>
          <span className="text-xs text-muted">{new Set(daily.map((record) => record.userId)).size} staff</span>
        </div>
        {daily.length ? (
          <ul aria-labelledby="selected-attendance-date" className="grid gap-3 sm:grid-cols-2">
            {daily.map((record) => <li key={record.id}>
              <AttendanceCard record={record} today={today} day={date} onEdit={onEdit} />
            </li>)}
          </ul>
        ) : <Card><Empty icon={CalendarDays}>No recorded attendance for this date.</Empty></Card>}
      </section>
    </div>
  );
}

function AttendanceCard({ record, today, day, onEdit }: {
  record: Attendance; today: string; day?: string; onEdit: (record: Attendance) => void;
}) {
  const db = useDb();
  const user = db.users.find((entry) => entry.id === record.userId);
  const booking = db.bookings.find((entry) => entry.id === record.bookingId);
  const open = !record.checkOutAt;
  const overdue = open && istYmd(record.checkInAt) < today;
  const continues = day && istYmd(record.checkInAt) < day;
  const continuesAfter = day && (record.checkOutAt ? istYmd(new Date(Date.parse(record.checkOutAt) - 1)) > day : day < today);
  return (
    <Card>
      <div className="space-y-3 p-3 sm:p-4">
        <div className="flex items-start gap-2.5">
          <Avatar name={user?.name ?? "Staff member"} />
          <div className="min-w-0 flex-1">
            <h4 className="break-words text-sm font-bold">{user?.name ?? "Staff member"}</h4>
            <p className="text-xs text-muted">{user ? roleLabel(user) : "Staff"}{user?.status === "inactive" ? " · Inactive" : ""}</p>
          </div>
          <Button variant="ghost" className="shrink-0 px-2 text-brand" onClick={() => onEdit(record)}>Edit</Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {open && <Badge tone={overdue ? "danger" : "ok"}>{overdue ? "Open past midnight" : "In now"}</Badge>}
          {continues && <Badge tone="info">Continued from an earlier date</Badge>}
          {continuesAfter && <Badge tone="info">Continues into the next date</Badge>}
          {record.editedBy && <Badge>Edited</Badge>}
        </div>
        <dl className="space-y-1 text-xs">
          <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted">Check-in</dt><dd className="tnum font-semibold">{fmtDateTime(record.checkInAt)}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted">Check-out</dt><dd className="tnum font-semibold">{record.checkOutAt ? fmtDateTime(record.checkOutAt) : "Awaiting checkout"}</dd></div>
        </dl>
        {booking ? <Link href={`/bookings/${booking.id}`} className="inline-flex min-h-11 items-center break-words text-sm font-semibold text-brand underline">{booking.title}</Link>
          : <p className="text-xs text-muted">No booking linked</p>}
        {record.editReason && <p className="break-words text-xs text-muted">Correction · {record.editReason}</p>}
      </div>
    </Card>
  );
}
