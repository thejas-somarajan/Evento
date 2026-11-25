"use client";
import { can } from "@/lib/permissions";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  Boxes,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Clock,
  PackageX,
  PackagePlus,
  Plus,
  TriangleAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { CalendarPage } from "./calendar";
import { AssignmentCard } from "@/components/AssignmentCard";
import { AttendanceHistory } from "@/components/AttendanceHistory";
import { LedgerForm } from "./finance";
import {
  Avatar,
  Badge,
  Card,
  Button,
  Empty,
  Field,
  Input,
  LinkButton,
  NotAllowed,
  PageTitle,
  Select,
  Stat,
  Tabs,
  Modal,
  StatusBadge,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import type { Alert, Booking, Dashboard, Schema, Today } from "@/lib/api/types";
import {
  addDays,
  fmtDate,
  fmtDateTime,
  istYmd,
  isoToInput,
  inputToIso,
} from "@/lib/time";
import {
  Action,
  BookingCards,
  Failure,
  Form,
  FormFields,
  More,
  State,
  text,
  num,
} from "./common";
import { roleLabel } from "@/lib/format";
import { PasswordForm } from "./auth";
export function Alerts({ title = "Alerts" }: { title?: string }) {
  const q = usePages<Alert>("/alerts");
  return (
    <Card title={title} icon={TriangleAlert} hint="Tap one to deal with it.">
      <State query={q}>
        {q.data?.pages.flatMap((p) => p.data).length === 0 ? (
          <Empty>All clear. Nothing needs attention.</Empty>
        ) : (
          q.data?.pages
            .flatMap((p) => p.data)
            .map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4"
              >
                <Link
                  href={
                    a.target.type === "stock_item"
                      ? `/stock/${a.target.id}`
                      : a.target.type === "booking"
                        ? `/bookings/${a.target.id}`
                        : a.target.type === "signup_review"
                          ? "/staff"
                          : a.target.type === "attendance" ||
                              a.target.type === "leave_review"
                            ? a.target.type === "leave_review"
                              ? "/attendance?tab=leave"
                              : "/attendance"
                            : a.target.type === "assignment"
                              ? `/assignment/${a.target.id}`
                              : a.target.type === "temp_expenses"
                                ? "/accounts/temp-expenses"
                                : "/dashboard"
                  }
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-sm font-semibold"
                >
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${a.level === "warn" ? "bg-danger-soft text-danger" : "bg-info-soft text-info"}`}
                  >
                    <Bell size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">{a.message}</span>
                    <span className="mt-0.5 flex items-center gap-0.5 text-xs font-semibold text-brand">
                      View details
                      <ChevronRight size={16} />
                    </span>
                  </span>
                </Link>
                {a.dismissible && (
                  <Action path={`/alerts/${encodeURIComponent(a.id)}/dismiss`}>
                    Dismiss
                  </Action>
                )}
              </div>
            ))
        )}
        <More query={q} />
      </State>
    </Card>
  );
}
export function DashboardPage() {
  const me = useMe();
  const q = useApi<Dashboard>("/dashboard", {}, me?.role !== "worker");
  const today = useApi<Today>("/me/today", {}, me?.role === "manager");
  if (me?.role === "worker") return <NotAllowed />;
  return (
    <>
      <section className="relative overflow-hidden rounded-2xl bg-night p-5 text-white shadow-card sm:p-6">
        <div
          aria-hidden
          className="absolute -right-16 -top-20 size-64 rounded-full bg-brand/70 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-white/70">{fmtDate(istYmd())}</p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Hello, {me?.name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-sm text-white/80">
              {q.data
                ? `${q.data.bookings.length} bookings today. ${q.data.openAlertCount ? `${q.data.openAlertCount} things need your attention.` : "Nothing needs your attention right now."}`
                : "Your day at a glance."}
            </p>
          </div>
          <LinkButton
            permission="bookings.create"
            href="/bookings/new"
            variant="secondary"
            className="border-0"
          >
            <Plus size={20} />
            New booking
          </LinkButton>
        </div>
      </section>
      {me?.role === "manager" && (
        <State query={today}>
          {today.data && <CheckIn today={today.data} />}
        </State>
      )}
      <State query={q}>
        {q.data && (
          <>
            {me?.role === "owner" && (
              <section
                aria-label="Summary"
                className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
              >
                <Stat
                  icon={CalendarDays}
                  label="Bookings today"
                  value={q.data.bookings.length}
                  href="/calendar"
                />
                <Stat
                  icon={Users}
                  label="Checked in now"
                  value={q.data.checkedInCount}
                  href="/attendance"
                />
                <Stat
                  icon={Boxes}
                  label="Stock lines out"
                  value={q.data.stockOutLineCount}
                  sub={`${q.data.stockOutUnitCount} items`}
                  href="/stock"
                />
                <Stat
                  icon={TriangleAlert}
                  label="Open alerts"
                  value={q.data.openAlertCount}
                  tone={q.data.openAlertCount ? "danger" : undefined}
                />
              </section>
            )}
            <div
              className={`grid gap-4 ${me?.role === "owner" ? "" : "lg:grid-cols-2"} [&>*]:min-w-0`}
            >
              <Alerts
                title={
                  me?.role === "owner"
                    ? "Needs attention"
                    : "What needs attention"
                }
              />
              <Card icon={CalendarCheck} title="Today's bookings">
                {can(me, "bookings.view", true) && (
                  <BookingCards bookings={q.data.bookings} compact />
                )}
              </Card>
            </div>
          </>
        )}
      </State>
      {can(me, "bookings.view", true) && (
        <>
          <h2 className="text-base font-bold">Calendar</h2>
          <CalendarPage embedded />
        </>
      )}
    </>
  );
}
export function CheckIn({ today }: { today: Today }) {
  const a = useWrite();
  const [choice, setChoice] = useState("");
  return (
    <Card title="Your attendance" icon={Clock}>
      <div className="space-y-3 p-4">
        {today.openAttendance ? (
          <>
            <p className="text-sm">
              Checked in {fmtDateTime(today.openAttendance.checkInAt)}
            </p>
            <Button
              permission="attendance.clock"
              loading={a.pending}
              onClick={() =>
                a.act("POST", "/attendance/check-out", {
                  attendanceId: today.openAttendance!.id,
                })
              }
            >
              Check out
            </Button>
          </>
        ) : (
          <>
            {today.checkInChoices.length > 1 && (
              <Field label="Booking">
                <Select
                  value={choice}
                  onChange={(e) => setChoice(e.target.value)}
                >
                  <option value="">Choose a booking…</option>
                  {today.checkInChoices.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Button
              permission="attendance.clock"
              disabled={
                !today.canCheckIn ||
                (today.checkInChoices.length > 1 && !choice)
              }
              loading={a.pending}
              onClick={() =>
                a.act(
                  "POST",
                  "/attendance/check-in",
                  choice ? { bookingId: choice } : {},
                )
              }
            >
              Check in
            </Button>
          </>
        )}
        {a.error != null && <Failure error={a.error} />}
      </div>
    </Card>
  );
}
export function TodayPage() {
  const me = useMe();
  const q = useApi<Today>("/me/today", {}, me?.role !== "owner");
  const [log, setLog] = useState<"petrol" | "event_expense" | null>(null);
  if (me?.role === "owner") return <NotAllowed />;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle
        title={`Hello, ${me?.name.split(" ")[0]}`}
        sub={fmtDate(istYmd())}
      />
      {can(me, "stock.view", me?.role === "manager") && (
        <Card title="Stock" icon={Boxes}>
          <div className="flex flex-wrap gap-2 p-4">
            {can(me, "stock.create", me?.role === "manager") && (
              <LinkButton href="/stock/new">
                <PackagePlus size={18} />
                Add stock item
              </LinkButton>
            )}
            <LinkButton href="/stock" variant="secondary">
              View stock
            </LinkButton>
          </div>
        </Card>
      )}
      <State query={q}>
        {q.data && (
          <>
            <CheckIn today={q.data} />
            <Alerts />
            {can(me, "bookings.view", true) &&
              (q.data.assignments.length ? (
                q.data.assignments.map((view) => (
                  <AssignmentCard key={view.booking.id} view={view} compact />
                ))
              ) : (
                <Card>
                  <Empty icon={CalendarDays}>
                    You have no assignments today. Check My schedule for
                    upcoming jobs.
                  </Empty>
                </Card>
              ))}
          </>
        )}
      </State>
      {me?.workerType === "permanent" && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            permission="finance.create"
            variant="secondary"
            onClick={() => setLog("petrol")}
          >
            Log petrol
          </Button>
          <Button
            permission="finance.create"
            variant="secondary"
            onClick={() => setLog("event_expense")}
          >
            Log event expense
          </Button>
        </div>
      )}
      {log && (
        <Modal
          title={log === "petrol" ? "Log petrol" : "Log event expense"}
          onClose={() => setLog(null)}
        >
          <LedgerForm
            type="expense"
            categories={[log]}
            onDone={() => setLog(null)}
          />
        </Modal>
      )}
    </div>
  );
}
export function SchedulePage() {
  const me = useMe();
  const [from, setFrom] = useState(addDays(istYmd(), -30));
  const [to, setTo] = useState(addDays(istYmd(), 60));
  const q = usePages<Schema<"WorkerAssignmentView">>(
    "/me/assignments",
    { from, to },
    me?.role !== "owner",
  );
  if (me?.role === "owner") return <NotAllowed />;
  const all = q.data?.pages.flatMap((p) => p.data) || [];
  const upcoming = all.filter(
    (a) =>
      istYmd(a.booking.endAt) >= istYmd() &&
      !["completed", "cancelled"].includes(a.booking.status),
  );
  const earlier = all.filter((a) => !upcoming.includes(a)).reverse();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="My schedule" sub="Only the jobs you are assigned to." />
      <details className="rounded-xl border border-line bg-white p-3">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">
          Date range
        </summary>
        <div className="grid gap-3 sm:grid-cols-2">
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
      </details>
      <State query={q}>
        {upcoming.length ? (
          upcoming.map((view) => (
            <AssignmentCard key={view.booking.id} view={view} />
          ))
        ) : (
          <Card>
            <Empty>Nothing coming up.</Empty>
          </Card>
        )}
        {earlier.length > 0 && (
          <>
            <h2 className="pt-2 text-sm font-bold text-muted">Earlier</h2>
            {earlier.map((view) => (
              <AssignmentCard key={view.booking.id} view={view} />
            ))}
          </>
        )}
        <More query={q} />
      </State>
    </div>
  );
}
export function AttendancePage() {
  return (
    <Suspense>
      <AttendancePageContent />
    </Suspense>
  );
}
function AttendancePageContent() {
  const me = useMe();
  const office = me?.role !== "worker";
  const params = useSearchParams();
  const [tab, setTab] = useState(
    params.get("tab") === "leave" ? "leave" : "records",
  );
  const [edit, setEdit] = useState<Schema<"AttendanceRow"> | null>(null);
  const a = useWrite();
  const active =
    tab === "records" && !can(me, "attendance.view", true)
      ? "leave"
      : tab === "leave" && !can(me, "leave.view", true)
        ? "records"
        : tab;
  return (
    <>
      <PageTitle
        title={office ? "Attendance and leave" : "My attendance"}
        sub="Staff check-ins and leave requests."
      />
      <Tabs
        tabs={[
          ...(can(me, "attendance.view", true)
            ? [{ id: "records", label: "Attendance" }]
            : []),
          ...(can(me, "leave.view", true)
            ? [{ id: "leave", label: "Leave requests" }]
            : []),
        ]}
        active={active}
        onChange={setTab}
      />
      {active === "records" ? (
        <AttendanceHistory
          onEdit={
            office && can(me, "attendance.edit", true) ? setEdit : undefined
          }
        />
      ) : (
        <LeavePanel />
      )}
      {edit && (
        <Modal title="Correct attendance" onClose={() => setEdit(null)}>
          <div className="p-4">
            <Form
              permission="attendance.edit"
              onSubmit={async (data) => {
                await a.write("PATCH", `/attendance/${edit.id}`, {
                  checkInAt: inputToIso(text(data, "checkInAt")),
                  checkOutAt: text(data, "checkOutAt")
                    ? inputToIso(text(data, "checkOutAt"))
                    : null,
                  reason: text(data, "reason"),
                });
                setEdit(null);
              }}
            >
              <FormFields
                fields={[
                  {
                    name: "checkInAt",
                    label: "Check-in (IST)",
                    type: "datetime-local",
                    value: isoToInput(edit.checkInAt),
                    required: true,
                  },
                  {
                    name: "checkOutAt",
                    label: "Check-out (IST)",
                    type: "datetime-local",
                    value: edit.checkOutAt ? isoToInput(edit.checkOutAt) : "",
                  },
                  {
                    name: "reason",
                    label: "Reason for correction",
                    required: true,
                    type: "textarea",
                    maxLength: 500,
                  },
                ]}
              />
              <Button variant="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
            </Form>
          </div>
        </Modal>
      )}
    </>
  );
}
export function LeavePanel() {
  const me = useMe();
  const allowed = me?.role !== "worker" || me.workerType === "permanent";
  const q = usePages<Schema<"LeaveRequest">>("/leave-requests", {}, allowed);
  const a = useWrite();
  if (!allowed || !can(me, "leave.view", true)) return null;
  return (
    <Card title="Leave requests">
      <div className="space-y-4 p-4">
        {me?.workerType === "permanent" && (
          <Form
            permission="leave.request"
            submit="Request leave"
            onSubmit={async (data) => {
              await a.write("POST", "/leave-requests", {
                fromDate: text(data, "fromDate"),
                toDate: text(data, "toDate"),
                reason: text(data, "reason"),
              });
            }}
          >
            <FormFields
              fields={[
                {
                  name: "fromDate",
                  label: "From",
                  type: "date",
                  required: true,
                },
                { name: "toDate", label: "To", type: "date", required: true },
                {
                  name: "reason",
                  label: "Reason",
                  type: "textarea",
                  required: true,
                  maxLength: 500,
                },
              ]}
            />
          </Form>
        )}
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((row) => (
              <div key={row.id} className="space-y-2 border-t border-line py-3">
                <p className="text-sm font-semibold">
                  {row.name || "Leave"} · {row.fromDate} → {row.toDate}
                </p>
                <StatusBadge status={row.status} />
                {row.reason && (
                  <p className="text-sm text-muted">{row.reason}</p>
                )}
                {row.status === "pending" && me?.role !== "worker" && (
                  <div className="flex gap-2">
                    <Action
                      path={`/leave-requests/${row.id}/decision`}
                      body={{ decision: "approve" }}
                    >
                      Approve
                    </Action>
                    <Action
                      path={`/leave-requests/${row.id}/decision`}
                      body={{ decision: "reject" }}
                    >
                      Reject
                    </Action>
                  </div>
                )}
              </div>
            ))}
          <More query={q} />
        </State>
      </div>
    </Card>
  );
}
export function MePage() {
  const me = useMe();
  const today = useApi<Today>("/me/today", {}, me?.role !== "owner");
  const records = usePages<Schema<"AttendanceRow">>(
    "/attendance",
    { userId: me?.id },
    me?.role !== "owner",
  );
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle
        title={me?.name || "Me"}
        sub={me ? `${roleLabel(me)} · ${me.phone}` : undefined}
      />
      {me?.role !== "owner" && (
        <State query={today}>
          {today.data && <CheckIn today={today.data} />}
        </State>
      )}
      <Card>
        <div className="space-y-2 p-4">
          <p>{me?.phone}</p>
          <StatusBadge status={me?.status || "active"} />
        </div>
      </Card>
      <Card title="Change password">
        <div className="p-4">
          <PasswordForm />
        </div>
      </Card>
      {me?.role === "worker" && can(me, "attendance.view", true) && (
        <>
          <Card title="My attendance">
            <State query={records}>
              {records.data?.pages
                .flatMap((p) => p.data)
                .map((row) => (
                  <div
                    key={row.id}
                    className="border-b border-line px-4 py-2.5 text-sm"
                  >
                    <strong>{fmtDate(row.checkInAt)}</strong>
                    <p className="text-xs text-muted">
                      {fmtDateTime(row.checkInAt)} –{" "}
                      {row.checkOutAt
                        ? fmtDateTime(row.checkOutAt)
                        : "Awaiting checkout"}
                    </p>
                  </div>
                ))}
              {!records.data?.pages[0].data.length && (
                <Empty>No attendance yet.</Empty>
              )}
              <More query={records} />
            </State>
            <LinkButton variant="ghost" href="/attendance">
              View attendance history
            </LinkButton>
          </Card>
          <LeavePanel />
        </>
      )}
    </div>
  );
}
