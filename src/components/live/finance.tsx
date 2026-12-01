"use client";
import { accountDisplayName } from "@/lib/branding";
import {
  companyFinance,
  supportsWorkerPolicy,
  canOperate,
} from "@/lib/permissions";
import { can, supportsAccess } from "@/lib/permissions";
import { usePermission } from "@/components/AccessContext";
import Link from "next/link";
import { Suspense, use, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Car,
  ChevronDown,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { AccountsMonth } from "@/components/AccountFilters";
import { FinanceChart } from "@/components/FinanceChart";
import {
  Button,
  LinkButton,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  NotAllowed,
  PageTitle,
  Select,
  Tabs,
  Stat,
  StatusBadge,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { uploadImages, type SelectedImage } from "@/lib/api/media";
import type { Booking, LedgerEntry, Schema } from "@/lib/api/types";
import { inr, toPaise } from "@/lib/format";
import { fmtDate, istYmd } from "@/lib/time";
import {
  Action,
  compact,
  Form,
  FormFields,
  label,
  More,
  num,
  Search,
  State,
  text,
  Totals,
  WriteForm,
} from "./common";
import { FilePicker, PrivateImage } from "./media";
import { CashPanel } from "./cash";
import { rentalCategories } from "./calendar";
import { SalaryAdvanceReview } from "./salary";
const incomeCategories = [
  "rental",
  "event_management",
  "event_advance",
  "damage_payment",
] as const;
const expenseCategories = [
  "purchase",
  "petrol",
  "event_expense",
  "other",
] as const;
const sectionTitles = {
  events: "Event accounts",
  rentals: "Rental accounts",
  salaries: "Salaries",
  "temp-payments": "Temp payments",
  "temp-expenses": "Temp expenses",
  vehicles: "Vehicles",
} as const;
const validMonth = (month: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
export function AccountsPage() {
  return (
    <Suspense>
      <AccountsDashboard />
    </Suspense>
  );
}
function AccountsDashboard() {
  const me = useMe();
  const params = useSearchParams();
  const initial = params.get("month") || "";
  const [month, setMonth] = useState(
    validMonth(initial) ? initial : istYmd().slice(0, 7),
  );
  const [add, setAdd] = useState<"income" | "expense" | null>(null);
  if (!companyFinance(me)) return <NotAllowed />;
  return (
    <>
      <PageTitle
        title="Accounts"
        action={
          <>
            {me?.role !== "worker" && (
              <Button
                permission="finance.create"
                onClick={() => setAdd("income")}
              >
                + Add income
              </Button>
            )}
            <Button
              permission="finance.create"
              variant="secondary"
              onClick={() => setAdd("expense")}
            >
              + Add expense
            </Button>
          </>
        }
      />
      <section aria-label="Accounts analytics" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {me?.role === "owner" ? "Company ledger" : "My ledger"}
          </h2>
          <AccountsMonth
            label="Dashboard month"
            value={month}
            onChange={setMonth}
          />
        </div>
        <AccountsOverview month={month} />
      </section>
      <div id="ledger" className="scroll-mt-16">
        <LedgerList month={month} monthFilter />
      </div>
      {add && (
        <Modal wide title={`Add ${add}`} onClose={() => setAdd(null)}>
          <LedgerForm
            type={add}
            payrollMonth={month}
            onDone={() => setAdd(null)}
          />
        </Modal>
      )}
    </>
  );
}
export function AccountsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = use(params);
  if (!Object.hasOwn(sectionTitles, section)) return <NotAllowed />;
  return (
    <Suspense>
      <AccountsSectionRoute section={section as keyof typeof sectionTitles} />
    </Suspense>
  );
}
function AccountsSectionRoute({
  section,
}: {
  section: keyof typeof sectionTitles;
}) {
  const params = useSearchParams();
  return (
    <AccountsSection
      key={`${section}:${params.get("month") || ""}:${params.get("staff") || ""}`}
      section={section}
    />
  );
}
function AccountsSection({ section }: { section: keyof typeof sectionTitles }) {
  const me = useMe();
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("month") || "";
  const [month, setMonth] = useState(
    validMonth(initial) ? initial : istYmd().slice(0, 7),
  );
  if (!companyFinance(me)) return <NotAllowed />;
  const cash = section === "temp-expenses";
  return (
    <>
      <Link
        href={validMonth(month) ? `/accounts?month=${month}` : "/accounts"}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand"
      >
        <ArrowLeft size={18} />
        Accounts
      </Link>
      <PageTitle
        title={sectionTitles[section]}
        sub={
          cash
            ? "Requests, handovers, and settlements across all months"
            : section === "salaries" && me?.role === "manager"
              ? "Permanent workers"
              : undefined
        }
        action={
          !cash &&
          section !== "vehicles" && (
            <AccountsMonth
              label={section === "salaries" ? "Payroll month" : "Payment month"}
              value={month}
              onChange={setMonth}
              allowAll={section !== "salaries"}
            />
          )
        }
      />
      {section === "events" || section === "rentals" ? (
        <BookingFinance
          month={month}
          type={section === "events" ? "event" : "rental"}
        />
      ) : section === "salaries" || section === "temp-payments" ? (
        <>
          {section === "salaries" && <SalaryAdvanceReview />}
          <Payroll
            month={month}
            temporary={section === "temp-payments"}
            initialStaffId={params.get("staff") || undefined}
            onCloseStaff={
              params.has("staff")
                ? () => {
                    const query = new URLSearchParams(params.toString());
                    query.delete("staff");
                    if (month) query.set("month", month);
                    else query.delete("month");
                    router.replace(
                      `/accounts/${section}${query.size ? `?${query}` : ""}`,
                      { scroll: false },
                    );
                  }
                : undefined
            }
          />
        </>
      ) : cash ? (
        <CashPanel personal />
      ) : (
        <Vehicles />
      )}
    </>
  );
}
export function BookingAmounts({ value }: { value: Schema<"MoneyTotals"> }) {
  return (
    <dl className="tnum grid grid-cols-3 gap-2 text-xs text-muted">
      {[
        ["Income", value.incomePaise, "text-ok"],
        ["Expenses", value.expensePaise, "text-danger"],
        [
          "Net",
          value.netPaise,
          value.netPaise < 0 ? "text-danger" : "text-ink",
        ],
      ].map(([name, amount, color]) => (
        <div key={String(name)}>
          <dt>{name}</dt>
          <dd className={`break-words text-sm font-semibold ${color}`}>
            {inr(Number(amount))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function PaymentMetrics({
  data,
}: {
  data: { label: string; amount: number }[];
}) {
  return (
    <dl className="tnum grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:flex sm:flex-wrap sm:gap-x-5">
      {data.map(({ label, amount }) => (
        <div key={label}>
          <dt className="text-xs font-medium text-muted">{label}</dt>
          <dd className="break-words font-semibold">{inr(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
function SectionArrow({
  section,
  month,
  label,
}: {
  section: string;
  month: string;
  label: string;
}) {
  return (
    <Link
      href={`/accounts/${section}?month=${month}`}
      aria-label={`Open ${label}`}
      className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl text-brand hover:bg-brand-soft"
    >
      <ArrowRight size={20} />
    </Link>
  );
}
function AccountsOverview({ month }: { month: string }) {
  const q = useApi<Schema<"AccountsDashboard">>("/accounts/dashboard", {
    month,
  });
  return (
    <State query={q}>
      {q.data && (
        <>
          <Totals value={q.data.totals} />
          <FinanceBreakdown value={q.data} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Card
              title="Event totals"
              hint="All linked event entries"
              action={
                <SectionArrow section="events" month={month} label="Events" />
              }
            >
              <div className="p-3">
                <BookingAmounts value={q.data.events} />
              </div>
            </Card>
            <Card
              title="Rental totals"
              hint="All linked rental entries"
              action={
                <SectionArrow section="rentals" month={month} label="Rentals" />
              }
            >
              <div className="p-3">
                <BookingAmounts value={q.data.rentals} />
              </div>
            </Card>
            <Card
              title="Salary totals"
              hint={
                q.data.payrollScope === "all_salaried"
                  ? "Active salaried staff"
                  : "Active permanent workers"
              }
              action={
                <SectionArrow
                  section="salaries"
                  month={month}
                  label="Salaries"
                />
              }
            >
              <div className="p-3">
                <PaymentMetrics
                  data={[
                    {
                      label: "Salary due",
                      amount: q.data.salaries.salaryPaise,
                    },
                    { label: "Paid", amount: q.data.salaries.paidPaise },
                    {
                      label: "Advances",
                      amount: q.data.salaries.advancesPaise,
                    },
                    {
                      label: "Outstanding",
                      amount: q.data.salaries.outstandingPaise,
                    },
                    {
                      label: "Overpaid",
                      amount: q.data.salaries.overpaidPaise,
                    },
                  ]}
                />
              </div>
            </Card>
            <Card
              title="Temporary worker payouts"
              hint="Selected payment month"
              action={
                <SectionArrow
                  section="temp-payments"
                  month={month}
                  label="Temp payments"
                />
              }
            >
              <div className="p-3">
                <PaymentMetrics
                  data={[
                    { label: "Wages", amount: q.data.tempPayments.wagesPaise },
                    {
                      label: "Advances",
                      amount: q.data.tempPayments.advancesPaise,
                    },
                    {
                      label: "Balance",
                      amount: q.data.tempPayments.balancePaise,
                    },
                  ]}
                />
              </div>
            </Card>
            <Card
              title="Open Temp expenses"
              hint="Across all months"
              className="sm:col-span-2"
              action={
                <SectionArrow
                  section="temp-expenses"
                  month={month}
                  label="Temp expenses"
                />
              }
            >
              <dl className="flex flex-wrap gap-x-6 gap-y-2 p-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">Requests</dt>
                  <dd className="tnum font-semibold">
                    {q.data.tempExpenses.pendingCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Settlements to review</dt>
                  <dd className="tnum font-semibold">
                    {q.data.tempExpenses.reviewCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">
                    Cash awaiting settlement
                  </dt>
                  <dd className="tnum font-semibold">
                    {inr(q.data.tempExpenses.awaitingSettlementPaise)}
                  </dd>
                </div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </State>
  );
}
export function FinanceBreakdown({
  value,
}: {
  value: {
    trend: (Schema<"MoneyTotals"> & { month: string })[];
    categories: { type: string; category: string; totalPaise: number }[];
  };
}) {
  return (
    <>
      <FinanceChart data={value.trend} />
      <Card title="Ledger categories">
        {value.categories.length === 0 ? (
          <Empty>No posted entries for this month.</Empty>
        ) : (
          <div className="grid gap-2 p-3 sm:grid-cols-2">
            {["income", "expense"].map((type) => (
              <details
                key={type}
                className="group rounded-xl border border-line"
              >
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-semibold">
                  {type === "income" ? "Income" : "Expenses"}
                  <ChevronDown size={17} className="group-open:rotate-180" />
                </summary>
                {value.categories
                  .filter((r) => r.type === type)
                  .map((row) => (
                    <div
                      key={row.category}
                      className="flex flex-wrap justify-between gap-1 px-3 py-2 text-sm"
                    >
                      <span>{label(row.category)}</span>
                      <strong className="tnum">{inr(row.totalPaise)}</strong>
                    </div>
                  ))}
              </details>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
function BookingFinance({
  month,
  type,
}: {
  month: string;
  type: "event" | "rental";
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [add, setAdd] = useState<{
    bookingId: string;
    type: "income" | "expense";
  } | null>(null);
  const summary = useApi<Schema<"AccountsDashboard">>(
    "/accounts/dashboard",
    { month },
    validMonth(month),
  );
  const q = usePages<Schema<"BookingFinanceRow">>("/accounts/bookings", {
    month,
    type,
    q: search,
    ...(type === "rental" ? { category } : {}),
  });
  return (
    <>
      {summary.data && !category && (
        <Card title={type === "event" ? "Event totals" : "Rental totals"}>
          <div className="p-4">
            <BookingAmounts
              value={
                type === "event" ? summary.data.events : summary.data.rentals
              }
            />
          </div>
        </Card>
      )}
      <Search value={search} onChange={setSearch} />
      {type === "rental" && (
        <Select
          aria-label="Rental category filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All rental categories</option>
          {[...rentalCategories, "uncategorized"].map((c) => (
            <option key={c} value={c}>
              {c === "uncategorized" ? "Uncategorized" : c.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      )}
      <State query={q}>
        {q.data?.pages
          .flatMap((p) => p.data)
          .map((row) => (
            <Card key={row.booking.id}>
              <div className="space-y-3 p-4">
                <Link
                  href={`/bookings/${row.booking.id}?tab=money`}
                  className="font-semibold text-brand underline"
                >
                  {row.booking.title}
                </Link>
                <StatusBadge status={row.booking.status} />
                <p className="text-xs text-muted">
                  {fmtDate(row.booking.startAt)} · {row.booking.venueName}
                </p>
                <BookingAmounts value={row} />
                {row.booking.status !== "cancelled" && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setAdd({ bookingId: row.booking.id, type: "income" })
                      }
                    >
                      Add income
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setAdd({ bookingId: row.booking.id, type: "expense" })
                      }
                    >
                      Add expense
                    </Button>
                  </div>
                )}
                <BookingEntryDetails bookingId={row.booking.id} month={month} />
                <p className="text-xs text-muted">
                  Event advances {inr(row.eventAdvancePaise)} · Damage payments{" "}
                  {inr(row.damagePaymentPaise)}
                </p>
              </div>
            </Card>
          ))}
        {!q.data?.pages[0].data.length && (
          <Empty>No booking accounts in this period.</Empty>
        )}
        <More query={q} />
      </State>
      {add && (
        <Modal title={`Add ${add.type}`} wide onClose={() => setAdd(null)}>
          <LedgerForm
            bookingId={add.bookingId}
            type={add.type}
            onDone={() => setAdd(null)}
          />
        </Modal>
      )}
    </>
  );
}
function BookingEntryDetails({
  bookingId,
  month,
}: {
  bookingId: string;
  month: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="rounded-xl border border-line"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">
        Booking entries
      </summary>
      {open && <LedgerList bookingId={bookingId} month={month} />}
    </details>
  );
}
export function ExpensesPage() {
  const me = useMe();
  const [log, setLog] = useState<"petrol" | "event_expense" | null>(null);
  if (
    !supportsAccess(me) &&
    (me?.role !== "worker" || me.workerType !== "permanent")
  )
    return <NotAllowed />;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="My expenses" />
      <CashPanel personal />
      <div className="grid grid-cols-2 gap-2">
        <Button permission="finance.create" onClick={() => setLog("petrol")}>
          Log petrol
        </Button>
        <Button
          permission="finance.create"
          onClick={() => setLog("event_expense")}
        >
          Log event expense
        </Button>
      </div>
      <p className="text-xs text-muted">
        Settle purchases made with issued cash in Event cash. Your other entries
        can be edited for 24 hours.
      </p>
      {can(me, "finance.view", true) && <LedgerList />}
      {log && (
        <Modal
          title={log === "petrol" ? "Log petrol" : "Log event expense"}
          wide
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
export function BookingMoney({ booking }: { booking: Booking }) {
  const me = useMe();
  const [add, setAdd] = useState<"income" | "expense" | null>(null);
  const q = useApi<Schema<"BookingAccounts">>(
    `/bookings/${booking.id}/accounts`,
    {},
    companyFinance(me),
  );
  if (!companyFinance(me)) return <NotAllowed />;
  return (
    <div className="space-y-4">
      <State query={q}>
        {q.data && (
          <>
            <Totals value={q.data} />
            <p className="text-sm text-muted">
              Event advances {inr(q.data.eventAdvancePaise)} · Damage payments{" "}
              {inr(q.data.damagePaymentPaise)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                permission="finance.create"
                onClick={() => setAdd("income")}
              >
                Record{" "}
                {booking.type === "rental" ? "rental income" : "event income"}
              </Button>
              <Button
                permission="finance.create"
                variant="secondary"
                onClick={() => setAdd("expense")}
              >
                Add expense
              </Button>
              {q.data.canRecordDamagePayment && (
                <DamagePayment bookingId={booking.id} />
              )}
            </div>
          </>
        )}
      </State>
      <LedgerList bookingId={booking.id} />
      {add && (
        <Modal title={`Add ${add}`} wide onClose={() => setAdd(null)}>
          <LedgerForm
            type={add}
            booking={booking}
            onDone={() => setAdd(null)}
          />
        </Modal>
      )}
    </div>
  );
}
function DamagePayment({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        permission="finance.create"
        variant="success"
        onClick={() => setOpen(true)}
      >
        Record damage payment
      </Button>
      {open && (
        <Modal title="Record damage payment" onClose={() => setOpen(false)}>
          <LedgerForm
            type="income"
            bookingId={bookingId}
            categories={["damage_payment"]}
            onDone={() => setOpen(false)}
          />
        </Modal>
      )}
    </>
  );
}
export function LedgerList({
  month,
  bookingId,
  monthFilter = false,
}: {
  month?: string;
  bookingId?: string;
  monthFilter?: boolean;
}) {
  const me = useMe();
  const [period, setPeriod] = useState<string>();
  const ownOnly = supportsWorkerPolicy(me) && me?.role !== "owner";
  const [type, setType] = useState(
    ownOnly ? "expense" : monthFilter ? "income" : "",
  );
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const q = usePages<LedgerEntry>("/ledger/entries", {
    month: period ?? month,
    bookingId,
    type: ownOnly ? "expense" : type,
    category,
    ...(ownOnly ? { createdBy: me?.id } : {}),
    q: search,
  });
  const [edit, setEdit] = useState<LedgerEntry | null>(null);
  const [voiding, setVoiding] = useState<LedgerEntry | null>(null);
  return (
    <Card
      icon={Receipt}
      title={me?.role === "owner" ? "Ledger" : "My ledger entries"}
    >
      <div className="space-y-3 p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Tabs
            tabs={
              ownOnly
                ? [{ id: "expense", label: "Expenses" }]
                : [
                    { id: "income", label: "Income" },
                    { id: "expense", label: "Expenses" },
                    { id: "", label: "All" },
                  ]
            }
            active={type}
            onChange={(v) => {
              setType(v);
              setCategory("");
            }}
          />
          {monthFilter && (
            <AccountsMonth
              label="Ledger month"
              value={period ?? month ?? ""}
              onChange={setPeriod}
              allowAll
            />
          )}
          <Select
            aria-label="Entry category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {(ownOnly
              ? ["petrol", "event_expense", "other"]
              : [
                  ...incomeCategories,
                  ...expenseCategories,
                  "salary",
                  "temp_wage",
                  "staff_advance",
                  "temp_expense",
                ]
            ).map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </Select>
        </div>
        <Search value={search} onChange={setSearch} />
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((entry) => {
              const canEdit =
                can(me, "finance.edit", true) &&
                entry.createdBy === me?.id &&
                !entry.voidedAt &&
                entry.category !== "purchase" &&
                entry.category !== "temp_expense" &&
                Date.now() - Date.parse(entry.createdAt) < 86400000;
              return (
                <div
                  key={entry.id}
                  className={`space-y-2 border-b border-line pb-3 ${entry.voidedAt ? "opacity-60" : ""}`}
                >
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {label(entry.category)}
                        {entry.voidedAt ? " · Voided" : ""}
                      </p>
                      <p className="text-xs text-muted">
                        {fmtDate(entry.entryDate)} · {entry.type}
                        {entry.payrollMonth
                          ? ` · Payroll ${entry.payrollMonth}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`tnum font-semibold ${entry.type === "income" ? "text-ok" : "text-danger"}`}
                    >
                      {entry.type === "income" ? "+" : "−"}
                      {inr(entry.amountPaise)}
                    </span>
                  </div>
                  {entry.note && (
                    <p className="text-sm text-muted">{entry.note}</p>
                  )}
                  {entry.bookingId && (
                    <LinkButton
                      variant="soft"
                      size="compact"
                      href={`/bookings/${entry.bookingId}`}
                    >
                      <CalendarDays size={17} aria-hidden="true" />
                      Open booking
                    </LinkButton>
                  )}
                  {entry.billPhoto && (
                    <PrivateImage
                      src={entry.billPhoto.contentUrl}
                      alt="Bill"
                      className="size-24 rounded-lg object-cover"
                    />
                  )}
                  <div className="flex flex-wrap gap-2">
                    {canEdit && (
                      <>
                        <Button
                          variant="secondary"
                          onClick={() => setEdit(entry)}
                        >
                          Edit
                        </Button>
                        <Action
                          method="DELETE"
                          path={`/ledger/entries/${entry.id}`}
                          danger
                        >
                          Delete entry
                        </Action>
                      </>
                    )}
                    {me?.role === "owner" &&
                      !entry.voidedAt &&
                      entry.category !== "temp_expense" && (
                        <Button
                          variant="danger"
                          onClick={() => setVoiding(entry)}
                        >
                          Void
                        </Button>
                      )}
                  </div>
                </div>
              );
            })}
          {!q.data?.pages[0].data.length && <Empty>No ledger entries.</Empty>}
          <More query={q} />
        </State>
      </div>
      {edit && (
        <Modal title="Edit ledger entry" onClose={() => setEdit(null)}>
          <WriteForm
            method="PATCH"
            path={`/ledger/entries/${edit.id}`}
            fields={[
              {
                name: "amount",
                label: "Amount (₹)",
                type: "number",
                min: 0.01,
                step: 0.01,
                required: true,
                value: edit.amountPaise / 100,
              },
              {
                name: "entryDate",
                label: "Entry date",
                type: "date",
                required: true,
                value: edit.entryDate,
              },
              {
                name: "note",
                label: "Note",
                type: "textarea",
                maxLength: 1000,
                value: edit.note,
              },
            ]}
            body={(d) => ({
              amountPaise: toPaise(text(d, "amount")),
              entryDate: text(d, "entryDate"),
              note: text(d, "note"),
            })}
            onDone={() => setEdit(null)}
          />
        </Modal>
      )}
      {voiding && (
        <Modal title="Void ledger entry" onClose={() => setVoiding(null)}>
          <WriteForm
            path={`/ledger/entries/${voiding.id}/void`}
            fields={[
              {
                name: "reason",
                label: "Reason",
                required: true,
                type: "textarea",
                maxLength: 500,
              },
            ]}
            body={(d) => ({ reason: text(d, "reason") })}
            onDone={() => setVoiding(null)}
          />
        </Modal>
      )}
    </Card>
  );
}
export function LedgerForm({
  type,
  booking,
  bookingId: fixedBookingId,
  categories,
  staffUserId,
  payrollMonth,
  onDone,
}: {
  type: "income" | "expense";
  booking?: Booking;
  bookingId?: string;
  categories?: Schema<"LedgerInput">["category"][];
  staffUserId?: string;
  payrollMonth?: string;
  onDone: () => void;
}) {
  const me = useMe();
  const a = useWrite();
  const ownOnly = supportsWorkerPolicy(me) && me?.role !== "owner";
  const allowed =
    categories ||
    (type === "income"
      ? booking?.type === "rental"
        ? ["rental"]
        : incomeCategories.filter(
            (c) => c !== "damage_payment" && (!booking || c !== "rental"),
          )
      : me?.role === "worker"
        ? ["petrol", "event_expense"]
        : expenseCategories);
  const [category, setCategory] = useState<Schema<"LedgerInput">["category"]>(
    allowed[0] as Schema<"LedgerInput">["category"],
  );
  const [selectedBooking, setSelectedBooking] = useState(
    booking?.id || fixedBookingId || "",
  );
  const options = usePages<Schema<"BookingChoice">>(
    "/ledger/booking-options",
    { category },
    !booking && !fixedBookingId && !staffUserId,
  );
  const vehicles = usePages<Schema<"Vehicle">>(
    "/vehicles",
    { active: "true" },
    category === "petrol",
  );
  const stock = usePages<StockItemForPurchase>(
    "/stock/items",
    { active: "true" },
    category === "purchase",
  );
  const [photos, setPhotos] = useState<SelectedImage[]>([]);
  const [lines, setLines] = useState([
    { stockItemId: "", qty: "1", rate: "0" },
  ]);
  const staffLine = ["salary", "temp_wage", "staff_advance"].includes(category);
  const needsBooking = [
    "rental",
    "event_management",
    "event_advance",
    "damage_payment",
    "event_expense",
  ].includes(category);
  if (
    ownOnly &&
    (type !== "expense" ||
      staffUserId ||
      allowed.some((c) => !["petrol", "event_expense", "other"].includes(c)))
  )
    return <NotAllowed />;
  return (
    <Form
      permission={staffUserId ? "finance.payroll" : "finance.create"}
      onSubmit={async (d) => {
        const billPhotoId = photos.length
          ? (
              await uploadImages(photos, {
                purpose: "bill",
                ...(selectedBooking ? { bookingId: selectedBooking } : {}),
              })
            )[0]
          : undefined;
        const body: Schema<"LedgerInput"> = compact({
          type,
          category,
          entryDate: text(d, "entryDate"),
          note: text(d, "note"),
          ...(category === "purchase"
            ? {
                purchaseLines: lines.map((l) => ({
                  stockItemId: l.stockItemId,
                  qty: Number(l.qty),
                  ratePaise: toPaise(l.rate),
                })),
              }
            : { amountPaise: toPaise(text(d, "amount")) }),
          ...(selectedBooking ? { bookingId: selectedBooking } : {}),
          ...(category === "petrol" ? { vehicleId: text(d, "vehicleId") } : {}),
          ...(staffUserId ? { staffUserId } : {}),
          ...(staffLine ? { payrollMonth: text(d, "payrollMonth") } : {}),
          billPhotoId,
        });
        await a.write("POST", "/ledger/entries", body);
        onDone();
      }}
    >
      <Field label="Category">
        <Select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as typeof category);
            if (!booking && !fixedBookingId) setSelectedBooking("");
          }}
        >
          {allowed.map((c) => (
            <option key={c} value={c}>
              {label(c)}
            </option>
          ))}
        </Select>
      </Field>
      {!booking && !fixedBookingId && !staffLine && (
        <>
          <Field label={needsBooking ? "Booking" : "Booking (optional)"}>
            <Select
              required={needsBooking}
              value={selectedBooking}
              onChange={(e) => setSelectedBooking(e.target.value)}
            >
              <option value="">{needsBooking ? "Choose…" : "None"}</option>
              {options.data?.pages
                .flatMap((p) => p.data)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} · {fmtDate(b.startAt)}
                  </option>
                ))}
            </Select>
          </Field>
          <More query={options} />
        </>
      )}
      {category === "purchase" ? (
        <fieldset className="space-y-3">
          <legend className="font-semibold">Purchase lines</legend>
          {lines.map((line, i) => (
            <div
              key={i}
              className="space-y-2 rounded-lg border border-line p-3"
            >
              <Field label="Stock item">
                <Select
                  required
                  value={line.stockItemId}
                  onChange={(e) =>
                    setLines((ls) =>
                      ls.map((l, j) =>
                        j === i ? { ...l, stockItemId: e.target.value } : l,
                      ),
                    )
                  }
                >
                  <option value="">Choose…</option>
                  {stock.data?.pages
                    .flatMap((p) => p.data)
                    .filter((s) => !s.isSerialised)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Quantity">
                  <Input
                    required
                    type="number"
                    min={1}
                    step={1}
                    value={line.qty}
                    onChange={(e) =>
                      setLines((ls) =>
                        ls.map((l, j) =>
                          j === i ? { ...l, qty: e.target.value } : l,
                        ),
                      )
                    }
                  />
                </Field>
                <Field label="Rate (₹)">
                  <Input
                    required
                    type="number"
                    min={0}
                    step={0.01}
                    value={line.rate}
                    onChange={(e) =>
                      setLines((ls) =>
                        ls.map((l, j) =>
                          j === i ? { ...l, rate: e.target.value } : l,
                        ),
                      )
                    }
                  />
                </Field>
              </div>
              <Button
                variant="ghost"
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
              >
                Remove line
              </Button>
            </div>
          ))}
          <More query={stock} />
          <Button
            variant="secondary"
            onClick={() =>
              setLines((ls) => [
                ...ls,
                { stockItemId: "", qty: "1", rate: "0" },
              ])
            }
          >
            + Add line
          </Button>
        </fieldset>
      ) : (
        <Field label="Amount (₹)">
          <Input name="amount" required type="number" min={0.01} step={0.01} />
        </Field>
      )}
      <FormFields
        fields={[
          {
            name: "entryDate",
            label: "Entry date",
            type: "date",
            required: true,
            value: istYmd(),
          },
          ...(staffLine
            ? [
                {
                  name: "payrollMonth",
                  label: "Payroll month",
                  type: "month" as const,
                  required: true,
                  value: payrollMonth || istYmd().slice(0, 7),
                },
              ]
            : []),
        ]}
      />
      {category === "petrol" && (
        <>
          <FormFields
            fields={[
              {
                name: "vehicleId",
                label: "Vehicle",
                type: "select",
                required: true,
                options: vehicles.data?.pages
                  .flatMap((p) => p.data)
                  .map((v) => ({
                    value: v.id,
                    label: `${v.name} · ${v.regNumber}`,
                  })),
              },
            ]}
          />
          <More query={vehicles} />
        </>
      )}
      {!staffLine && (
        <>
          <p className="text-sm font-semibold">
            Bill photo
            {["petrol", "event_expense"].includes(category)
              ? " (required)"
              : " (optional)"}
          </p>
          <FilePicker label="Add bill" value={photos} onChange={setPhotos} />
        </>
      )}
      <FormFields
        fields={[
          { name: "note", label: "Note", type: "textarea", maxLength: 1000 },
        ]}
      />
    </Form>
  );
}
type StockItemForPurchase = Schema<"StockItem">;
export function Payroll({
  month,
  temporary = false,
  initialStaffId,
  onCloseStaff,
}: {
  month: string;
  temporary?: boolean;
  initialStaffId?: string;
  onCloseStaff?: () => void;
}) {
  const q = usePages<Schema<"PermanentPay"> | Schema<"TemporaryPay">>(
    temporary ? "/payroll/temporary" : "/payroll/permanent",
    { month },
  );
  const [staff, setStaff] = useState<string | null>(initialStaffId || null);
  const [search, setSearch] = useState("");
  return (
    <Card title={temporary ? "Worker payouts" : "Staff payroll"}>
      <div className="p-3">
        <Search
          value={search}
          onChange={setSearch}
          placeholder={
            temporary ? "Search temporary workers" : "Search salaried staff"
          }
        />
      </div>
      <State query={q}>
        {q.data?.pages
          .flatMap((p) => p.data)
          .filter((row) =>
            accountDisplayName(row.name)
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
          .map((row) => (
            <div
              key={row.userId}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4"
            >
              <div>
                <p className="font-semibold">{accountDisplayName(row.name)}</p>
                <p className="text-sm text-muted">
                  {"salaryPaise" in row
                    ? `Salary ${inr(row.salaryPaise)} · Paid ${inr(row.paidPaise)} · Overpaid ${inr(row.overpaidPaise)}`
                    : `Wages ${inr(row.wagesPaise)}`}{" "}
                  · Advances {inr(row.advancesPaise)}
                </p>
                <p className="text-sm font-semibold">
                  Balance {inr(row.balancePaise)}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setStaff(row.userId)}>
                Details & payments
              </Button>
            </div>
          ))}
        {!q.data?.pages[0].data.length && <Empty>No payroll records.</Empty>}
        <More query={q} />
      </State>
      {staff && (
        <Modal
          wide
          title="Staff payroll"
          onClose={() => {
            setStaff(null);
            onCloseStaff?.();
          }}
        >
          <StaffPayroll id={staff} month={month} />
        </Modal>
      )}
    </Card>
  );
}
export function StaffPayroll({
  id,
  month: initialMonth,
}: {
  id: string;
  month: string;
}) {
  const [month, setMonth] = useState(initialMonth || istYmd().slice(0, 7));
  const q = useApi<Schema<"PayrollStaffDetails">>(
    `/payroll/staff/${encodeURIComponent(id)}`,
    {
      month,
    },
  );
  const entries = usePages<LedgerEntry>(
    `/payroll/staff/${encodeURIComponent(id)}/entries`,
    {
      month,
    },
  );
  const [payment, setPayment] = useState<
    Schema<"LedgerInput">["category"] | null
  >(null);
  return (
    <div className="space-y-4">
      <AccountsMonth label="Payment month" value={month} onChange={setMonth} />
      <State query={q}>
        {q.data && (
          <>
            <h2 className="font-semibold">
              {accountDisplayName(q.data.staff.name)}
            </h2>
            <PaymentMetrics
              data={[
                ...("salaryPaise" in q.data.summary
                  ? [
                      { label: "Salary", amount: q.data.summary.salaryPaise },
                      { label: "Paid", amount: q.data.summary.paidPaise },
                      {
                        label: "Overpaid",
                        amount: q.data.summary.overpaidPaise,
                      },
                    ]
                  : [{ label: "Wages", amount: q.data.summary.wagesPaise }]),
                { label: "Advances", amount: q.data.summary.advancesPaise },
                { label: "Balance due", amount: q.data.summary.balancePaise },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              {q.data.canPaySalary && (
                <Button
                  permission="finance.payroll"
                  onClick={() => setPayment("salary")}
                >
                  Record salary
                </Button>
              )}
              {q.data.canPayWages && (
                <Button
                  permission="finance.payroll"
                  onClick={() => setPayment("temp_wage")}
                >
                  Record wages
                </Button>
              )}
              {q.data.canPayAdvance && (
                <Button
                  permission="finance.payroll"
                  variant="secondary"
                  onClick={() => setPayment("staff_advance")}
                >
                  Record staff advance
                </Button>
              )}
            </div>
            {q.data.canSetRate && (
              <WriteForm
                method="PUT"
                path={`/staff/${encodeURIComponent(id)}/salary`}
                submit="Set salary rate"
                fields={[
                  {
                    name: "salary",
                    label: "Monthly salary (₹)",
                    type: "number",
                    min: 0,
                    step: 0.01,
                    required: true,
                  },
                  {
                    name: "effectiveMonth",
                    label: "Effective month",
                    type: "month",
                    required: true,
                    value: month,
                  },
                ]}
                body={(d) => ({
                  monthlySalaryPaise: toPaise(text(d, "salary")),
                  effectiveMonth: text(d, "effectiveMonth"),
                })}
              />
            )}
          </>
        )}
      </State>
      {payment && (
        <Card title={label(payment)}>
          <div className="p-3">
            <LedgerForm
              type="expense"
              staffUserId={id}
              payrollMonth={month}
              categories={[payment]}
              onDone={() => setPayment(null)}
            />
          </div>
        </Card>
      )}
      <h3 className="font-semibold">Payment history</h3>
      <State query={entries}>
        {entries.data?.pages
          .flatMap((p) => p.data)
          .map((e) => (
            <p key={e.id} className="border-b border-line py-2 text-sm">
              {e.entryDate} · {label(e.category)} · {inr(e.amountPaise)}
              {e.voidedAt ? " · Voided" : ""}
            </p>
          ))}
        <More query={entries} />
      </State>
    </div>
  );
}
export function Vehicles() {
  const visible = usePermission("vehicles.view");
  const q = usePages<Schema<"Vehicle">>("/vehicles");
  const [edit, setEdit] = useState<Schema<"Vehicle"> | null>(null);
  if (!visible) return null;
  return (
    <Card title="Vehicles" icon={Car}>
      <div className="space-y-4 p-4">
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"
              >
                <span className="text-sm font-semibold">
                  {v.name} · {v.regNumber}
                  {!v.active ? " · Retired" : ""}
                </span>
                <div className="flex gap-1">
                  <Button
                    permission="vehicles.manage"
                    variant="secondary"
                    onClick={() => setEdit(v)}
                  >
                    Edit
                  </Button>
                  <Action
                    method="PATCH"
                    path={`/vehicles/${v.id}`}
                    body={{ active: !v.active }}
                  >
                    {v.active ? "Retire" : "Restore"}
                  </Action>
                </div>
              </div>
            ))}
          <More query={q} />
        </State>
        <WriteForm
          path="/vehicles"
          submit="Add vehicle"
          fields={[
            {
              name: "name",
              label: "Vehicle name",
              required: true,
              maxLength: 120,
            },
            {
              name: "regNumber",
              label: "Registration number",
              required: true,
              maxLength: 40,
            },
          ]}
          body={(d) => ({
            name: text(d, "name"),
            regNumber: text(d, "regNumber"),
          })}
        />
      </div>
      {edit && (
        <Modal title="Edit vehicle" onClose={() => setEdit(null)}>
          <WriteForm
            method="PATCH"
            path={`/vehicles/${edit.id}`}
            fields={[
              {
                name: "name",
                label: "Name",
                required: true,
                value: edit.name,
                maxLength: 120,
              },
              {
                name: "regNumber",
                label: "Registration",
                required: true,
                value: edit.regNumber,
                maxLength: 40,
              },
            ]}
            body={(d) => ({
              name: text(d, "name"),
              regNumber: text(d, "regNumber"),
            })}
            onDone={() => setEdit(null)}
          />
        </Modal>
      )}
    </Card>
  );
}
