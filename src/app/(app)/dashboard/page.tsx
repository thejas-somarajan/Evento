"use client";
import { BarChart3, Boxes, CalendarCheck, CalendarDays, ChevronRight, ClipboardList, Package, Plus, Receipt, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, useMemo } from "react";
import { CalendarView } from "@/components/CalendarView";
import { AlertList } from "@/components/Shell";
import { Card, Empty, LinkButton, NotAllowed, Rows, Stat, StatusBadge, TypeBadge } from "@/components/ui";
import { SLOT_LABEL } from "@/lib/format";
import { can } from "@/lib/policy";
import { alertsFor } from "@/lib/services/alerts";
import { stockOut } from "@/lib/services/availability";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, fmtRange, istYmd } from "@/lib/time";

const Quick = ({ href, icon: Icon, title, body }: { href: string; icon: LucideIcon; title: string; body: string }) => (
  <Link href={href} className="flex min-h-11 items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-card transition-shadow hover:shadow-md">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon size={24} /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{title}</span><span className="block text-xs text-muted">{body}</span></span>
    <ChevronRight size={20} className="hidden shrink-0 text-faint sm:block" />
  </Link>
);

export default function DashboardPage() {
  const db = useDb(); const me = useMe()!; const dismiss = useStore((s) => s.dismissAlert);
  const now = useMemo(() => new Date(), []);
  if (!can(db, me, "booking.viewAll")) return <NotAllowed />;
  const owner = can(db, me, "reports.view");
  const today = istYmd(now);
  const todays = db.bookings.filter((b) => b.status !== "cancelled" && istYmd(b.startAt) <= today && istYmd(b.endAt) >= today).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const checkedIn = db.attendance.filter((a) => !a.checkOutAt);
  const out = stockOut(db, now);
  const alerts = alertsFor(db, me, now);
  const summary = alerts.length === 0 ? "Nothing needs your attention right now." : `${alerts.length} thing${alerts.length === 1 ? "" : "s"} need${alerts.length === 1 ? "s" : ""} your attention.`;
  return (
    <>
      <section className="relative mb-4 overflow-hidden rounded-2xl bg-night p-5 text-white shadow-card sm:p-6">
        <div aria-hidden className="absolute -right-16 -top-20 size-64 rounded-full bg-brand/70 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-white/70">{fmtDate(today)}</p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-3xl">Hello, {me.name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-white/80">{todays.length} booking{todays.length === 1 ? "" : "s"} today. {summary}</p>
          </div>
          <LinkButton href="/bookings/new" variant="secondary" className="border-0"><Plus size={20} />New booking</LinkButton>
        </div>
      </section>
      <div className={`mb-4 grid grid-cols-1 gap-2.5 ${owner ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"}`}>
        <Quick href="/attendance" icon={ClipboardList} title="Attendance" body={owner ? "Staff records and leave" : "Check-ins and leave"} />
        <Quick href="/accounts" icon={Receipt} title={owner ? "Ledger" : "Entries"} body={owner ? "Income and expenses" : "Yours and temp pay"} />
        <Quick href="/stock" icon={Package} title="Stock" body="Free and out now" />
        {owner && <Quick href="/reports" icon={BarChart3} title="Reports" body="Income, expenses and stock history" />}
      </div>
      {owner && (
        <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat icon={CalendarDays} label="Bookings today" value={todays.length} href="/calendar" />
          <Stat icon={Users} label="Checked in now" value={checkedIn.length} href="/attendance" />
          <Stat icon={Boxes} label="Stock lines out" value={out.length} sub={`${out.reduce((n, o) => n + o.line.qty, 0)} items`} href="/stock" />
          <Stat icon={TriangleAlert} label="Open alerts" value={alerts.length} tone={alerts.length ? "danger" : undefined} />
        </div>
      )}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card icon={TriangleAlert} title="What needs attention" hint="Tap one to deal with it."><AlertList alerts={alerts} onDismiss={dismiss} /></Card>
        <Card icon={CalendarCheck} title="Today's bookings">
          {todays.length === 0 ? <Empty icon={CalendarDays}>Nothing booked today.</Empty> : (
            <Rows>{todays.map((b) => (
              <li key={b.id}><Link href={`/bookings/${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{b.title}</span>
                  <span className="block text-xs text-muted">{SLOT_LABEL[b.slot]} · {fmtRange(b.startAt, b.endAt)} · {b.venueName}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5"><TypeBadge type={b.type} /><StatusBadge status={b.status} /></span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-faint" />
              </Link></li>
            ))}</Rows>
          )}
        </Card>
      </div>
      <h2 className="mb-2 text-base font-bold">Calendar</h2>
      <Suspense><CalendarView canCreate={can(db, me, "booking.edit")} /></Suspense>
    </>
  );
}
