"use client";

import { useState } from "react";
import { AccountsMonth } from "@/components/AccountFilters";
import { LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { Button, ErrorBox, Field, Input, Modal, useAction } from "@/components/ui";
import { inr, toPaise } from "@/lib/format";
import { can, canViewSalary } from "@/lib/policy";
import { staffPay, staffPaymentEntries, tempPay } from "@/lib/services/ledger";
import { setSalary } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { istYmd, monthKey } from "@/lib/time";
import type { LedgerCategory } from "@/lib/types";

export function StaffPaymentMetrics({ data }: { data: { label: string; amount: number }[] }) {
  return (
    <dl className="tnum grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:flex sm:flex-wrap sm:gap-x-5">
      {data.map(({ label, amount }) => (
        <div key={label}><dt className="text-xs font-medium text-muted">{label}</dt><dd className="break-words font-bold">{inr(amount)}</dd></div>
      ))}
    </dl>
  );
}

export function salaryMetrics(pay: ReturnType<typeof staffPay>) {
  return [
    { label: "Salary", amount: pay.salary }, { label: "Paid", amount: pay.paid }, { label: "Advances", amount: pay.advances },
    { label: pay.balance < 0 ? "Overpaid" : "Balance due", amount: Math.abs(pay.balance) },
  ];
}

export function tempPayMetrics(pay: ReturnType<typeof tempPay>) {
  return [{ label: "Wages", amount: pay.wages }, { label: "Advances", amount: pay.advances }, { label: "Balance", amount: pay.balance }];
}

export function StaffPaymentDialog({ userId, initialMonth, onClose, allowSalaryEditing = false }: {
  userId: string; initialMonth?: string; onClose: () => void; allowSalaryEditing?: boolean;
}) {
  const db = useDb();
  const me = useMe()!;
  const [month, setMonth] = useState(initialMonth ?? monthKey(istYmd()));
  const [action, setAction] = useState<LedgerCategory | "rate">();
  const user = db.users.find((row) => row.id === userId);
  if (!user || user.status === "pending") return null;
  const temporary = user.role === "worker" && user.workerType === "temporary";
  if (!(temporary ? can(db, me, "pay.temp") : canViewSalary(db, me, user))) return null;
  const maySetRate = allowSalaryEditing && !temporary && can(db, me, "pay.permanent");
  const mayAdvance = temporary || can(db, me, "pay.permanent");
  const period = temporary ? month : month || monthKey(istYmd());
  const data = temporary ? tempPayMetrics(tempPay(db, user.id, period)) : salaryMetrics(staffPay(db, user, period));
  const returnToPayments = () => setAction(undefined);
  if (action === "rate" && maySetRate) return <SalaryRateModal userId={user.id} initialMonth={period} onClose={returnToPayments} />;
  if (action && action !== "rate") return <LedgerFormModal type="expense" staffUserId={user.id}
    payrollPeriod={period} categories={[action]} onClose={returnToPayments} />;

  return (
    <Modal wide title={temporary ? `Temp payments · ${user.name}` : `Salary and payments · ${user.name}`} onClose={onClose}>
      <div className="space-y-4">
        <AccountsMonth label={temporary ? "Payment month" : "Payroll month"} value={period} onChange={setMonth} allowAll={temporary} />
        <StaffPaymentMetrics data={data} />
        <div className="flex flex-wrap gap-2">
          {user.status === "active" && <Button onClick={() => setAction(temporary ? "Temp wage" : "Salary")}>
            {temporary ? "Record wages" : "Record salary payment"}
          </Button>}
          {user.status === "active" && mayAdvance && <Button variant="secondary" onClick={() => setAction("Advance")}>Record advance</Button>}
          {maySetRate && <Button variant="secondary" onClick={() => setAction("rate")}>Set salary rate</Button>}
        </div>
        <div className="rounded-xl border border-line">
          <h3 className="border-b border-line px-4 py-3 text-sm font-bold">{!mayAdvance ? "Salary payment history" : "Payment history"}</h3>
          <LedgerList entries={staffPaymentEntries(db, me, user.id, period)} emptyText="No payments for this period." />
        </div>
      </div>
    </Modal>
  );
}

function SalaryRateModal({ userId, initialMonth, onClose }: { userId: string; initialMonth: string; onClose: () => void }) {
  const db = useDb();
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const user = db.users.find((row) => row.id === userId)!;
  const [month, setMonth] = useState(initialMonth);
  const [amount, setAmount] = useState(String(staffPay(db, user, initialMonth).salary / 100));
  const { error, handle } = useAction();
  return (
    <Modal title={`Set salary rate · ${user.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        handle(run((draft) => setSalary(draft, me, userId, toPaise(amount), month), { requireStorage: true }), onClose);
      }}>
        <Field label="Effective month"><Input required type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></Field>
        <Field label="Monthly salary (₹)"><Input required type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">Save salary rate</Button></div>
      </form>
    </Modal>
  );
}
