"use client";
import { accountDisplayName } from "@/lib/branding";
import { AccountsMonth } from "@/components/AccountFilters";
import { useState } from "react";
import {
  Card,
  Empty,
  Field,
  Input,
  NotAllowed,
  PageTitle,
  Select,
} from "@/components/ui";
import { useApi, useMe, usePages } from "@/lib/api/hooks";
import type { Finance, ReportRow } from "@/lib/api/types";
import { inr } from "@/lib/format";
import { istYmd } from "@/lib/time";
import { label, More, State, Totals } from "./common";
import { FinanceBreakdown, Payroll } from "./finance";
export function ReportsPage() {
  const me = useMe();
  const [view, setView] = useState("overview");
  const [month, setMonth] = useState(istYmd().slice(0, 7));
  const [from, setFrom] = useState(istYmd().slice(0, 7) + "-01");
  const [to, setTo] = useState(istYmd());
  if (me?.role !== "owner") return <NotAllowed />;
  return (
    <>
      <PageTitle
        title="Reports"
        sub="How the business is doing. Only the Owner sees this."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Report">
          <Select value={view} onChange={(e) => setView(e.target.value)}>
            {[
              ["overview", "All reports"],
              ["finance", "Finance"],
              ["bookings", "Booking profit"],
              ["utilisation", "Stock utilisation"],
              ["damage", "Damage & missing"],
              ["repair", "Stock in repair"],
              ["attendance", "Staff attendance"],
              ["vehicle-fuel", "Vehicle fuel"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <AccountsMonth label="Report month" value={month} onChange={setMonth} />
      </div>
      {["bookings", "utilisation", "damage", "repair"].includes(view) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="From">
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="To">
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
      )}
      {view === "overview" ? (
        <>
          <FinanceReport month={month} />
          <div className="grid items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            <div className="lg:col-span-2">
              <RowsReport
                view="bookings"
                title="Profit per booking (income minus linked expenses)"
                month={month}
                from={from}
                to={to}
              />
            </div>
            <RowsReport
              view="utilisation"
              title="Stock utilisation"
              month={month}
              from={from}
              to={to}
            />
            <div className="space-y-4">
              <RowsReport
                view="damage"
                title="Damage and missing history"
                month={month}
                from={from}
                to={to}
              />
              <RowsReport
                view="repair"
                title="In repair now"
                month={month}
                from={from}
                to={to}
              />
            </div>
            <RowsReport
              view="attendance"
              title="Staff attendance"
              month={month}
              from={from}
              to={to}
            />
            <Payroll month={month} />
            <Payroll month="" temporary />
            <RowsReport
              view="vehicle-fuel"
              title="Petrol per vehicle"
              month={month}
              from={from}
              to={to}
            />
          </div>
        </>
      ) : view === "finance" ? (
        <FinanceReport month={month} />
      ) : (
        <RowsReport view={view} month={month} from={from} to={to} />
      )}
    </>
  );
}
function FinanceReport({ month }: { month: string }) {
  const q = useApi<Finance>("/reports/finance", { month, trendMonths: 6 });
  return (
    <State query={q}>
      {q.data && (
        <>
          <Totals value={q.data.totals} />
          <FinanceBreakdown value={q.data} />
        </>
      )}
    </State>
  );
}
const columnLabels: Record<string, string> = {
  name: "Name",
  title: "Booking",
  userName: "Staff",
  stockItemName: "Stock item",
  vehicleName: "Vehicle",
  regNumber: "Registration",
  incomePaise: "Income",
  expensePaise: "Expenses",
  netPaise: "Net",
  totalStock: "Total stock",
  inRepair: "In repair",
  utilisationPct: "Utilisation (%)",
  damagedQty: "Damaged",
  missingQty: "Missing",
  qty: "Quantity",
  qtyDelta: "Quantity change",
  reason: "Reason",
  createdAt: "Recorded",
  entryDate: "Entry date",
  amountPaise: "Amount",
  totalPaise: "Total",
  days: "Days",
  attendanceDays: "Attendance days",
  totalHours: "Hours",
  checkInCount: "Check-ins",
  workedMinutes: "Worked minutes",
  booking: "Booking",
  hours: "Hours",
  openCount: "Open check-ins",
  bookingTitle: "Booking",
  staffName: "Staff",
  count: "Count",
};
function cell(key: string, value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (key.endsWith("Paise") && typeof value === "number") return inr(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") {
    if (Array.isArray(value))
      return (
        value
          .map((v) => (typeof v === "string" ? v : ""))
          .filter(Boolean)
          .join(", ") || "—"
      );
    const obj = value as Record<string, unknown>;
    return String(obj.title || obj.name || "—");
  }
  return ["name", "userName", "staffName", "workerName"].includes(key)
    ? accountDisplayName(String(value))
    : String(value);
}
function RowsReport({
  view,
  month,
  from,
  to,
  title = "Report results",
}: {
  title?: string;
  view: string;
  month: string;
  from: string;
  to: string;
}) {
  const stock = ["utilisation", "damage", "repair"].includes(view);
  const path = stock ? "/reports/stock" : `/reports/${view}`;
  const filters = stock
    ? { view, from, to }
    : view === "bookings"
      ? { from, to }
      : { month };
  const q = usePages<ReportRow>(path, filters);
  const rows = q.data?.pages.flatMap((p) => p.data) || [];
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter(
    (k) =>
      !k.endsWith("Id") && k !== "id" && k !== "createdBy" && k !== "updatedAt",
  );
  return (
    <Card title={title}>
      <State query={q}>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  {columns.map((k) => (
                    <th key={k} className="p-3">
                      {columnLabels[k] ||
                        label(k.replace(/([A-Z])/g, " $1").toLowerCase())}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-t border-line">
                    {columns.map((k) => (
                      <td key={k} className="p-3 tnum">
                        {k === "utilisationPct" &&
                        typeof row[k] === "number" ? (
                          <div className="flex items-center gap-2">
                            <span className="h-2 min-w-20 flex-1 rounded-full bg-line">
                              <span
                                className="block h-2 rounded-full bg-ink"
                                style={{
                                  width: `${Math.max(0, Math.min(100, row[k]))}%`,
                                }}
                              />
                            </span>
                            {row[k]}%
                          </div>
                        ) : k === "booking" &&
                          row[k] &&
                          typeof row[k] === "object" &&
                          "id" in row[k] ? (
                          <a
                            className="font-semibold text-brand underline"
                            href={`/bookings/${String(row[k].id)}?tab=money`}
                          >
                            {cell(k, row[k])}
                          </a>
                        ) : (
                          cell(k, row[k])
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No results for this period.</Empty>
        )}
        <More query={q} />
      </State>
    </Card>
  );
}
