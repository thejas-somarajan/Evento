"use client";

import { ArrowRight, ChevronDown, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AccountEntryModal } from "@/components/AccountEntryModal";
import { AccountSearch, AccountsMonth } from "@/components/AccountFilters";
import { BookingAmounts, sumBookingFinance } from "@/components/BookingFinance";
import { FinanceChart } from "@/components/FinanceChart";
import { LedgerEntryActions } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { StaffPaymentMetrics, tempPayMetrics } from "@/components/StaffPayments";
import { Card, Empty, NotAllowed, PageTitle, Rows, Select, Stat, Tabs } from "@/components/ui";
import { matchesAccountSearch } from "@/lib/accountSearch";
import { inr } from "@/lib/format";
import { categoryLabel, ledgerCategories } from "@/lib/ledgerCategories";
import { can, canViewSalary } from "@/lib/policy";
import { ledgerForUser } from "@/lib/serializers";
import { ledgerTotals, staffPay, tempPay } from "@/lib/services/ledger";
import { bookingAnalytics, financeTrend, lastMonths, ledgerByCategory } from "@/lib/services/reports";
import { cashAwaitingSettlement, tempExpensesForUser } from "@/lib/services/tempExpenses";
import { useDb, useMe } from "@/lib/store";
import { istYmd, monthKey, validMonth } from "@/lib/time";
import type { LedgerCategory, LedgerType } from "@/lib/types";

type EntryTab = LedgerType | "all";
const entryTabs = [
  { id: "income", label: "Income" },
  { id: "expense", label: "Expenses" },
  { id: "all", label: "All" },
] satisfies { id: EntryTab; label: string }[];

export default function AccountsPage() {
  return <Suspense><AccountsDashboard /></Suspense>;
}

function AccountsDashboard() {
  const db = useDb();
  const me = useMe()!;
  const owner = can(db, me, "ledger.viewAll");
  const requestedMonth = useSearchParams().get("month") ?? "";
  const [month, setMonth] = useState(() => validMonth(requestedMonth) ? requestedMonth : monthKey(istYmd()));
  const [ledgerMonth, setLedgerMonth] = useState<string>();
  const [category, setCategory] = useState<LedgerCategory | "">("");
  const [tab, setTab] = useState<EntryTab>("income");
  const [query, setQuery] = useState("");
  const [add, setAdd] = useState<LedgerType | null>(null);
  if (!can(db, me, "ledger.expense")) return <NotAllowed />;

  const scopedEntries = ledgerForUser(db, me);
  const period = ledgerMonth ?? month;
  const totals = ledgerTotals(scopedEntries.filter((entry) => monthKey(entry.entryDate) === month));
  const entries = scopedEntries.filter((entry) => {
    if ((period && monthKey(entry.entryDate) !== period) || (tab !== "all" && entry.type !== tab) || (category && entry.category !== category)) return false;
    const booking = db.bookings.find((row) => row.id === entry.bookingId);
    const staff = db.users.find((row) => row.id === entry.staffUserId);
    const vehicle = db.vehicles.find((row) => row.id === entry.vehicleId);
    return matchesAccountSearch(query, categoryLabel(entry.category), entry.note, booking?.title, staff?.name, vehicle?.regNumber, vehicle?.name);
  });
  const categories = tab === "all" ? [...ledgerCategories.income, ...ledgerCategories.expense] : ledgerCategories[tab];

  return (
    <>
      <PageTitle title="Accounts" action={<LedgerEntryActions compact onAdd={setAdd} />} />
      <div className="space-y-5">
        <section aria-label="Accounts analytics" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{owner ? "Company ledger" : "My ledger"}</h2>
            <AccountsMonth label="Dashboard month" value={month} onChange={(value) => { setMonth(value); setLedgerMonth(undefined); }} />
          </div>
          <div className="grid gap-2 min-[540px]:grid-cols-3">
            <Stat icon={TrendingUp} label="Income" value={inr(totals.income)} />
            <Stat icon={TrendingDown} label="Expenses" value={inr(totals.expense)} />
            <Stat icon={Wallet} label="Net" value={inr(totals.net)} tone={totals.net < 0 ? "danger" : "ok"} />
          </div>
          <FinanceChart data={financeTrend(scopedEntries, lastMonths(month, 6))} />
          <CategoryBreakdown rows={ledgerByCategory(scopedEntries, month)} />
          <SectionSummaries month={month} />
        </section>

        <div id="ledger" className="scroll-mt-16">
          <Card title={owner ? "Ledger" : "My ledger entries"} icon={Receipt}>
            <div className="space-y-3 border-b border-line px-4 py-3">
              <Tabs<EntryTab> tabs={entryTabs} active={tab} onChange={(next) => {
                setTab(next);
                if (category && next !== "all" && !ledgerCategories[next].includes(category)) setCategory("");
              }} />
              <div className="flex flex-wrap gap-2">
                <AccountSearch label="Search ledger" value={query} onChange={setQuery} />
                <AccountsMonth label="Ledger month" value={period} onChange={setLedgerMonth} allowAll />
                <Select aria-label="Ledger category" className="w-auto max-w-full" value={category}
                  onValueChange={(value) => setCategory(value as LedgerCategory | "")}>
                  <option value="">All categories</option>
                  {categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}
                </Select>
              </div>
            </div>
            <LedgerList entries={entries} emptyText={query.trim() || category ? "No ledger entries match these filters." : "No entries for this period."} />
          </Card>
        </div>
      </div>
      {add && <AccountEntryModal type={add} month={period || month} onClose={() => setAdd(null)} />}
    </>
  );
}

function CategoryBreakdown({ rows }: { rows: ReturnType<typeof ledgerByCategory> }) {
  return (
    <Card title="Ledger categories">
      {rows.length === 0 ? <Empty>No posted entries for this month.</Empty> : (
        <div className="grid gap-2 p-3 sm:grid-cols-2">
          {(["income", "expense"] as const).map((type) => {
            const categories = rows.filter((row) => row.type === type);
            return (
              <details key={type} className="group rounded-xl border border-line">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-semibold">
                  {type === "income" ? "Income" : "Expenses"} <ChevronDown size={17} className="group-open:rotate-180" />
                </summary>
                {categories.length ? <Rows>{categories.map((row) => (
                  <li key={row.category} className="flex flex-wrap justify-between gap-1 px-3 py-2 text-sm">
                    <span>{categoryLabel(row.category)}</span><strong className="tnum">{inr(row.total)}</strong>
                  </li>
                ))}</Rows> : <p className="px-3 pb-3 text-sm text-muted">No entries this month.</p>}
              </details>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function SectionArrow({ section, month, label }: { section: string; month: string; label: string }) {
  return (
    <Link href={`/accounts/${section}?month=${month}`} aria-label={`Open ${label}`}
      id={section === "temp-expenses" ? section : undefined}
      className="ml-auto flex size-11 shrink-0 scroll-mt-16 items-center justify-center rounded-xl text-brand hover:bg-brand-soft focus-visible:bg-brand-soft">
      <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );
}

function SectionSummaries({ month }: { month: string }) {
  const db = useDb();
  const me = useMe()!;
  const owner = can(db, me, "ledger.viewAll");
  const { events, rentals } = bookingAnalytics(db, me, month);
  const rentalRows = [...rentals.values()].flat();
  const payroll = db.users.filter((user) => user.status === "active" && canViewSalary(db, me, user))
    .map((user) => staffPay(db, user, month));
  const wages = db.users.filter((user) => user.workerType === "temporary" && user.status !== "pending")
    .map((user) => tempPay(db, user.id, month));
  const temps = wages.reduce((total, row) => ({
    wages: total.wages + row.wages, advances: total.advances + row.advances, balance: total.balance + row.balance,
  }), { wages: 0, advances: 0, balance: 0 });
  const cash = tempExpensesForUser(db, me);
  const pending = cash.filter((record) => record.status === "pending").length;
  const review = cash.filter((record) => record.status === "review").length;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Card title="Event totals" hint="All linked event entries" action={<SectionArrow section="events" month={month} label="Events" />}>
        <div className="p-3"><BookingAmounts {...sumBookingFinance(events)} /></div>
      </Card>
      <Card title="Rental totals" hint="All linked rental entries" action={<SectionArrow section="rentals" month={month} label="Rentals" />}>
        <div className="p-3"><BookingAmounts {...sumBookingFinance(rentalRows)} /></div>
      </Card>
      <Card title="Salary totals" hint={owner ? "Active salaried staff" : "Active permanent workers"}
        action={<SectionArrow section="salaries" month={month} label="Salaries" />}>
        <div className="p-3"><StaffPaymentMetrics data={[
          { label: "Salary due", amount: payroll.reduce((sum, row) => sum + row.salary, 0) },
          { label: "Paid", amount: payroll.reduce((sum, row) => sum + row.paid, 0) },
          { label: "Advances", amount: payroll.reduce((sum, row) => sum + row.advances, 0) },
          { label: "Outstanding", amount: payroll.reduce((sum, row) => sum + Math.max(0, row.balance), 0) },
        ]} /></div>
      </Card>
      <Card title="Temporary worker payouts" hint="Selected payment month"
        action={<SectionArrow section="temp-payments" month={month} label="Temp payments" />}>
        <div className="p-3"><StaffPaymentMetrics data={tempPayMetrics(temps)} /></div>
      </Card>
      <Card title="Open Temp expenses" hint="Across all months" className="sm:col-span-2"
        action={<SectionArrow section="temp-expenses" month={month} label="Temp expenses" />}>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 p-3 text-sm">
          <div><dt className="text-xs text-muted">Requests</dt><dd className="tnum font-bold">{pending}</dd></div>
          <div><dt className="text-xs text-muted">Settlements to review</dt><dd className="tnum font-bold">{review}</dd></div>
          <div><dt className="text-xs text-muted">Cash awaiting settlement</dt><dd className="tnum font-bold">{inr(cashAwaitingSettlement(cash))}</dd></div>
        </dl>
      </Card>
    </div>
  );
}
