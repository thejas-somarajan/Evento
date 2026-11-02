"use client";
import { CalendarCheck, ClipboardList, Package, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { CalendarView } from "@/components/CalendarView";
import { AlertList } from "@/components/Shell";
import { Card, Empty, LinkButton, NotAllowed, PageTitle, Rows, Stat, StatusBadge, TypeBadge } from "@/components/ui";
import { SLOT_LABEL } from "@/lib/format";
import { can } from "@/lib/policy";
import { alertsFor } from "@/lib/services/alerts";
import { stockOut } from "@/lib/services/availability";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, fmtRange, istYmd } from "@/lib/time";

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
  return (
    <>
      <PageTitle title={`Hello, ${me.name.split(" ")[0]}`} sub={fmtDate(today)} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <LinkButton href="/bookings/new"><Plus size={16} />New booking</LinkButton>
        <LinkButton variant="secondary" href="/attendance"><ClipboardList size={16} />Attendance</LinkButton>
        <LinkButton variant="secondary" href="/accounts"><Receipt size={16} />{owner ? "Ledger" : "Entries"}</LinkButton>
        <LinkButton variant="secondary" href="/stock"><Package size={16} />Stock</LinkButton>
      </div>
      {owner && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Bookings today" value={todays.length} />
          <Stat label="Staff checked in now" value={checkedIn.length} />
          <Stat label="Stock lines out" value={out.length} sub={`${out.reduce((n, o) => n + o.line.qty, 0)} items in total`} />
          <Stat label="Open alerts" value={alerts.length} tone={alerts.length ? "danger" : undefined} />
        </div>
      )}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title="Today's bookings">
          {todays.length === 0 ? <Empty>Nothing booked today.</Empty> : (
            <Rows>{todays.map((b) => (
              <li key={b.id}><Link href={`/bookings/${b.id}`} className="block px-4 py-3 hover:bg-paper">
                <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">{b.title}</span><TypeBadge type={b.type} /><StatusBadge status={b.status} /></div>
                <div className="text-xs text-muted">{SLOT_LABEL[b.slot]} · {fmtRange(b.startAt, b.endAt)} · {b.venueName}</div>
              </Link></li>
            ))}</Rows>
          )}
        </Card>
        <Card title={`Alerts (${alerts.length})`}><AlertList alerts={alerts} onDismiss={dismiss} /></Card>
      </div>
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold"><CalendarCheck size={16} />Calendar</h2>
      <CalendarView canCreate={can(db, me, "booking.edit")} />
    </>
  );
}
