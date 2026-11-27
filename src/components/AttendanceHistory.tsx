"use client";
import { accountDisplayName } from "@/lib/branding";
import { canOperate } from "@/lib/permissions";
import clsx from "clsx";
import { CalendarDays, ChevronLeft, ChevronRight, Users } from "lucide-react";

import { useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Empty,
  Select,
  LinkButton,
} from "@/components/ui";
import { useMe, usePages } from "@/lib/api/hooks";
import type { Person, Schema } from "@/lib/api/types";
import {
  addDays,
  addMonths,
  fmtDate,
  fmtDateTime,
  istIso,
  istYmd,
  monthLabel,
} from "@/lib/time";
import { More, State } from "./live/common";
type Attendance = Schema<"AttendanceRow">;
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function AttendanceHistory({
  onEdit,
}: {
  onEdit?: (record: Attendance) => void;
}) {
  const me = useMe();
  const [person, setPerson] = useState("");
  const [date, setDate] = useState(istYmd());
  const today = istYmd();
  const month = date.slice(0, 7);
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  const leading = new Date(`${first}T00:00:00Z`).getUTCDay();
  const gridStart = addDays(first, -leading);
  const length =
    Math.ceil(
      (leading + (Date.parse(next) - Date.parse(first)) / 86400000) / 7,
    ) * 7;
  const days = Array.from({ length }, (_, i) => addDays(gridStart, i));
  // No lower boundary: a shift beginning earlier can continue into a displayed day.
  const q = usePages<Attendance>("/attendance", {
    to: addDays(days[days.length - 1], 1),
    userId: person,
    limit: 100,
  });
  const open = usePages<Attendance>("/attendance", {
    openOnly: "true",
    userId: person,
    limit: 100,
  });
  const people = usePages<Person>("/staff", {}, canOperate(me, "staff.view"));
  const records = q.data?.pages.flatMap((p) => p.data) || [];
  const active =
    open.data?.pages.flatMap((p) => p.data).filter((r) => !r.checkOutAt) || [];
  const onDay = (record: Attendance, day: string) =>
    record.checkInAt < istIso(addDays(day, 1), "00:00") &&
    (!record.checkOutAt
      ? day <= today
      : record.checkOutAt > istIso(day, "00:00"));
  const count = (day: string) =>
    new Set(records.filter((r) => onDay(r, day)).map((r) => r.userId)).size;
  const daily = records.filter((r) => onDay(r, date));
  const move = (offset: number) => {
    const target = addMonths(month, offset);
    setDate(target === today.slice(0, 7) ? today : `${target}-01`);
  };
  return (
    <div className="space-y-5">
      <section aria-labelledby="active-attendance">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="active-attendance"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <Users size={20} className="text-brand" />
            Active now
            <Badge tone="ok">
              {new Set(active.map((r) => r.userId)).size}
              {open.hasNextPage ? "+" : ""}
            </Badge>
          </h2>
          {canOperate(me, "staff.view") && (
            <Select
              aria-label="Filter by person"
              className="w-auto max-w-full"
              value={person}
              onChange={(e) => setPerson(e.target.value)}
            >
              <option value="">Everyone</option>
              {people.data?.pages
                .flatMap((p) => p.data)
                .filter((p) => p.role !== "owner" && p.status !== "pending")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {accountDisplayName(p.name)}
                  </option>
                ))}
            </Select>
          )}
        </div>
        <State query={open}>
          {active.length ? (
            <ul
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
              aria-label="Staff currently checked in"
            >
              {active.map((r) => (
                <li key={r.id}>
                  <AttendanceCard record={r} today={today} onEdit={onEdit} />
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <Empty icon={Users}>
                {person
                  ? "This person is not checked in."
                  : "Everyone has checked out."}
              </Empty>
            </Card>
          )}
          <More query={open} />
        </State>
        {canOperate(me, "staff.view") && (
          <State query={people}>
            <More query={people} />
          </State>
        )}
      </section>
      <section aria-labelledby="attendance-calendar" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="attendance-calendar"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <CalendarDays size={20} className="text-brand" />
            Attendance history
          </h2>
          <Button variant="secondary" onClick={() => setDate(today)}>
            Today
          </Button>
        </div>
        <State query={q}>
          <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            <div className="flex items-center justify-between gap-1 border-b border-line p-2">
              <Button
                variant="ghost"
                aria-label="Previous month"
                className="size-11 px-0"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={22} />
              </Button>
              <h3 aria-live="polite" className="text-sm font-semibold">
                {monthLabel(month)}
              </h3>
              <Button
                variant="ghost"
                aria-label="Next month"
                className="size-11 px-0"
                onClick={() => move(1)}
              >
                <ChevronRight size={22} />
              </Button>
            </div>
            <div
              className="grid grid-cols-7 border-b border-line bg-paper px-1 py-2"
              aria-hidden="true"
            >
              {weekdays.map((d) => (
                <span
                  key={d}
                  className="text-center text-[11px] font-semibold text-muted"
                >
                  {d}
                </span>
              ))}
            </div>
            <div
              className="grid grid-cols-7 gap-0.5 p-1 sm:gap-1 sm:p-2"
              role="group"
              aria-label={`Attendance dates for ${monthLabel(month)}`}
            >
              {days.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setDate(day)}
                  aria-pressed={day === date}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={`${fmtDate(day)}, ${count(day)} staff with attendance`}
                  className={clsx(
                    "tnum flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-2 text-xs sm:min-h-20",
                    day === date
                      ? "bg-ink text-white"
                      : day === today
                        ? "bg-brand-soft text-brand ring-1 ring-inset ring-brand/30"
                        : day.slice(0, 7) === month
                          ? "text-ink hover:bg-paper"
                          : "text-faint hover:bg-paper",
                  )}
                >
                  <span className="text-sm font-semibold">
                    {Number(day.slice(-2))}
                  </span>
                  <span className="text-[12px] leading-tight sm:text-xs">
                    {count(day) ? (
                      <>
                        {count(day)}
                        <span className="hidden min-[400px]:inline">
                          {" "}
                          staff
                        </span>
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                </button>
              ))}
            </div>
            <p className="border-t border-line px-3 py-2 text-xs text-muted">
              Daily counts show distinct staff. Select a date for check-in and
              checkout details.
              {q.hasNextPage &&
                " Counts reflect loaded records. Load more for the full history."}
            </p>
            <More query={q} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 aria-live="polite" className="text-sm font-semibold">
              {fmtDate(date)}
            </h3>
            <span className="text-xs text-muted">
              {new Set(daily.map((r) => r.userId)).size} staff
            </span>
          </div>
          {daily.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {daily.map((r) => (
                <li key={r.id}>
                  <AttendanceCard
                    record={r}
                    today={today}
                    day={date}
                    onEdit={onEdit}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <Empty icon={CalendarDays}>
                No recorded attendance for this date.
                {q.hasNextPage && " Load more to check earlier records."}
              </Empty>
            </Card>
          )}
        </State>
      </section>
    </div>
  );
}
function AttendanceCard({
  record: r,
  today,
  day,
  onEdit,
}: {
  record: Attendance;
  today: string;
  day?: string;
  onEdit?: (record: Attendance) => void;
}) {
  const open = !r.checkOutAt;
  return (
    <Card>
      <div className="space-y-3 p-3 sm:p-4">
        <div className="flex items-start gap-2.5">
          <Avatar name={accountDisplayName(r.name)} />
          <h4 className="min-w-0 flex-1 break-words text-sm font-semibold">
            {accountDisplayName(r.name)}
          </h4>
          {onEdit && (
            <Button
              variant="ghost"
              className="shrink-0 px-2 text-brand"
              onClick={() => onEdit(r)}
            >
              Correct
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {open && (
            <Badge tone={istYmd(r.checkInAt) < today ? "danger" : "ok"}>
              {istYmd(r.checkInAt) < today ? "Open past midnight" : "In now"}
            </Badge>
          )}
          {day && istYmd(r.checkInAt) < day && (
            <Badge tone="info">Continued from an earlier date</Badge>
          )}
          {day &&
            (r.checkOutAt
              ? istYmd(new Date(Date.parse(r.checkOutAt) - 1)) > day
              : day < today) && (
              <Badge tone="info">Continues into the next date</Badge>
            )}
          {r.editedBy && <Badge>Edited</Badge>}
        </div>
        <dl className="space-y-1 text-xs">
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-muted">Check-in</dt>
            <dd className="tnum font-semibold">{fmtDateTime(r.checkInAt)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-muted">Check-out</dt>
            <dd className="tnum font-semibold">
              {r.checkOutAt ? fmtDateTime(r.checkOutAt) : "Awaiting checkout"}
            </dd>
          </div>
        </dl>
        {r.bookingId && (
          <LinkButton
            variant="soft"
            size="compact"
            href={`/bookings/${r.bookingId}`}
          >
            <CalendarDays size={17} aria-hidden="true" />
            View booking
          </LinkButton>
        )}
        {r.editReason && (
          <p className="break-words text-xs text-muted">
            Correction · {r.editReason}
          </p>
        )}
      </div>
    </Card>
  );
}
