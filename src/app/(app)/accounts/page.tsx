"use client";
import { Car, Receipt, TrendingDown, TrendingUp, UserRound, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { LedgerEntryActions, LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Select, Stat, Tabs, useAction } from "@/components/ui";
import { inr, toPaise } from "@/lib/format";
import { categoryLabel, ledgerCategories } from "@/lib/ledgerCategories";
import { can } from "@/lib/policy";
import { ledgerForUser } from "@/lib/serializers";
import { saveVehicle, staffPay, tempPay } from "@/lib/services/ledger";
import { lastMonths } from "@/lib/services/reports";
import { setSalary } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { istYmd, monthKey, monthLabel } from "@/lib/time";
import type { LedgerType, User } from "@/lib/types";

type Tab = "ledger" | "salary" | "temps" | "vehicles";

export default function AccountsPage() {
  const db = useDb(); const me = useMe()!;
  const owner = can(db, me, "ledger.viewAll");
  const [tab, setTab] = useState<Tab>("ledger");
  const [add, setAdd] = useState<LedgerType | null>(null);
  if (!can(db, me, "ledger.expense")) return <NotAllowed />;
  const tabs: { id: Tab; label: string; icon: typeof Receipt }[] = [
    { id: "ledger", label: owner ? "Ledger" : "My entries", icon: Receipt },
    ...(owner ? [{ id: "salary" as Tab, label: "Salary", icon: Users }] : []),
    { id: "temps", label: "Temp payments", icon: UserRound }, { id: "vehicles", label: "Vehicles", icon: Car },
  ];
  return (
    <>
      <PageTitle title={owner ? "Accounts" : "Entries"} sub={owner ? "All income and expenses." : "Entries you created, and temp payments."} action={<LedgerEntryActions onAdd={setAdd} />} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div className="mt-4">
        {tab === "ledger" && <LedgerTab />}
        {tab === "salary" && owner && <SalaryTab />}
        {tab === "temps" && <TempsTab />}
        {tab === "vehicles" && <VehiclesTab />}
      </div>
      {add && <LedgerFormModal type={add} onClose={() => setAdd(null)} />}
    </>
  );
}

function LedgerTab() {
  const db = useDb(); const me = useMe()!; const owner = can(db, me, "reports.view");
  const thisMonth = monthKey(istYmd());
  const [month, setMonth] = useState(owner ? thisMonth : ""); const [cat, setCat] = useState("");
  const [type, setType] = useState<LedgerType | "all">("all");
  const months = lastMonths(thisMonth, 6).reverse();
  const monthEntries = ledgerForUser(db, me).filter((entry) => !month || entry.entryDate.startsWith(month));
  const entries = monthEntries.filter((entry) => (type === "all" || entry.type === type) && (!cat || entry.category === cat));
  const live = monthEntries.filter((e) => !e.voidedAt);
  const income = live.filter((e) => e.type === "income").reduce((n, e) => n + e.amountPaise, 0);
  const expense = live.filter((e) => e.type === "expense").reduce((n, e) => n + e.amountPaise, 0);
  const cats = type === "all" ? [...ledgerCategories.income, ...ledgerCategories.expense] : ledgerCategories[type];
  return (
    <div className="space-y-4">
      {owner && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          <Stat icon={TrendingUp} label="Income" value={inr(income)} /><Stat icon={TrendingDown} label="Expenses" value={inr(expense)} /><Stat icon={Wallet} label="Net" value={inr(income - expense)} tone={income - expense < 0 ? "danger" : "ok"} />
        </div>
      )}
      <Card title="Entries" action={
        <div className="flex flex-wrap gap-2">
          <Select aria-label="Month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">All months</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select>
          <Select aria-label="Category" className="w-auto max-w-full" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}</Select>
        </div>
      }>
        <div role="group" aria-label="Entry type" className="flex flex-wrap gap-1.5 px-4 pt-3">
          {([["all", "All"], ["income", "Income"], ["expense", "Expenses"]] as const).map(([value, label]) => (
            <Button key={value} variant={type === value ? "primary" : "secondary"} aria-pressed={type === value}
              onClick={() => { setType(value); setCat(""); }}>{label}</Button>
          ))}
        </div>
        <LedgerList entries={entries} />
      </Card>
    </div>
  );
}

function SalaryTab() {
  const db = useDb(); const thisMonth = monthKey(istYmd());
  const [month, setMonth] = useState(thisMonth); const [pay, setPay] = useState<string | null>(null); const [edit, setEdit] = useState<User | null>(null);
  const staff = db.users.filter((u) => u.status === "active" && (u.role === "manager" || u.workerType === "permanent"));
  return (
    <Card title="Salary and payouts" action={<Select aria-label="Month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)}>{lastMonths(thisMonth, 6).reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select>}>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="px-4 py-2 font-semibold">Staff</th><th className="px-2 text-right font-semibold">Salary</th><th className="px-2 text-right font-semibold">Advances</th><th className="px-2 text-right font-semibold">Paid</th><th className="px-2 text-right font-semibold">Balance due</th><th className="px-4" /></tr></thead>
        <tbody className="divide-y divide-line">{staff.map((u) => { const p = staffPay(db, u, month); return (
          <tr key={u.id}><td className="px-4 py-2 font-semibold">{u.name}</td><td className="tnum px-2 text-right"><button type="button" className="min-h-11 underline" onClick={() => setEdit(u)}>{inr(p.salary)}</button></td><td className="tnum px-2 text-right">{inr(p.advances)}</td><td className="tnum px-2 text-right">{inr(p.paid)}</td><td className="tnum px-2 text-right font-bold">{inr(p.balance)}</td>
            <td className="px-4 text-right"><Button variant="secondary" className="whitespace-nowrap" onClick={() => setPay(u.id)}>Record payment</Button></td></tr>
        ); })}</tbody>
      </table></div>
      {pay && <LedgerFormModal staffUserId={pay} categories={["Salary", "Advance"]} onClose={() => setPay(null)} />}
      {edit && <SalaryModal user={edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}
function SalaryModal({ user, onClose }: { user: User; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run); const [v, setV] = useState(String((user.monthlySalaryPaise ?? 0) / 100)); const { error, handle } = useAction();
  return (
    <Modal title={`Monthly salary: ${user.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => setSalary(d, me, user.id, toPaise(v))), onClose); }}>
        <Field label="Amount (₹)"><Input type="number" min={0} value={v} onChange={(e) => setV(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}

function TempsTab() {
  const db = useDb(); const [pay, setPay] = useState<string | null>(null);
  const temps = db.users.filter((u) => u.workerType === "temporary" && u.status !== "pending");
  return (
    <Card title="Temp payments">
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
        <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="px-4 py-2 font-semibold">Temp</th><th className="px-2 text-right font-semibold">Wages</th><th className="px-2 text-right font-semibold">Advances</th><th className="px-2 text-right font-semibold">Balance</th><th className="px-4" /></tr></thead>
        <tbody className="divide-y divide-line">{temps.map((u) => { const p = tempPay(db, u.id); return (
          <tr key={u.id}><td className="px-4 py-2 font-semibold">{u.name}{u.status === "inactive" && <span className="ml-1 text-xs font-normal text-muted">(inactive)</span>}</td><td className="tnum px-2 text-right">{inr(p.wages)}</td><td className="tnum px-2 text-right">{inr(p.advances)}</td><td className="tnum px-2 text-right font-bold">{inr(p.balance)}</td>
            <td className="px-4 text-right">{u.status === "active" && <Button variant="secondary" className="whitespace-nowrap" onClick={() => setPay(u.id)}>Record payment</Button>}</td></tr>
        ); })}</tbody>
      </table></div>
      <p className="border-t border-line px-4 py-2 text-xs text-muted">Balance = wages recorded − advances given. To confirm with the client: see Prototype notes.</p>
      {pay && <LedgerFormModal staffUserId={pay} categories={["Temp wage", "Advance"]} onClose={() => setPay(null)} />}
    </Card>
  );
}

function VehiclesTab() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [name, setName] = useState(""); const [reg, setReg] = useState(""); const { error, handle } = useAction();
  return (
    <Card title="Vehicles">
      {db.vehicles.length === 0 ? <Empty>No vehicles.</Empty> : (
        <Rows>{db.vehicles.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-2 px-4 py-2"><div className="py-1 text-sm"><span className="font-semibold">{v.regNumber}</span> <span className="text-muted">· {v.name}{v.active ? "" : " · retired"}</span></div>
            <Button variant="ghost" onClick={() => run((d) => saveVehicle(d, me, { ...v, active: !v.active }))}>{v.active ? "Retire" : "Restore"}</Button></li>
        ))}</Rows>
      )}
      <form className="grid gap-2 border-t border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); handle(run((d) => saveVehicle(d, me, { name, regNumber: reg })), () => { setName(""); setReg(""); }); }}>
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Registration"><Input value={reg} onChange={(e) => setReg(e.target.value)} /></Field>
        <Button type="submit" variant="secondary">Add vehicle</Button>
        {error && <div className="sm:col-span-3"><ErrorBox>{error}</ErrorBox></div>}
      </form>
    </Card>
  );
}
