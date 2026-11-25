"use client";
import { can } from "@/lib/permissions";
import { usePermission } from "@/components/AccessContext";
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
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
  fmtDate,
  fmtDateShort,
  fmtRange,
  fmtDateTime,
  isoToInput,
  istYmd,
  istIso,
  validDate,
} from "@/lib/time";
import { BookingCards, More, Search, State } from "./common";
export function CalendarPage({ embedded = false }: { embedded?: boolean }) {
  const me = useMe();
  const router = useRouter();
  const canCreate = usePermission("bookings.create");
  const worker = me?.role === "worker";
  const allowed = can(me, "bookings.view", !worker);
  const [day, setDay] = useState(istYmd());
  const [mobile, setMobile] = useState(true);
  const [range, setRange] = useState({
    from: addDays(istYmd(), -7),
    to: addDays(istYmd(), 35),
  });
  useEffect(() => {
    const m = matchMedia("(max-width:639px)");
    const change = () => setMobile(m.matches);
    change();
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  const filters = mobile
    ? {
        from: addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay()),
        to: addDays(day, 6 - new Date(`${day}T00:00:00Z`).getUTCDay()),
      }
    : range;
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
      {mobile ? (
        <>
          <MobileAgenda day={day} setDay={setDay} query={q} worker={worker} />
        </>
      ) : (
        <>
          <Card>
            <div className="p-3">
              <FullCalendar
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                initialView="dayGridMonth"
                initialDate={day}
                headerToolbar={{
                  left: "prev,next today",
                  center: "title",
                  right: "dayGridMonth,timeGridWeek,timeGridDay",
                }}
                height="auto"
                dayMaxEvents={3}
                slotMinTime="05:00:00"
                datesSet={(info) =>
                  setRange((previous) => {
                    const next = {
                      from: info.startStr.slice(0, 10),
                      to: addDays(info.endStr.slice(0, 10), -1),
                    };
                    return previous.from === next.from &&
                      previous.to === next.to
                      ? previous
                      : next;
                  })
                }
                events={[
                  ...(q.data?.bookings || []).map((b) => ({
                    id: b.id,
                    title: `${b.type === "rental" ? "RENTAL" : "EVENT"} · ${b.title}`,
                    start: isoToInput(b.startAt),
                    end: isoToInput(b.endAt),
                    classNames: [`st-${b.status}`, `kind-${b.type}`],
                    extendedProps: { kind: "booking" },
                    backgroundColor:
                      b.type === "event"
                        ? "var(--color-brand)"
                        : "var(--color-rental)",
                  })),
                  ...(q.data?.approvedLeave || []).map((l) => ({
                    id: `${l.userId}-${l.fromDate}-${l.toDate}`,
                    title: `Leave: ${l.name}`,
                    start: l.fromDate,
                    end: addDays(l.toDate, 1),
                    allDay: true,
                    classNames: ["st-leave"],
                    extendedProps: { kind: "leave" },
                  })),
                ]}
                eventClick={(info) => {
                  if (info.event.extendedProps.kind === "booking")
                    router.push(
                      `/${worker ? "assignment" : "bookings"}/${info.event.id}`,
                    );
                }}
                dateClick={(info) =>
                  canCreate &&
                  router.push(`/bookings/new?date=${info.dateStr.slice(0, 10)}`)
                }
              />
            </div>
          </Card>
          <State query={q}>{null}</State>
        </>
      )}
      {!mobile &&
        q.data?.approvedLeave.map((l) => (
          <Card key={`${l.userId}-${l.fromDate}-${l.toDate}`}>
            <div className="p-3 text-sm">
              Approved leave: {l.name} · {fmtDate(l.fromDate)} →{" "}
              {fmtDate(l.toDate)}
            </div>
          </Card>
        ))}
      {worker && <More query={assignments} />}
    </>
  );
}
function MobileAgenda({
  day,
  setDay,
  query: q,
  worker,
}: {
  day: string;
  setDay: (day: string) => void;
  query: Pick<
    ReturnType<typeof useApi<CalendarData>>,
    "data" | "isPending" | "isError" | "error" | "accessDenied"
  > & { refetch: () => unknown };
  worker: boolean;
}) {
  const start = addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const bookings =
    q.data?.bookings.filter((b) => b.status !== "cancelled") || [];
  const onDay = (d: string) =>
    bookings.filter(
      (b) =>
        b.startAt < istIso(addDays(d, 1), "00:00") &&
        b.endAt > istIso(d, "00:00"),
    );
  const leaves = (q.data?.approvedLeave || []).filter(
    (l) => l.fromDate <= day && l.toDate >= day,
  );
  return (
    <section aria-label="Calendar agenda" className="space-y-3">
      <div className="rounded-2xl border border-line bg-white p-3 shadow-card">
        <div className="flex items-center justify-between gap-1">
          <Button
            variant="ghost"
            aria-label="Previous week"
            className="size-11 px-0"
            onClick={() => setDay(addDays(day, -7))}
          >
            <ChevronLeft size={22} />
          </Button>
          <h2 className="text-center text-sm font-bold">
            {fmtDateShort(start)} – {fmtDateShort(addDays(start, 6))}
          </h2>
          <Button
            variant="ghost"
            aria-label="Next week"
            className="size-11 px-0"
            onClick={() => setDay(addDays(day, 7))}
          >
            <ChevronRight size={22} />
          </Button>
        </div>
        <div
          className="grid grid-cols-7 gap-0.5 border-b border-line pb-3 pt-1"
          role="group"
          aria-label="Days in this week"
        >
          {weekdays.map((label, i) => {
            const date = addDays(start, i);
            return (
              <button
                key={date}
                type="button"
                aria-pressed={day === date}
                aria-current={date === istYmd() ? "date" : undefined}
                aria-label={`${fmtDate(date)}, ${onDay(date).length} bookings`}
                className={clsx(
                  "flex min-w-0 flex-col items-center gap-1 rounded-xl py-2 text-xs",
                  day === date
                    ? "bg-brand text-white"
                    : date === istYmd()
                      ? "bg-brand-soft text-brand"
                      : "text-muted hover:bg-paper",
                )}
                onClick={() => setDay(date)}
              >
                <span className="text-[11px] font-semibold">{label}</span>
                <span className="tnum text-base font-extrabold leading-none">
                  {Number(date.slice(-2))}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {onDay(date).length > 0 && (
                    <i
                      className={`size-1.5 rounded-full ${day === date ? "bg-white" : "bg-brand"}`}
                    />
                  )}
                  {q.data?.approvedLeave.some(
                    (l) => l.fromDate <= date && l.toDate >= date,
                  ) && <i className="size-1.5 rounded-full bg-gold" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <Button
            variant="ghost"
            className="px-2 text-xs text-brand"
            onClick={() => setDay(istYmd())}
          >
            Today
          </Button>
          <Input
            aria-label="Jump to date"
            type="date"
            className="w-auto max-w-full text-xs"
            value={day}
            onChange={(e) => {
              if (e.target.value) setDay(e.target.value);
            }}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 px-1">
        <h2 className="text-sm font-bold">{fmtDate(day)}</h2>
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
      <State query={q}>
        {!onDay(day).length && !leaves.length && (
          <Card>
            <Empty icon={CalendarDays}>
              {worker
                ? "No assigned bookings on this day."
                : "No bookings or approved leave."}
            </Empty>
          </Card>
        )}
        {onDay(day).map((b) => (
          <Link
            key={b.id}
            href={`/${worker ? "assignment" : "bookings"}/${b.id}?calendarDate=${day}`}
            className={`block rounded-xl border border-line border-l-4 bg-white px-3 py-3 shadow-card hover:bg-brand-soft ${b.type === "rental" ? "border-l-rental" : "border-l-brand"}`}
          >
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              <TypeBadge type={b.type} />
              <StatusBadge status={b.status} />
            </div>
            <p className="text-base font-extrabold leading-snug [overflow-wrap:anywhere]">
              {b.title}
            </p>
            <p className="mt-1 text-xs text-muted">
              {fmtRange(b.startAt, b.endAt)} · {b.venueName}
            </p>
          </Link>
        ))}
        {leaves.map((l) => (
          <div
            key={`${l.userId}-${l.fromDate}`}
            className="rounded-xl border border-line border-l-4 border-l-gold bg-white px-3 py-2.5"
          >
            <p className="text-xs font-semibold text-gold">Approved leave</p>
            <p className="text-sm font-bold">{l.name}</p>
          </div>
        ))}
      </State>
    </section>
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
  return me?.role === "worker" ? <AssignedRentals /> : <OfficeRentals />;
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
