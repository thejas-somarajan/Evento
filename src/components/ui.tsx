"use client";
import clsx from "clsx";
import { usePermission } from "./AccessContext";
import { CircleCheck, LoaderCircle, type LucideIcon, X } from "lucide-react";
import { errorText } from "@/lib/api/client";
import {
  operationLabel,
  pendingMessage,
  successMessage,
  useFeedback,
  useOperation,
} from "@/components/Feedback";
import Link from "next/link";
import { FieldContext } from "./FieldContext";
export { Select } from "./Select";
import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
} from "react";

type Variant =
  "primary" | "secondary" | "soft" | "ghost" | "danger" | "success";
const variants: Record<Variant, string> = {
  primary: "bg-gold text-ink shadow-sm hover:bg-gold-dark",
  success: "bg-ok text-white shadow-sm hover:bg-emerald-800",
  secondary:
    "bg-gold-dark text-ink border border-brand/40 hover:border-brand/60 hover:bg-gold",
  soft: "border border-brand/50 bg-brand-soft text-brand hover:border-brand hover:bg-gold/25",
  ghost: "text-ink hover:bg-black/5",
  danger: "bg-white text-danger border border-danger/30 hover:bg-danger-soft",
};
const base =
  "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none [&>svg]:shrink-0";

export function Button({
  variant = "primary",
  className,
  children,
  onClick,
  disabled,
  loading = false,
  loadingText,
  successText,
  permission,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  loadingText?: ReactNode;
  successText?: string;
  permission?: string;
}) {
  const operation = useOperation();
  const notify = useFeedback();
  const busy = loading || operation.pending;
  const allowed = usePermission(permission);
  if (!allowed) return null;
  return (
    <button
      type="button"
      {...p}
      aria-label={
        p["aria-label"] ||
        (busy ? operationLabel(children) || undefined : undefined)
      }
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      onClick={(event) => {
        if (operation.isRunning() || loading) {
          event.preventDefault();
          return;
        }
        try {
          const result: unknown = onClick?.(event);
          if (
            result &&
            typeof result === "object" &&
            "then" in result &&
            typeof result.then === "function"
          ) {
            void operation
              .run(
                () => Promise.resolve(result),
                successText || successMessage(children),
              )
              .catch(() => {});
          }
        } catch (error) {
          notify("error", errorText(error));
        }
      }}
      className={clsx(base, variants[variant], className)}
    >
      {busy && (
        <LoaderCircle
          size={17}
          data-loading-indicator
          aria-hidden="true"
          className="shrink-0 animate-spin motion-reduce:animate-none"
        />
      )}
      {busy ? loadingText || pendingMessage(children) : children}
    </button>
  );
}
export function LinkButton({
  variant = "primary",
  className,
  children,
  size = "regular",
  permission,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: "regular" | "compact";
  permission?: string;
}) {
  const allowed = usePermission(permission);
  if (!allowed) return null;
  return (
    <Link
      {...props}
      data-ui="button-link"
      className={clsx(
        base,
        variants[variant],
        size === "compact" && "px-3 text-xs",
        className,
      )}
    >
      {children}
    </Link>
  );
}
export function Card({
  className,
  children,
  title,
  action,
  icon: Icon,
  hint,
}: {
  className?: string;
  children: ReactNode;
  title?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  hint?: ReactNode;
}) {
  return (
    <section
      className={clsx(
        "rounded-2xl border border-line bg-card shadow-card",
        className,
      )}
    >
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gold text-ink">
                <Icon size={20} />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold">{title}</h2>
              {hint && <p className="text-xs text-muted">{hint}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
const tones = {
  neutral: "bg-black/5 text-muted",
  brand: "bg-brand-soft text-brand",
  gold: "bg-gold-soft text-brand",
  danger: "bg-danger-soft text-danger",
  ok: "bg-ok-soft text-ok",
  info: "bg-info-soft text-info",
  rental: "bg-rental-soft text-rental",
};
export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
export const StatusBadge = ({ status }: { status: string }) => {
  const tone =
    (
      {
        tentative: "gold",
        confirmed: "brand",
        completed: "neutral",
        cancelled: "danger",
        pending: "gold",
        dispatched: "info",
        returned: "ok",
        active: "ok",
        inactive: "neutral",
        approved: "ok",
        rejected: "danger",
        available: "ok",
        repair: "gold",
        retired: "neutral",
      } as const
    )[status] ?? "neutral";
  return (
    <Badge tone={tone}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );
};
export const TypeBadge = ({ type }: { type: string }) => (
  <Badge tone={type === "event" ? "brand" : "rental"}>
    {type === "event" ? "Event" : "Rental"}
  </Badge>
);

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <FieldContext.Provider
      value={{
        labelId: `${id}-label`,
        hintId: hint ? `${id}-hint` : undefined,
      }}
    >
      <label className={clsx("block", className)}>
        <span id={`${id}-label`} className="mb-1 block text-sm font-semibold">
          {label}
        </span>
        {children}
        {hint && (
          <span id={`${id}-hint`} className="mt-1 block text-xs text-muted">
            {hint}
          </span>
        )}
      </label>
    </FieldContext.Provider>
  );
}
export const inputCls =
  "min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-paper";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} className={clsx(inputCls, p.className)} />
);
export function PasswordInput({
  label = "Password",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = label
    .toLowerCase()
    .replace(/^choose a /, "")
    .replace(/^confirm new password$/, "password confirmation");
  return (
    <span className="relative block">
      <Input
        {...props}
        aria-label={props["aria-label"] || label}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={clsx("pr-20", props.className)}
      />
      <button
        type="button"
        aria-label={`${visible ? "Hide" : "Show"} ${toggleLabel}`}
        aria-pressed={visible}
        onClick={() => setVisible((value) => !value)}
        className="absolute inset-y-0 right-1 min-h-11 rounded-lg px-3 text-sm font-semibold text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
        disabled={props.disabled}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
export const Textarea = (
  p: React.TextareaHTMLAttributes<HTMLTextAreaElement>,
) => <textarea {...p} className={clsx(inputCls, "py-2", p.className)} />;

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={clsx(
          "flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white sm:rounded-2xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
      >
        <header className="flex items-center justify-between border-b border-line py-2 pl-4 pr-2">
          <h2 className="font-bold">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X size={23} />
          </button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; icon?: LucideIcon; count?: number }[];
  active: T;
  onChange: (t: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-label={t.label}
          aria-description={
            t.count !== undefined ? `${t.count} items` : undefined
          }
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={clsx(
            "flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors",
            active === t.id
              ? "bg-gold text-ink shadow-sm"
              : "bg-white text-muted ring-1 ring-line hover:text-ink",
          )}
        >
          {t.icon && <t.icon size={19} />}
          {t.label}
          {t.count !== undefined && t.count > 0 && (
            <span
              className={clsx(
                "tnum rounded-full px-1.5 text-xs",
                active === t.id ? "bg-white/20" : "bg-paper",
              )}
            >
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export const Empty = ({
  children,
  icon: Icon = CircleCheck,
}: {
  children: ReactNode;
  icon?: LucideIcon;
}) => (
  <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
    <span className="flex size-10 items-center justify-center rounded-full bg-paper text-faint">
      <Icon size={24} />
    </span>
    <p className="text-sm text-muted">{children}</p>
  </div>
);
export const PageTitle = ({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
    </div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
);
export function Stat({
  label,
  value,
  sub,
  tone,
  icon: Icon,
  href,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "danger" | "ok";
  icon?: LucideIcon;
  href?: string;
}) {
  const body = (
    <div
      className={clsx(
        "flex h-full items-start gap-3 rounded-2xl border border-line bg-card p-4 shadow-card",
        href && "transition-shadow hover:shadow-md",
      )}
    >
      {Icon && (
        <span
          className={clsx(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            tone === "danger"
              ? "bg-danger-soft text-danger"
              : tone === "ok"
                ? "bg-ok-soft text-ok"
                : "bg-brand-soft text-brand",
          )}
        >
          <Icon size={24} />
        </span>
      )}
      <div className="min-w-0">
        <div className="text-xs font-semibold text-muted">{label}</div>
        <div
          className={clsx(
            "tnum mt-0.5 text-2xl font-extrabold",
            tone === "danger" && "text-danger",
            tone === "ok" && "text-ok",
          )}
        >
          {value}
        </div>
        {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}
export const Avatar = ({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md";
}) => {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={clsx(
        "flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand",
        size === "sm" ? "size-8 text-xs" : "size-10 text-sm",
      )}
    >
      {initials}
    </span>
  );
};
export const ErrorBox = ({ children }: { children: ReactNode }) =>
  children ? (
    <div
      role="alert"
      className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger"
    >
      {children}
    </div>
  ) : null;

export const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-line">{children}</ul>
);
export const NotAllowed = () => (
  <div className="mx-auto mt-16 max-w-sm text-center">
    <h1 className="text-lg font-bold">
      You don&apos;t have access to this page
    </h1>
    <p className="mt-1 text-sm text-muted">
      Ask the owner or a manager if you need access.
    </p>
    <LinkButton href="/" variant="secondary" className="mt-4">
      Go to home
    </LinkButton>
  </div>
);

export function ConfirmModal({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
  reasonLabel,
  error,
}: {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
  reasonLabel?: string;
  error?: string;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-3">
        {body && <div className="text-sm text-muted">{body}</div>}
        {reasonLabel && (
          <Field label={reasonLabel}>
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Keep as is
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            onClick={() => onConfirm(reason)}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Where a booking stands, in the words of D6. */
export function Steps({ status }: { status: string }) {
  const steps = ["Tentative", "Confirmed", "Completed"];
  const at = steps.findIndex((s) => s.toLowerCase() === status);
  return (
    <ol className="grid grid-cols-3" aria-label={`Booking status: ${status}`}>
      {steps.map((s, i) => {
        const done = i <= at;
        return (
          <li
            key={s}
            className="relative flex flex-col items-center gap-1 text-center"
            aria-current={i === at ? "step" : undefined}
          >
            {i > 0 && (
              <span
                className={clsx(
                  "absolute right-1/2 top-3.5 h-1 w-full -translate-y-1/2 rounded",
                  done ? "bg-gold" : "bg-line",
                )}
              />
            )}
            <span
              className={clsx(
                "tnum relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-bold",
                done
                  ? "bg-gold text-ink"
                  : "bg-paper text-muted ring-1 ring-line",
              )}
            >
              {i + 1}
            </span>
            <span
              className={clsx(
                "text-xs font-semibold",
                i === at ? "text-ink" : "text-muted",
              )}
            >
              {s}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
