"use client";

import clsx from "clsx";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Button, Empty, LinkButton, StatusBadge, TypeBadge } from "@/components/ui";
import { useDb } from "@/lib/store";
import { addDays, fmtDate, fmtDateShort, fmtRange, istIso, istYmd } from "@/lib/time";
import type { Booking } from "@/lib/types";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const accents = { event: "border-l-brand", rental: "border-l-rental", completed: "border-l-line" };

export function MobileCalendar({ canCreate, initialDate }: { canCreate: boolean; initialDate?: string }) {
  const db = useDb();
  const today = istYmd();
  const date = initialDate ?? today;
  const setDate = (day: string) => {
    const url = new URL(window.location.href);
    if (day === today) url.searchParams.delete("date");
    else url.searchParams.set("date", day);
    window.history.replaceState(null, "", url);
  };
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const weekStart = addDays(date, -weekday);

  const bookings = db.bookings.filter((booking) => booking.status !== "cancelled");
  const approvedLeave = db.leave.filter((leave) => leave.status === "approved");
  const week = weekdays.map((label, index) => {
    const day = addDays(weekStart, index);
    const start = istIso(day, "00:00");
    const end = istIso(addDays(day, 1), "00:00");
    return {
      day, label,
      bookings: bookings.filter((booking) => booking.startAt < end && booking.endAt > start)
        .sort((first, second) => first.startAt.localeCompare(second.startAt)),
      leave: approvedLeave.filter((leave) => leave.fromDate <= day && day <= leave.toDate),
    };
  });
  const selected = week[weekday];

  return (
    <section aria-label="Calendar agenda" className="space-y-3">
      <div className="rounded-2xl border border-line bg-white p-3 shadow-card">
        <div className="flex items-center justify-between gap-1">
          <Button variant="ghost" aria-label="Previous week" className="size-11 shrink-0 px-0" onClick={() => setDate(addDays(date, -7))}><ChevronLeft size={22} /></Button>
          <h2 className="text-center text-sm font-bold">{fmtDateShort(weekStart)} – {fmtDateShort(week[6].day)}</h2>
          <Button variant="ghost" aria-label="Next week" className="size-11 shrink-0 px-0" onClick={() => setDate(addDays(date, 7))}><ChevronRight size={22} /></Button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 border-b border-line pb-3 pt-1" role="group" aria-label="Days in this week">
          {week.map(({ day, label, bookings, leave }) => (
            <button key={day} type="button" aria-pressed={day === date} aria-current={day === today ? "date" : undefined}
              aria-label={`${fmtDate(day)}, ${bookings.length} ${bookings.length === 1 ? "booking" : "bookings"}${leave.length ? `, ${leave.length} on leave` : ""}`}
              className={clsx("flex min-w-0 flex-col items-center gap-1 rounded-xl py-2 text-xs", day === date ? "bg-brand text-white" : day === today ? "bg-brand-soft text-brand" : "text-muted hover:bg-paper")}
              onClick={() => setDate(day)}>
              <span className="text-[11px] font-semibold">{label}</span>
              <span className="tnum text-base font-extrabold leading-none">{Number(day.slice(-2))}</span>
              <span aria-hidden className="flex h-1.5 gap-0.5">
                {bookings.length > 0 && <i className={clsx("size-1.5 rounded-full", day === date ? "bg-white" : "bg-brand")} />}
                {leave.length > 0 && <i className={clsx("size-1.5 rounded-full", day === date ? "bg-spark" : "bg-gold")} />}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <Button variant="ghost" onClick={() => setDate(today)} className="px-2 text-xs text-brand">Today</Button>
          <input type="date" aria-label="Jump to date" value={date}
            onInput={(event) => { if (event.currentTarget.value) setDate(event.currentTarget.value); }}
            className="min-h-11 min-w-0 max-w-full rounded-lg border border-line bg-paper px-2 text-xs text-ink" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 px-1">
        <h2 className="min-w-0 text-sm font-bold">{fmtDate(date)}</h2>
        {canCreate && <LinkButton variant="secondary" href={`/bookings/new?date=${date}`} className="px-2 text-xs"><Plus size={16} />Add booking</LinkButton>}
      </div>
      {!selected.bookings.length && !selected.leave.length && (
        <div className="rounded-2xl border border-line bg-white"><Empty icon={CalendarDays}>No bookings or approved leave.</Empty></div>
      )}
      {selected.bookings.map((booking) => <AgendaBooking key={booking.id} booking={booking} calendarDate={date} />)}
      {selected.leave.map((leave) => (
        <div key={leave.id} className="rounded-xl border border-line border-l-4 border-l-gold bg-white px-3 py-2.5">
          <p className="text-xs font-semibold text-gold">Approved leave</p>
          <p className="break-words text-sm font-bold">{db.users.find((user) => user.id === leave.userId)?.name ?? "Staff member"}</p>
        </div>
      ))}
    </section>
  );
}

function AgendaBooking({ booking, calendarDate }: { booking: Booking; calendarDate: string }) {
  return (
    <Link href={`/bookings/${booking.id}?calendarDate=${calendarDate}`}
      className={clsx("block rounded-xl border border-line border-l-4 bg-white px-3 py-3 shadow-card hover:bg-brand-soft",
        accents[booking.status === "completed" ? "completed" : booking.type])}>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <TypeBadge type={booking.type} />
        <StatusBadge status={booking.status} />
      </div>
      <p className="text-base font-extrabold leading-snug [overflow-wrap:anywhere]">{booking.title}</p>
      <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">{fmtRange(booking.startAt, booking.endAt)} · {booking.venueName}</p>
    </Link>
  );
}
