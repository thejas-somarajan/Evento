"use client";
import Link from "next/link";
import clsx from "clsx";
import { LeafLoader } from "@/components/LeafLoader";
import { CategoryIcon } from "@/components/Atmosphere";
import { AccountSearch } from "@/components/AccountFilters";
import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  pendingMessage,
  successMessage,
  useOperation,
} from "@/components/Feedback";
import {
  Button,
  Card,
  Empty,
  ErrorBox,
  Field,
  Input,
  Modal,
  PasswordInput,
  Select,
  StatusBadge,
  Stat,
  Textarea,
  TypeBadge,
  NotAllowed,
} from "@/components/ui";
import { ApiError, errorText } from "@/lib/api/client";
import { usePermission } from "@/components/AccessContext";
import { canRequest } from "@/lib/permissions";
import { useMe, useWrite } from "@/lib/api/hooks";
import type {
  BookingSummary,
  CalendarData,
  WorkerBooking,
} from "@/lib/api/types";
import { fmtDate, fmtRange } from "@/lib/time";
import { cap, inr } from "@/lib/format";
export function Failure({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => unknown;
}) {
  return (
    <div className="space-y-2 p-4">
      <ErrorBox>{errorText(error)}</ErrorBox>
      {error instanceof ApiError &&
        error.shortages?.map((row) => (
          <div
            key={row.stockItemId}
            className="rounded-lg border border-danger/20 bg-white p-3 text-sm"
          >
            <p className="font-semibold">
              {row.name}: need {row.requestedQuantity}, {row.availableQuantity}{" "}
              available · short {row.shortageQuantity}
            </p>
            {row.holders?.map((h) => (
              <p key={h.bookingId} className="text-xs text-muted">
                {h.title} holds {h.qty}
              </p>
            ))}
          </div>
        ))}
      {retry && (
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Loading({ fullscreen }: { fullscreen?: boolean }) {
  if (fullscreen) return <Splash />;
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-muted"
    >
      <LeafLoader className="size-14" />
      <span className="font-semibold animate-pulse motion-reduce:animate-none">
        Loading…
      </span>
    </div>
  );
}
const WORDMARK = "Golden Leaf";
/** Full-screen branded splash shown while the session loads. */
function Splash() {
  return (
    <div
      role="status"
      className="splash flex min-h-dvh flex-col items-center justify-center px-4"
    >
      <div className="splash-mark relative grid place-items-center">
        <LeafLoader className="relative size-28" />
      </div>
      <p
        className="splash-word mt-6 text-3xl font-bold tracking-tight"
        aria-label={WORDMARK}
      >
        {[...WORDMARK].map((char, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="splash-letter"
            style={{ animationDelay: `${250 + i * 55}ms` }}
          >
            {char === " " ? "\u00a0" : char}
          </span>
        ))}
      </p>
      <p className="splash-tagline mt-2 max-w-[28ch] text-balance text-center text-sm font-medium text-muted">
        Bookings, stock, staff and accounts in one place
      </p>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
export function State({
  query,
  children,
}: {
  query: {
    accessDenied?: boolean;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  children: ReactNode;
}) {
  if (query.accessDenied) return <NotAllowed />;
  if (query.isPending) return <Loading />;
  if (query.isError)
    return <Failure error={query.error} retry={() => query.refetch()} />;
  return <>{children}</>;
}
export function More({
  query,
}: {
  query: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
    isFetchNextPageError?: boolean;
    error?: unknown;
  };
}) {
  return (
    <>
      {query.isFetchNextPageError && <Failure error={query.error} />}
      {query.hasNextPage && (
        <div className="p-3 text-center">
          <Button
            variant="secondary"
            loading={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            Load more
          </Button>
        </div>
      )}
    </>
  );
}
export function BookingCards({
  bookings,
  worker = false,
  compact = false,
}: {
  bookings: (
    BookingSummary | CalendarData["bookings"][number] | WorkerBooking
  )[];
  worker?: boolean;
  compact?: boolean;
}) {
  return bookings.length ? (
    <div className={compact ? "space-y-2 p-3" : "grid gap-3 sm:grid-cols-2"}>
      {bookings.map((b) => (
        <Link
          key={b.id}
          href={`/${worker ? "assignment" : "bookings"}/${b.id}`}
          className={
            compact
              ? "flex items-center gap-3 rounded-2xl bg-paper/70 px-4 py-3 hover:bg-brand-soft/60"
              : `block rounded-2xl border border-line border-l-[3px] bg-white p-4 shadow-card hover:border-brand ${b.type === "rental" ? "border-l-rental" : "border-l-brand"}`
          }
        >
          {compact && (
            <CategoryIcon
              icon={CalendarClock}
              tone={b.type === "rental" ? "mint" : "violet"}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex gap-2">
              <TypeBadge type={b.type} />
              <StatusBadge status={b.status} />
            </div>
            <h2 className="font-semibold break-words">{b.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {fmtDate(b.startAt)} · {fmtRange(b.startAt, b.endAt)}
            </p>
            <p className="text-sm text-muted">{b.venueName}</p>
          </div>
          {compact && (
            <ChevronRight size={20} className="shrink-0 text-faint" />
          )}
        </Link>
      ))}
    </div>
  ) : (
    <Empty>No bookings to show.</Empty>
  );
}
export const labels: Record<string, string> = {
  rental: "Rental",
  event_management: "Event management",
  event_advance: "Event advance",
  damage_payment: "Damage payment",
  petrol: "Petrol",
  event_expense: "Event expense",
  purchase: "Purchase",
  salary: "Salary",
  temp_wage: "Temp wage",
  staff_advance: "Staff advance",
  temp_expense: "Event cash settlement",
  other: "Other",
};
export const label = (s: string) => labels[s] || cap(s);
export function Totals({
  value,
}: {
  value?: { incomePaise: number; expensePaise: number; netPaise: number };
}) {
  if (!value) return null;
  return (
    <div className="grid gap-2 min-[540px]:grid-cols-3">
      <Stat icon={TrendingUp} label="Income" value={inr(value.incomePaise)} />
      <Stat
        icon={TrendingDown}
        label="Expenses"
        value={inr(value.expensePaise)}
      />
      <Stat
        icon={Wallet}
        label="Net"
        value={inr(value.netPaise)}
        tone={value.netPaise < 0 ? "danger" : "ok"}
      />
    </div>
  );
}
export type FormField = {
  name: string;
  label: string;
  type?:
    | "text"
    | "number"
    | "date"
    | "month"
    | "password"
    | "tel"
    | "email"
    | "url"
    | "time"
    | "datetime-local"
    | "textarea"
    | "select"
    | "checkbox";
  required?: boolean;
  options?: { value: string; label: string }[];
  value?: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  minLength?: number;
  maxLength?: number;
  hint?: string;
};
export function FormFields({ fields }: { fields: FormField[] }) {
  return (
    <>
      {fields.map((f) => (
        <Field key={f.name} label={f.label} hint={f.hint}>
          {f.type === "select" ? (
            <Select
              name={f.name}
              defaultValue={String(f.value ?? "")}
              required={f.required}
            >
              {!f.required && <option value="">None</option>}
              {f.required && (
                <option value="" disabled>
                  Choose…
                </option>
              )}
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          ) : f.type === "textarea" ? (
            <Textarea
              name={f.name}
              defaultValue={String(f.value ?? "")}
              required={f.required}
              maxLength={f.maxLength}
              rows={3}
            />
          ) : f.type === "checkbox" ? (
            <input
              type="checkbox"
              name={f.name}
              defaultChecked={!!f.value}
              className="size-5 accent-brand"
            />
          ) : f.type === "password" ? (
            <PasswordInput
              label={f.label}
              name={f.name}
              defaultValue={String(f.value ?? "")}
              required={f.required}
              minLength={f.minLength}
              maxLength={f.maxLength}
              autoComplete="new-password"
            />
          ) : (
            <Input
              name={f.name}
              type={f.type || "text"}
              defaultValue={String(f.value ?? "")}
              required={f.required}
              min={f.min}
              max={f.max}
              step={f.step}
              minLength={f.minLength}
              maxLength={f.maxLength}
            />
          )}
        </Field>
      ))}
    </>
  );
}
export function Form({
  children,
  submit = "Save",
  onSubmit,
  disabled = false,
  submitDisabled = false,
  confirmation,
  permission,
}: {
  children: ReactNode;
  submit?: string;
  onSubmit: (data: FormData) => Promise<unknown>;
  disabled?: boolean;
  submitDisabled?: boolean;
  permission?: string;
  confirmation?: { title: string; body: string; confirmLabel: string };
}) {
  const allowed = usePermission(permission);
  const operation = useOperation();
  const [error, setError] = useState<unknown>(null);
  const [review, setReview] = useState<FormData | null>(null);
  async function save(data: FormData) {
    if (operation.isRunning()) return;
    setError(null);
    try {
      await operation.run(() => onSubmit(data), successMessage(submit));
      setReview(null);
    } catch (error) {
      setReview(null);
      setError(error);
    }
  }
  if (!allowed) return null;
  return (
    <>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (operation.isRunning() || review) return;
          const data = new FormData(e.currentTarget);
          if (confirmation) setReview(data);
          else void save(data);
        }}
      >
        <fieldset
          disabled={operation.pending || disabled || !!review}
          className="space-y-3"
        >
          {children}
        </fieldset>
        {error != null && <Failure error={error} />}
        <Button
          type="submit"
          disabled={disabled || submitDisabled || !!review}
          loading={operation.pending}
          loadingText={pendingMessage(submit)}
        >
          {submit}
        </Button>
      </form>
      {confirmation && review && (
        <Modal
          title={confirmation.title}
          onClose={() => {
            if (!operation.isRunning()) setReview(null);
          }}
        >
          <p className="mb-4 text-sm text-muted">{confirmation.body}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              disabled={operation.pending}
              onClick={() => setReview(null)}
            >
              Cancel
            </Button>
            <Button
              loading={operation.pending}
              onClick={() => {
                void save(review);
              }}
            >
              {confirmation.confirmLabel}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function WriteForm({
  method = "POST",
  path,
  fields,
  body,
  onDone,
  submit,
  children,
}: {
  method?: string;
  path: string;
  fields: FormField[];
  body: (data: FormData) => unknown;
  onDone?: () => void;
  submit?: string;
  children?: ReactNode;
}) {
  const action = useWrite();
  const me = useMe();
  if (!canRequest(me, method, path)) return null;
  return (
    <Form
      submit={submit}
      disabled={action.pending}
      onSubmit={async (data) => {
        await action.write(method, path, body(data));
        onDone?.();
      }}
    >
      <FormFields fields={fields} />
      {children}
    </Form>
  );
}
export const text = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
export const num = (data: FormData, key: string) => Number(data.get(key));
export function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== "" && v !== undefined),
  ) as T;
}
export function Search({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return <AccountSearch label="Search" value={value} onChange={onChange} />;
}
export function Action({
  method = "POST",
  path,
  body,
  children,
  danger = false,
  onDone,
}: {
  method?: string;
  path: string;
  body?: unknown;
  children: ReactNode;
  danger?: boolean;
  onDone?: () => void;
}) {
  const a = useWrite();
  const me = useMe();
  if (!canRequest(me, method, path, body)) return null;
  return (
    <span className="inline-block">
      <Button
        variant={danger ? "danger" : "secondary"}
        loading={a.pending}
        onClick={() => {
          if (danger && !window.confirm("Confirm this action?")) return;
          return a.act(method, path, body, onDone);
        }}
      >
        {children}
      </Button>
      {a.error != null && <Failure error={a.error} />}
    </span>
  );
}
