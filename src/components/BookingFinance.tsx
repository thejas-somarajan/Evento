import { inr } from "@/lib/format";

export type FinanceTotals = { income: number; expense: number; net: number };

export function sumBookingFinance(rows: FinanceTotals[]): FinanceTotals {
  return rows.reduce((total, row) => ({
    income: total.income + row.income, expense: total.expense + row.expense, net: total.net + row.net,
  }), { income: 0, expense: 0, net: 0 });
}

export function BookingAmounts({ income, expense, net }: FinanceTotals) {
  return (
    <dl className="tnum grid grid-cols-3 gap-2 text-xs text-muted">
      <div><dt>Income</dt><dd className="break-words text-sm font-bold text-ok">{inr(income)}</dd></div>
      <div><dt>Expenses</dt><dd className="break-words text-sm font-bold text-danger">{inr(expense)}</dd></div>
      <div><dt>Net</dt><dd className={`break-words text-sm font-bold ${net < 0 ? "text-danger" : "text-ink"}`}>{inr(net)}</dd></div>
    </dl>
  );
}
