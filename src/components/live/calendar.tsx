"use client";
import { accountDisplayName } from "@/lib/branding";
import { companyBookings } from "@/lib/permissions";
import { can } from "@/lib/permissions";
import clsx from "clsx";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  Truck,
  Clock,
  ClipboardCheck,
  Package,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Button,
  Card,
  Field,
  Input,
  LinkButton,
  NotAllowed,
  PageTitle,
  Select,
  StatusBadge,
  TypeBadge,
  Empty,
  ErrorBox,
  Badge,
  Tabs,
} from "@/components/ui";
import { useApi, useMe, usePages } from "@/lib/api/hooks";
import type { CalendarData, RentalRow, Schema } from "@/lib/api/types";
import {
  addDays,
  addMonths,
  fmtDate,
  fmtRange,
  fmtDateTime,
  istYmd,
  istIso,
  monthLabel,
  validDate,
} from "@/lib/time";
import { BookingCards, More, Search, State } from "./common";
export function CalendarPage({ embedded = false }: { embedded?: boolean }) {
  const me = useMe();
  const worker = me?.role === "worker" && !companyBookings(me);
  const allowed = can(me, "bookings.view", !worker);
  const [day, setDay] = useState(istYmd());
  const today = istYmd();
  const month = day.slice(0, 7);
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  const leading = new Date(`${first}T00:00:00Z`).getUTCDay();
  const gridStart = addDays(first, -leading);
  const length =
    Math.ceil(
      (leading + (Date.parse(next) - Date.parse(first)) / 86400000) / 7,
    ) * 7;
  const days = Array.from({ length }, (_, i) => addDays(gridStart, i));
  // Both feeds accept inclusive IST dates, including the adjacent-month cells.
  const filters = { from: gridStart, to: days[days.length - 1] };
  const office = useApi<CalendarData>("/calendar", filters, allowed && !worker);
  // Worker booking access is served by the sanitized, assignment-scoped feed.
  const assignments = usePages<Schema<"WorkerAssignmentView">>(
    "/me/assignments",
    filters,
    allowed && worker,
  );
  const q = {
    ...(worker ? assignments : office),
    data: worker
      ? assignments.data && {
          bookings: assignments.data.pages.flatMap((p) =>
            p.data.map((a) => a.booking),
          ),
          approvedLeave: [],
        }
      : office.data,
  };
  const bookings = Array.from(
    new Map(
      (q.data?.bookings || [])
        .filter((b) => b.status !== "cancelled")
        .map((b) => [b.id, b]),
    ).values(),
  ).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const onDay = (date: string) =>
    bookings.filter(
      (b) =>
        Date.parse(b.startAt) < Date.parse(istIso(addDays(date, 1), "00:00")) &&
        Date.parse(b.endAt) > Date.parse(istIso(date, "00:00")),
    );
  const daily = onDay(day);
  const leaves = (q.data?.approvedLeave || []).filter(
    (l) => l.fromDate <= day && l.toDate >= day,
  );
  const move = (offset: number) => {
    const target = addMonths(month, offset);
    setDay(target === today.slice(0, 7) ? today : `${target}-01`);
  };
  const hasMore = worker && assignments.hasNextPage;
  if (!allowed) return <NotAllowed />;
  return (
    <>
      {!embedded && (
        <PageTitle
          title={worker ? "My calendar" : "Calendar"}
          sub={worker ? "Only the jobs you are assigned to." : undefined}
          action={
            <LinkButton
              permission="bookings.create"
              href={`/bookings/new?date=${day}`}
            >
              + New booking
            </LinkButton>
          }
        />
      )}
      <section aria-label="Calendar agenda" className="space-y-3">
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
              <h2 aria-live="polite" className="text-sm font-semibold">
                {monthLabel(month)}
              </h2>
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
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                (label) => (
                  <span
                    key={label}
                    className="text-center text-[11px] font-semibold text-muted"
                  >
                    {label}
                  </span>
                ),
              )}
            </div>
            <div
              className="grid grid-cols-7 gap-0.5 p-1 sm:gap-1 sm:p-2"
              role="group"
              aria-label={`Booking dates for ${monthLabel(month)}`}
            >
              {days.map((date) => {
                const count = onDay(date).length;
                const hasLeave = q.data?.approvedLeave.some(
                  (l) => l.fromDate <= date && l.toDate >= date,
                );
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setDay(date)}
                    aria-pressed={date === day}
                    aria-current={date === today ? "date" : undefined}
                    aria-label={`${fmtDate(date)}, ${count} ${count === 1 ? "booking" : "bookings"}${hasLeave ? ", approved leave" : ""}`}
                    className={clsx(
                      "tnum flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-2 text-xs sm:min-h-20",
                      date === day
                        ? "bg-ink text-white"
                        : date === today
                          ? "bg-brand-soft text-brand ring-1 ring-inset ring-brand/30"
                          : date.slice(0, 7) === month
                            ? "text-ink hover:bg-paper"
                            : "text-faint hover:bg-paper",
                    )}
                  >
                    <span className="text-sm font-semibold">
                      {Number(date.slice(-2))}
                    </span>
                    <span className="text-[12px] leading-tight sm:text-xs">
                      {count}
                    </span>
                    <span className="h-2.5 text-[10px] font-semibold leading-none">
                      {hasLeave ? "Leave" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="border-t border-line px-3 py-2 text-xs text-muted">
              Daily counts include events and rentals. Select a date to see all
              its bookings below.
              {hasMore &&
                " Counts reflect loaded assignments. Load more to see all assigned bookings."}
            </p>
            <div className="flex items-center justify-between gap-1 border-t border-line p-2">
              <Button
                variant="secondary"
                className="px-2 text-xs"
                onClick={() => setDay(today)}
              >
                Today
              </Button>
              <Input
                aria-label="Jump to date"
                type="date"
                className="w-auto max-w-full text-xs"
                value={day}
                onChange={(e) => {
                  if (validDate(e.target.value)) setDay(e.target.value);
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div aria-live="polite">
              <h2 className="text-sm font-semibold">{fmtDate(day)}</h2>
              <p className="text-xs text-muted">
                {daily.length}
                {hasMore ? "+" : ""}{" "}
                {daily.length === 1 && !hasMore ? "booking" : "bookings"}
              </p>
            </div>
            <LinkButton
              permission="bookings.create"
              variant="secondary"
              href={`/bookings/new?date=${day}`}
              className="px-2 text-xs"
            >
              <Plus size={16} />
              Add booking
            </LinkButton>
          </div>
          {!daily.length && !leaves.length && (
            <Card>
              <Empty icon={CalendarDays}>
                {worker
                  ? "No assigned bookings on this day."
                  : "No bookings or approved leave."}
                {hasMore && " Load more to check all assignments."}
              </Empty>
            </Card>
          )}
          {!!daily.length && (
            <ul
              className="grid gap-3 sm:grid-cols-2"
              aria-label="Bookings on selected date"
            >
              {daily.map((b) => (
                <li key={b.id}>
                  <Link
                    href={`/${worker ? "assignment" : "bookings"}/${b.id}?calendarDate=${day}`}
                    className={`block h-full rounded-xl border border-line border-l-4 bg-white px-3 py-3 shadow-card hover:bg-brand-soft ${b.type === "rental" ? "border-l-rental" : "border-l-brand"}`}
                  >
                    <div className="mb-1.5 flex flex-wrap gap-1.5">
                      <TypeBadge type={b.type} />
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">
                      {b.title}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {fmtRange(b.startAt, b.endAt)} · {b.venueName}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {leaves.map((l) => (
            <div
              key={`${l.userId}-${l.fromDate}`}
              className="rounded-xl border border-line border-l-4 border-l-peach bg-white px-3 py-2.5"
            >
              <p className="text-xs font-semibold text-brand">Approved leave</p>
              <p className="text-sm font-semibold">
                {accountDisplayName(l.name)}
              </p>
            </div>
          ))}
          {worker && <More query={assignments} />}
        </State>
      </section>
    </>
  );
}
export const rentalCategories = [
  "furniture",
  "lighting",
  "audio",
  "decor",
  "linen",
  "power",
  "mixed_equipment",
  "other",
];
export function RentalsPage() {
  const me = useMe();
  if (!can(me, "bookings.view", me?.role !== "worker")) return <NotAllowed />;
  return !companyBookings(me) ? <AssignedRentals /> : <OfficeRentals />;
}

function AssignedRentals() {
  const [from, setFrom] = useState(addDays(istYmd(), -30));
  const [to, setTo] = useState(addDays(istYmd(), 60));
  const [search, setSearch] = useState("");
  const [view, setView] = useState("upcoming");
  const valid = validDate(from) && validDate(to) && from <= to;
  const q = usePages<Schema<"WorkerAssignmentView">>(
    "/me/assignments",
    { from, to },
    valid,
  );
  const bookings = (q.data?.pages.flatMap((p) => p.data) || [])
    .map((a) => a.booking)
    .filter((b) => {
      const upcoming =
        istYmd(b.endAt) >= istYmd() &&
        !["completed", "cancelled"].includes(b.status);
      return (
        b.type === "rental" &&
        (view === "all" || (view === "upcoming" ? upcoming : !upcoming)) &&
        `${b.title} ${b.venueName}`.toLowerCase().includes(search.toLowerCase())
      );
    });
  return (
    <>
      <PageTitle
        title="My rentals"
        sub="Only rental jobs you are assigned to."
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To">
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
      </div>
      <Tabs
        tabs={[
          { id: "upcoming", label: "Current and upcoming" },
          { id: "earlier", label: "Earlier" },
          { id: "all", label: "All" },
        ]}
        active={view}
        onChange={setView}
      />
      <Search value={search} onChange={setSearch} />
      {valid ? (
        <State query={q}>
          <BookingCards bookings={bookings} worker />
          <More query={q} />
        </State>
      ) : (
        <ErrorBox>
          Choose a valid date range with the end on or after the start.
        </ErrorBox>
      )}
    </>
  );
}

function OfficeRentals() {
  const me = useMe();
  const [view, setView] = useState("out_now");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const q = usePages<RentalRow>(
    "/rentals",
    { view, category, q: search },
    can(me, "bookings.view", me?.role !== "worker"),
  );
  if (!can(me, "bookings.view", me?.role !== "worker")) return <NotAllowed />;
  return (
    <>
      <PageTitle
        title="Rentals"
        action={
          <LinkButton
            permission="bookings.create"
            href="/bookings/new?type=rental"
          >
            + New rental
          </LinkButton>
        }
      />
      <Tabs
        tabs={[
          { id: "out_now", label: "Out now", icon: Truck },
          { id: "upcoming", label: "Upcoming", icon: Clock },
          { id: "returned", label: "Returned", icon: ClipboardCheck },
        ]}
        active={view}
        onChange={setView}
      />
      <Search value={search} onChange={setSearch} />
      <Field label="Category">
        <Select
          className="min-h-11 rounded-xl border border-line px-3"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {[...rentalCategories, "uncategorized"].map((c) => (
            <option key={c} value={c}>
              {c.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      </Field>
      <State query={q}>
        <div className="grid gap-3 xl:grid-cols-2">
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((row) => (
              <Card
                key={row.booking.id}
                title={row.booking.title}
                icon={Truck}
                hint={row.customerName || row.booking.venueName}
                action={
                  row.overdue ? (
                    <Badge tone="danger">Overdue</Badge>
                  ) : (
                    <StatusBadge status={row.booking.status} />
                  )
                }
              >
                <div className="space-y-3 p-4">
                  <div className="text-sm text-muted">
                    <p>
                      Category ·{" "}
                      {row.booking.rentalCategory?.replace(/_/g, " ") ||
                        "Uncategorized"}
                    </p>
                    {view === "upcoming" && (
                      <p>Pickup {fmtDateTime(row.booking.startAt)}</p>
                    )}
                    <p>Due {fmtDateTime(row.dueAt)}</p>
                    {row.returnedAt && (
                      <p>Returned {fmtDateTime(row.returnedAt)}</p>
                    )}
                  </div>
                  {row.lines.length ? (
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {row.lines.map((line) => (
                        <li
                          key={line.allocationId}
                          className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 text-sm"
                        >
                          <span className="flex min-w-0 items-center gap-2 font-semibold">
                            <Package size={16} className="text-muted" />
                            {line.name} × {line.qty}
                          </span>
                          <StatusBadge status={line.dispatchStatus} />
                          {(line.damagedQty || 0) + (line.missingQty || 0) >
                            0 && (
                            <Badge tone="danger">
                              {line.damagedQty || 0} damaged ·{" "}
                              {line.missingQty || 0} missing
                            </Badge>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">No stock allocated.</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <LinkButton
                      variant="secondary"
                      href={`/bookings/${row.booking.id}?tab=stock&from=rentals`}
                    >
                      Open rental
                      <ArrowRight size={17} />
                    </LinkButton>
                    {view !== "upcoming" && (
                      <LinkButton
                        href={`/bookings/${row.booking.id}?tab=checklist&from=rentals`}
                      >
                        {view === "returned" ? "View return" : "Collect return"}
                      </LinkButton>
                    )}
                  </div>
                </div>
              </Card>
            ))}
        </div>
        {!q.data?.pages[0].data.length && (
          <Card>
            <Empty icon={Truck}>
              {view === "out_now"
                ? "No rentals are out right now."
                : view === "upcoming"
                  ? "No upcoming rentals."
                  : "No returned rentals yet."}
            </Empty>
          </Card>
        )}
        <More query={q} />
      </State>
    </>
  );
}
