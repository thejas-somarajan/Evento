"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { inr } from "@/lib/format";
import type { Schema } from "@/lib/api/types";
import { monthLabel } from "@/lib/time";

const INCOME = "var(--color-chart-primary)",
  EXPENSE = "var(--color-chart-secondary)";
const compact = (paise: number) =>
  paise < 10000
    ? inr(paise)
    : `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(paise / 100)}`;

export function FinanceChart({
  data,
}: {
  data: (Schema<"MoneyTotals"> & { month: string })[];
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(
    1,
    ...data.flatMap((d) => [d.incomePaise, d.expensePaise]),
  );
  const step =
    10 ** Math.floor(Math.log10(max)) *
    (max / 10 ** Math.floor(Math.log10(max)) > 5 ? 2 : 1);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from(
    { length: Math.round(top / step) + 1 },
    (_, i) => i * step,
  );
  return (
    <Card
      title="Income and expenses by month"
      action={
        <Button variant="ghost" onClick={() => setAsTable((t) => !t)}>
          {asTable ? "Show chart" : "Show table"}
        </Button>
      }
    >
      {asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>
                {["Month", "Income", "Expenses", "Net"].map((label) => (
                  <th key={label} scope="col" className="px-3 py-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((d) => (
                <tr key={d.month}>
                  {[
                    monthLabel(d.month),
                    inr(d.incomePaise),
                    inr(d.expensePaise),
                    inr(d.netPaise),
                  ].map((value, i) => (
                    <td key={i} className="tnum px-3 py-2">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4">
          <div className="mb-3 flex gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <i
                className="size-2.5 rounded-sm"
                style={{ background: INCOME }}
              />
              Income
            </span>
            <span className="flex items-center gap-1.5">
              <i
                className="size-2.5 rounded-sm"
                style={{ background: EXPENSE }}
              />
              Expense
            </span>
          </div>
          <div className="relative h-56 pl-12">
            {ticks.map((t) => (
              <div
                key={t}
                className="absolute inset-x-0 flex items-center"
                style={{
                  bottom: `${(t / top) * 100}%`,
                  transform: "translateY(50%)",
                }}
              >
                <span className="tnum w-11 pr-1.5 text-right text-xs text-muted">
                  {compact(t)}
                </span>
                <span className="h-px flex-1 bg-line" />
              </div>
            ))}
            <div className="relative flex h-full items-end justify-around gap-1">
              {data.map((d, index) => {
                const on = hover === d.month;
                const position =
                  index === 0
                    ? "left-0"
                    : index === data.length - 1
                      ? "right-0"
                      : "left-1/2 -translate-x-1/2";
                return (
                  <div
                    key={d.month}
                    tabIndex={0}
                    role="img"
                    aria-label={`${monthLabel(d.month)}: income ${inr(d.incomePaise)}, expense ${inr(d.expensePaise)}, profit ${inr(d.netPaise)}`}
                    onMouseEnter={() => setHover(d.month)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(d.month)}
                    onBlur={() => setHover(null)}
                    onClick={() => setHover(on ? null : d.month)}
                    className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-0.5 outline-none"
                  >
                    <div
                      className="w-full max-w-5 rounded-t"
                      style={{
                        height: `${(d.incomePaise / top) * 100}%`,
                        background: INCOME,
                      }}
                    />
                    <div
                      className="w-full max-w-5 rounded-t"
                      style={{
                        height: `${(d.expensePaise / top) * 100}%`,
                        background: EXPENSE,
                      }}
                    />
                    {on && (
                      <div
                        className={`pointer-events-none absolute bottom-full z-10 mb-1 w-36 rounded-lg bg-ink p-2 text-xs text-white shadow-lg ${position}`}
                      >
                        <div className="font-semibold">
                          {monthLabel(d.month)}
                        </div>
                        <div className="tnum flex justify-between">
                          <span>Income</span>
                          <span>{inr(d.incomePaise)}</span>
                        </div>
                        <div className="tnum flex justify-between">
                          <span>Expense</span>
                          <span>{inr(d.expensePaise)}</span>
                        </div>
                        <div className="tnum flex justify-between border-t border-white/20 pt-0.5 font-semibold">
                          <span>Profit</span>
                          <span>{inr(d.netPaise)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-1.5 flex justify-around gap-1 pl-12">
            {data.map((d) => (
              <span
                key={d.month}
                className="min-w-0 flex-1 truncate text-center text-xs text-muted"
              >
                {monthLabel(d.month).split(" ")[0]}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
