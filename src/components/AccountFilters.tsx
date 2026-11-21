"use client";
import { Search, X } from "lucide-react";
import { useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import { addMonths, istYmd, monthLabel } from "@/lib/time";
export function AccountSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          size={17}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
        />
        <Input
          type="search"
          className="pl-9"
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {value && (
        <Button
          variant="ghost"
          className="px-2"
          aria-label="Clear search"
          onClick={() => onChange("")}
        >
          <X size={18} />
        </Button>
      )}
    </div>
  );
}
/** The API accepts any YYYY-MM; expand the menu without imposing an arbitrary history limit. */
export function AccountsMonth({
  value,
  onChange,
  label,
  allowAll = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  allowAll?: boolean;
}) {
  const [past, setPast] = useState(24);
  const [future, setFuture] = useState(12);
  const current = istYmd().slice(0, 7);
  const months = [
    ...new Set(
      [
        ...Array.from({ length: past + future + 1 }, (_, i) =>
          addMonths(current, future - i),
        ),
        value,
      ].filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)),
    ),
  ]
    .sort()
    .reverse();
  return (
    <Select
      aria-label={label}
      className="w-auto max-w-full"
      value={value}
      onChange={(e) => {
        const next = e.target.value;
        if (next === "earlier") setPast((n) => n + 24);
        else if (next === "later") setFuture((n) => n + 12);
        else onChange(next);
      }}
    >
      <option value="later">Show later months…</option>
      {allowAll && <option value="">All months</option>}
      {months.map((month) => (
        <option key={month} value={month}>
          {monthLabel(month)}
        </option>
      ))}
      <option value="earlier">Show earlier months…</option>
    </Select>
  );
}
