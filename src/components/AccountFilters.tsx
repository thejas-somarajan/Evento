"use client";

import { Search, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { lastMonths } from "@/lib/services/reports";
import { useDb, useMe } from "@/lib/store";
import { istYmd, monthKey, monthLabel, validMonth } from "@/lib/time";
import { ledgerForUser } from "@/lib/serializers";
import { can, canViewSalary } from "@/lib/policy";

export function AccountSearch({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input type="search" className="pl-9" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
      </div>
      {value && <Button variant="ghost" className="px-2" aria-label="Clear search" onClick={() => onChange("")}><X size={18} /></Button>}
    </div>
  );
}

export function AccountsMonth({ value, onChange, label, allowAll }: {
  value: string; onChange: (value: string) => void; label: string; allowAll?: boolean;
}) {
  const db = useDb();
  const me = useMe()!;
  const current = monthKey(istYmd());
  const salaried = db.users.filter((user) => canViewSalary(db, me, user));
  const salaryIds = new Set(salaried.map((user) => user.id));
  const tempIds = new Set(can(db, me, "pay.temp") ? db.users.filter((user) => user.workerType === "temporary").map((user) => user.id) : []);
  const linked = db.ledger.filter((entry) => {
    if (entry.voidedAt) return false;
    if (entry.bookingId) return true;
    if (!entry.staffUserId) return false;
    return (salaryIds.has(entry.staffUserId) && (entry.category === "Salary" || entry.category === "Advance")) ||
      (tempIds.has(entry.staffUserId) && (entry.category === "Temp wage" || entry.category === "Advance"));
  });
  const months = [...new Set([
    ...lastMonths(current, 6), value,
    ...[...ledgerForUser(db, me), ...linked].flatMap((entry) => [monthKey(entry.entryDate), entry.payrollMonth ?? ""]),
    ...db.bookings.flatMap((booking) => [monthKey(istYmd(booking.startAt)), monthKey(istYmd(booking.endAt))]),
    ...salaried.flatMap((user) => (user.salaryRateChanges ?? []).map((change) => change.effectiveMonth)),
  ].filter(validMonth))].sort().reverse();
  return (
    <Select aria-label={label} className="w-auto max-w-full" value={value} onValueChange={(value) => onChange(value)}>
      {allowAll && <option value="">All months</option>}
      {months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
    </Select>
  );
}
