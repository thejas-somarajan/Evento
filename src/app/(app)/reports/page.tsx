"use client";
import { TrendingDown, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Card, Empty, NotAllowed, PageTitle, Select, Stat } from "@/components/ui";
import { inr } from "@/lib/format";
import { can } from "@/lib/policy";
import { staffPay, tempPay } from "@/lib/services/ledger";
import { attendanceByPerson, bookingProfit, byCategory, damageHistory, lastMonths, monthlyFinance, petrolByVehicle, utilisation } from "@/lib/services/reports";
import { useDb, useMe } from "@/lib/store";
import { fmtDateShort, istYmd, monthKey, monthLabel } from "@/lib/time";

const INCOME = "#5b4fe8", EXPENSE = "#ee8a3c";
const Th = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => <th className={`px-3 py-2 font-semibold first:pl-4 last:pr-4 ${right ? "text-right" : ""}`}>{children}</th>;
const Td = ({ children, right, bold }: { children?: React.ReactNode; right?: boolean; bold?: boolean }) => <td className={`px-3 py-2 first:pl-4 last:pr-4 ${right ? "tnum text-right" : ""} ${bold ? "font-bold" : ""}`}>{children}</td>;
const Table = ({ min = 300, head, children }: { min?: number; head: React.ReactNode; children: React.ReactNode }) => (
  <div className="overflow-x-auto"><table className="w-full text-sm" style={{ minWidth: min }}><thead className="border-b border-line text-left text-xs text-muted"><tr>{head}</tr></thead><tbody className="divide-y divide-line">{children}</tbody></table></div>
);
const compact = (paise: number) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(paise / 100)}`;

function FinanceChart({ data }: { data: ReturnType<typeof monthlyFinance> }) {
  const [hover, setHover] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const step = 10 ** Math.floor(Math.log10(max)) * (max / 10 ** Math.floor(Math.log10(max)) > 5 ? 2 : 1);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return (
    <Card title="Income vs expense by month" action={<Button variant="ghost" onClick={() => setAsTable((t) => !t)}>{asTable ? "Show chart" : "Show table"}</Button>}>
      {asTable ? (
        <Table head={<><Th>Month</Th><Th right>Income</Th><Th right>Expense</Th><Th right>Profit</Th></>}>
          {data.map((d) => <tr key={d.month}><Td>{monthLabel(d.month)}</Td><Td right>{inr(d.income)}</Td><Td right>{inr(d.expense)}</Td><Td right bold>{inr(d.profit)}</Td></tr>)}
        </Table>
      ) : (
        <div className="p-4">
          <div className="mb-3 flex gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: INCOME }} />Income</span>
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: EXPENSE }} />Expense</span>
          </div>
          <div className="relative h-56 pl-12">
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 flex items-center" style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
                <span className="tnum w-11 pr-1.5 text-right text-xs text-muted">{compact(t)}</span><span className="h-px flex-1 bg-line" />
              </div>
            ))}
            <div className="relative flex h-full items-end justify-around gap-1">
              {data.map((d) => {
                const on = hover === d.month;
                return (
                  <div key={d.month} tabIndex={0} role="img" aria-label={`${monthLabel(d.month)}: income ${inr(d.income)}, expense ${inr(d.expense)}, profit ${inr(d.profit)}`}
                    onMouseEnter={() => setHover(d.month)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(d.month)} onBlur={() => setHover(null)} onClick={() => setHover(on ? null : d.month)}
                    className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-0.5 outline-none">
                    <div className="w-full max-w-5 rounded-t" style={{ height: `${(d.income / top) * 100}%`, background: INCOME }} />
                    <div className="w-full max-w-5 rounded-t" style={{ height: `${(d.expense / top) * 100}%`, background: EXPENSE }} />
                    {on && (
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-40 -translate-x-1/2 rounded-lg bg-ink p-2 text-xs text-white shadow-lg">
                        <div className="font-bold">{monthLabel(d.month)}</div>
                        <div className="tnum flex justify-between"><span>Income</span><span>{inr(d.income)}</span></div>
                        <div className="tnum flex justify-between"><span>Expense</span><span>{inr(d.expense)}</span></div>
                        <div className="tnum flex justify-between border-t border-white/20 pt-0.5 font-bold"><span>Profit</span><span>{inr(d.profit)}</span></div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-1.5 flex justify-around gap-1 pl-12">{data.map((d) => <span key={d.month} className="min-w-0 flex-1 truncate text-center text-xs text-muted">{monthLabel(d.month).split(" ")[0]}</span>)}</div>
        </div>
      )}
    </Card>
  );
}

export default function ReportsPage() {
  const db = useDb(); const me = useMe()!; const now = useMemo(() => new Date(), []);
  const thisMonth = monthKey(istYmd(now));
  const [month, setMonth] = useState(thisMonth);
  if (!can(db, me, "reports.view")) return <NotAllowed />;
  const months = lastMonths(thisMonth, 6);
  const finance = monthlyFinance(db, months);
  const current = monthlyFinance(db, [month])[0];
  const cats = byCategory(db, month);
  const damage = damageHistory(db);
  const repairs = utilisation(db, now).filter((u) => u.inRepair > 0);
  const att = attendanceByPerson(db, month);
  const salaryStaff = db.users.filter((u) => u.status === "active" && (u.role === "manager" || u.workerType === "permanent"));
  const temps = db.users.filter((u) => u.workerType === "temporary" && u.status !== "pending");
  return (
    <>
      <PageTitle title="Reports" sub="How the business is doing. Only the Owner sees this." action={
        <Select aria-label="Report month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)}>{[...months].reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select>
      } />
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        <Stat icon={TrendingUp} label={`Income, ${monthLabel(month)}`} value={inr(current.income)} /><Stat icon={TrendingDown} label="Expense" value={inr(current.expense)} /><Stat icon={Wallet} label="Profit" value={inr(current.profit)} tone={current.profit < 0 ? "danger" : "ok"} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <FinanceChart data={finance} />
        <Card title={`By category, ${monthLabel(month)}`}>
          {cats.length === 0 ? <Empty>No entries this month.</Empty> : <Table head={<><Th>Category</Th><Th>Type</Th><Th right>Total</Th></>}>{cats.map((c) => <tr key={c.category}><Td>{c.category}</Td><Td>{c.type === "income" ? "Income" : "Expense"}</Td><Td right bold>{inr(c.total)}</Td></tr>)}</Table>}
        </Card>
        <Card className="lg:col-span-2" title="Profit per booking (income minus linked expenses)">
          <Table min={520} head={<><Th>Booking</Th><Th>Date</Th><Th right>Income</Th><Th right>Expenses</Th><Th right>Profit</Th></>}>
            {bookingProfit(db).map((r) => <tr key={r.booking.id}><Td><Link className="font-semibold text-brand underline" href={`/bookings/${r.booking.id}?tab=money`}>{r.booking.title}</Link></Td><Td>{fmtDateShort(r.booking.startAt)}</Td><Td right>{inr(r.income)}</Td><Td right>{inr(r.expense)}</Td><Td right bold>{inr(r.profit)}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Stock utilisation (last 30 days)">
          <Table head={<><Th>Item</Th><Th>Average share out</Th><Th right>%</Th></>}>
            {utilisation(db, now).map((u) => <tr key={u.item.id}><Td>{u.item.name}</Td><Td><div className="h-2 w-full min-w-20 rounded-full bg-line"><div className="h-2 rounded-full" style={{ width: `${u.pct}%`, background: INCOME }} /></div></Td><Td right>{u.pct}%</Td></tr>)}
          </Table>
        </Card>
        <Card title="Damage and missing history">
          {damage.length === 0 ? <Empty>No damage or missing items recorded.</Empty> : <Table head={<><Th>Item</Th><Th>Booking</Th><Th right>Damaged</Th><Th right>Missing</Th></>}>{damage.map((r) => <tr key={r.id}><Td>{r.item.name}</Td><Td>{r.booking.title}<div className="text-xs text-muted">{r.note}</div></Td><Td right>{r.damaged}</Td><Td right>{r.missing}</Td></tr>)}</Table>}
          <div className="border-t border-line px-4 py-2 text-xs font-semibold">In repair now</div>
          {repairs.length === 0 ? <p className="px-4 pb-3 text-sm text-muted">Nothing in repair.</p> : <ul className="px-4 pb-3 text-sm">{repairs.map((r) => <li key={r.item.id}><Link className="inline-flex min-h-11 items-center text-brand underline" href={`/stock/${r.item.id}`}>{r.item.name}</Link>: <span className="tnum">{r.inRepair}</span></li>)}</ul>}
        </Card>
        <Card title={`Attendance, ${monthLabel(month)}`}>
          {att.length === 0 ? <Empty>No attendance this month.</Empty> : <Table head={<><Th>Person</Th><Th right>Days</Th><Th right>Hours</Th><Th right>Open</Th></>}>{att.map((a) => <tr key={a.user.id}><Td>{a.user.name}</Td><Td right>{a.days}</Td><Td right>{a.hours}</Td><Td right>{a.open}</Td></tr>)}</Table>}
        </Card>
        <Card title={`Salary paid vs due, ${monthLabel(month)}`}>
          <Table head={<><Th>Staff</Th><Th right>Due</Th><Th right>Paid + advances</Th><Th right>Balance</Th></>}>{salaryStaff.map((u) => { const p = staffPay(db, u, month); return <tr key={u.id}><Td>{u.name}</Td><Td right>{inr(p.salary)}</Td><Td right>{inr(p.paid + p.advances)}</Td><Td right bold>{inr(p.balance)}</Td></tr>; })}</Table>
        </Card>
        <Card title="Temp wages (all time)">
          <Table head={<><Th>Temp</Th><Th right>Wages</Th><Th right>Advances</Th><Th right>Balance</Th></>}>{temps.map((u) => { const p = tempPay(db, u.id); return <tr key={u.id}><Td>{u.name}</Td><Td right>{inr(p.wages)}</Td><Td right>{inr(p.advances)}</Td><Td right bold>{inr(p.balance)}</Td></tr>; })}</Table>
        </Card>
        <Card title={`Petrol per vehicle, ${monthLabel(month)}`}>
          <Table head={<><Th>Vehicle</Th><Th right>Total</Th></>}>{petrolByVehicle(db, month).map((r) => <tr key={r.vehicle.id}><Td>{r.vehicle.regNumber} ({r.vehicle.name})</Td><Td right bold>{inr(r.total)}</Td></tr>)}</Table>
        </Card>
      </div>
    </>
  );
}
