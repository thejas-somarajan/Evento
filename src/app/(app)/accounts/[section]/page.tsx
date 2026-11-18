"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useState } from "react";
import { AccountSearch, AccountsMonth } from "@/components/AccountFilters";
import { BookingAmounts, sumBookingFinance } from "@/components/BookingFinance";
import { LedgerEntryActions, LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { StaffPaymentDialog, StaffPaymentMetrics, salaryMetrics, tempPayMetrics } from "@/components/StaffPayments";
import { TempExpenses } from "@/components/TempExpenses";
import { Badge, Button, Card, Empty, NotAllowed, PageTitle, Rows, Select, StatusBadge } from "@/components/ui";
import { matchesAccountSearch } from "@/lib/accountSearch";
import { roleLabel } from "@/lib/format";
import { can, canViewSalary } from "@/lib/policy";
import { rentalCategories, rentalCategoryLabel } from "@/lib/rentalCategories";
import { ledgerForUser } from "@/lib/serializers";
import { staffPay, tempPay } from "@/lib/services/ledger";
import { bookingAnalytics } from "@/lib/services/reports";
import { useDb, useMe } from "@/lib/store";
import { fmtDateShort, istYmd, monthKey, validMonth } from "@/lib/time";
import type { Booking, LedgerType } from "@/lib/types";

const titles = {
  events: "Event accounts", rentals: "Rental accounts", salaries: "Salaries",
  "temp-payments": "Temp payments", "temp-expenses": "Temp expenses",
} as const;
type Section = keyof typeof titles;

export default function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = use(params);
  if (!Object.hasOwn(titles, section)) return <NotAllowed />;
  return <Suspense><AccountsSection key={section} section={section as Section} /></Suspense>;
}

function AccountsSection({ section }: { section: Section }) {
  const db = useDb();
  const me = useMe()!;
  const params = useSearchParams();
  const selected = params.get("month") ?? "";
  const [month, setMonth] = useState(() => validMonth(selected) ? selected : monthKey(istYmd()));
  if (!can(db, me, "ledger.expense")) return <NotAllowed />;
  const temporary = section === "temp-payments";
  const bookingSection = section === "events" || section === "rentals";
  const cash = section === "temp-expenses";
  return (
    <>
      <Link href={validMonth(month) ? `/accounts?month=${month}` : "/accounts"}
        className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand"><ArrowLeft size={18} />Accounts</Link>
      <PageTitle title={titles[section]} sub={bookingSection ? "Company-wide totals from linked entries" : section === "salaries" && me.role === "manager"
        ? "Permanent workers" : cash ? "Requests, handovers, and settlements across all months" : undefined}
        action={!cash && <AccountsMonth label={section === "salaries" ? "Payroll month" : "Payment month"}
          value={month} onChange={setMonth} allowAll={bookingSection || temporary} />} />
      {bookingSection && <BookingSection month={month} rental={section === "rentals"} />}
      {(temporary || section === "salaries") && <PaySection month={month} temporary={temporary} />}
      {cash && <TempExpenses searchable />}
    </>
  );
}

type BookingRow = ReturnType<typeof bookingAnalytics>["events"][number];

function BookingSection({ month, rental }: { month: string; rental: boolean }) {
  const db = useDb();
  const me = useMe()!;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [add, setAdd] = useState<{ booking: Booking; type: LedgerType }>();
  const analytics = bookingAnalytics(db, me, month);
  const visibleLedger = ledgerForUser(db, me).filter((entry) => !month || monthKey(entry.entryDate) === month);
  const all = rental ? [...analytics.rentals.values()].flat() : analytics.events;
  const periodRows = all.filter(({ booking }) => !category || rentalCategoryLabel(booking) === category);
  const visible = periodRows.filter(({ booking }) => matchesAccountSearch(query, booking.title, booking.customerName, booking.venueName));
  const groups = new Map<string, BookingRow[]>();
  if (rental) {
    for (const row of visible) {
      const name = rentalCategoryLabel(row.booking);
      const rows = groups.get(name) ?? [];
      rows.push(row);
      groups.set(name, rows);
    }
  } else {
    groups.set("Events", visible);
  }
  return (
    <div className="space-y-3">
      <Card title={rental ? "Rental totals" : "Event totals"}>
        <div className="p-4"><BookingAmounts {...sumBookingFinance(periodRows)} /></div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <AccountSearch label={rental ? "Search rentals" : "Search events"} value={query} onChange={setQuery} />
        {rental && <Select aria-label="Rental category" className="w-auto" value={category} onValueChange={(value) => setCategory(value)}>
          <option value="">All rental categories</option>
          {[...rentalCategories, "Uncategorized"].map((name) => <option key={name}>{name}</option>)}
        </Select>}
      </div>
      {!visible.length ? <Card><Empty>{query.trim() || category ? "No bookings match these filters." : "No bookings for this period."}</Empty></Card> :
        [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, rows]) => (
          <Card key={name} title={name}>
            {rental && <div className="border-b border-line bg-paper px-4 py-3"><BookingAmounts {...sumBookingFinance(rows)} /></div>}
            <Rows>{rows.map(({ booking, ...totals }) => (
              <li key={booking.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/bookings/${booking.id}?tab=money${rental ? "&from=rentals" : ""}`}
                    className="inline-flex min-h-11 items-center break-words font-semibold text-brand underline">{booking.title}</Link>
                  <StatusBadge status={booking.status} />
                </div>
                <p className="text-xs text-muted">{[fmtDateShort(booking.startAt), booking.customerName, booking.venueName].filter(Boolean).join(" · ")}</p>
                <BookingAmounts {...totals} />
                {booking.status !== "cancelled" && <LedgerEntryActions onAdd={(type) => setAdd({ booking, type })} />}
                <details className="rounded-xl border border-line">
                  <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">
                    {me.role === "manager" ? "My entries" : "Booking entries"}
                  </summary>
                  <LedgerList entries={visibleLedger.filter((entry) => entry.bookingId === booking.id)} showBooking={false} />
                </details>
              </li>
            ))}</Rows>
          </Card>
        ))}
      {add && <LedgerFormModal bookingId={add.booking.id} type={add.type} onClose={() => setAdd(undefined)} />}
    </div>
  );
}

function PaySection({ month, temporary }: { month: string; temporary: boolean }) {
  const db = useDb();
  const me = useMe()!;
  const [query, setQuery] = useState("");
  const [view, setView] = useState<string>();
  const staff = db.users.filter((user) => temporary ? user.status !== "pending" && user.workerType === "temporary" && can(db, me, "pay.temp")
    : canViewSalary(db, me, user));
  const visible = staff.filter((user) => matchesAccountSearch(query, user.name, roleLabel(user))).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-3">
      <AccountSearch value={query} label={temporary ? "Search temporary workers" : "Search salaried staff"} onChange={setQuery} />
      <Card title={temporary ? "Worker payouts" : "Staff payroll"}>
        {visible.length ? <Rows>{visible.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2"><strong>{user.name}</strong><span className="text-xs text-muted">{roleLabel(user)}</span>
                {user.status === "inactive" && <Badge>Inactive</Badge>}
              </div>
              <StaffPaymentMetrics data={temporary ? tempPayMetrics(tempPay(db, user.id, month)) : salaryMetrics(staffPay(db, user, month))} />
            </div>
            <Button variant="secondary" onClick={() => setView(user.id)}>{user.status === "active" ? "Payments" : "Payment history"}</Button>
          </li>
        ))}</Rows> : <Empty>{query.trim() ? "No staff match this search." : "No eligible staff."}</Empty>}
      </Card>
      {view && <StaffPaymentDialog userId={view} initialMonth={month} onClose={() => setView(undefined)} />}
    </div>
  );
}
