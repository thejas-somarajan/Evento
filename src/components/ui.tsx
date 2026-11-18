"use client";
import clsx from "clsx";
import { CircleCheck, type LucideIcon, X } from "lucide-react";
import Link from "next/link";
import { cloneElement, isValidElement, useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Result, Shortage } from "@/lib/types";
import { samplePhoto } from "@/lib/seed";
import { Select, type SelectProps } from "./Select";
export { Select };

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-sm hover:bg-brand-dark",
  success: "bg-ok text-white shadow-sm hover:bg-emerald-800",
  secondary: "bg-white text-ink border border-line hover:bg-paper",
  ghost: "text-ink hover:bg-black/5",
  danger: "bg-white text-danger border border-danger/30 hover:bg-danger-soft",
};
const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none";

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={clsx(base, variants[variant], className)} />;
}
export function LinkButton({ variant = "primary", className, href, children }: { variant?: Variant; className?: string; href: string; children: ReactNode }) {
  return <Link href={href} className={clsx(base, variants[variant], className)}>{children}</Link>;
}
export function Card({ className, children, title, action, icon: Icon, hint }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; icon?: LucideIcon; hint?: ReactNode }) {
  return (
    <section className={clsx("rounded-2xl border border-line bg-card shadow-card", className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"><Icon size={20} /></span>}
            <div className="min-w-0"><h2 className="text-base font-bold">{title}</h2>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
const tones = {
  neutral: "bg-black/5 text-muted", brand: "bg-brand-soft text-brand", gold: "bg-gold-soft text-gold",
  danger: "bg-danger-soft text-danger", ok: "bg-ok-soft text-ok", info: "bg-info-soft text-info", rental: "bg-rental-soft text-rental",
};
export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}
export const StatusBadge = ({ status }: { status: string }) => {
  const tone = ({ tentative: "gold", confirmed: "brand", completed: "neutral", cancelled: "danger", pending: "gold", dispatched: "info", returned: "ok", active: "ok", inactive: "neutral", approved: "ok", rejected: "danger", available: "ok", repair: "gold", retired: "neutral" } as const)[status] ?? "neutral";
  return <Badge tone={tone}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
};
export const TypeBadge = ({ type }: { type: string }) => <Badge tone={type === "event" ? "brand" : "rental"}>{type === "event" ? "Event" : "Rental"}</Badge>;

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const labelId = useId();
  const hintId = useId();
  if (isValidElement<SelectProps>(children) && children.type === Select) {
    return (
      <div className={clsx("block", className)}>
        <label id={labelId} htmlFor={`${labelId}-control`} className="mb-1 block text-sm font-semibold">{label}</label>
        {cloneElement(children, { id: `${labelId}-control`, "aria-labelledby": labelId, "aria-describedby": hint ? hintId : undefined })}
        {hint && <span id={hintId} className="mt-1 block text-xs text-muted">{hint}</span>}
      </div>
    );
  }
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = "min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-paper";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={clsx(inputCls, p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={clsx(inputCls, "py-2", p.className)} />;

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={clsx("flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white sm:rounded-2xl", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <header className="flex items-center justify-between border-b border-line py-2 pl-4 pr-2">
          <h2 className="font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-black/5"><X size={23} /></button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string; icon?: LucideIcon; count?: number }[]; active: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={clsx("flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors", active === t.id ? "bg-brand text-white shadow-sm" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
          {t.icon && <t.icon size={19} />}{t.label}
          {t.count !== undefined && t.count > 0 && <span className={clsx("tnum rounded-full px-1.5 text-xs", active === t.id ? "bg-white/20" : "bg-paper")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const Empty = ({ children, icon: Icon = CircleCheck }: { children: ReactNode; icon?: LucideIcon }) => (
  <div className="flex flex-col items-center gap-2 px-4 py-8 text-center"><span className="flex size-10 items-center justify-center rounded-full bg-paper text-faint"><Icon size={24} /></span><p className="text-sm text-muted">{children}</p></div>
);
export const PageTitle = ({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0"><h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>{sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}</div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
);
export function Stat({ label, value, sub, tone, icon: Icon, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "danger" | "ok"; icon?: LucideIcon; href?: string }) {
  const body = (
    <div className={clsx("flex h-full items-start gap-3 rounded-2xl border border-line bg-card p-4 shadow-card", href && "transition-shadow hover:shadow-md")}>
      {Icon && <span className={clsx("flex size-10 shrink-0 items-center justify-center rounded-xl", tone === "danger" ? "bg-danger-soft text-danger" : tone === "ok" ? "bg-ok-soft text-ok" : "bg-brand-soft text-brand")}><Icon size={24} /></span>}
      <div className="min-w-0">
        <div className="text-xs font-semibold text-muted">{label}</div>
        <div className={clsx("tnum mt-0.5 text-2xl font-extrabold", tone === "danger" && "text-danger", tone === "ok" && "text-ok")}>{value}</div>
        {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
export const Avatar = ({ name, size = "md" }: { name: string; size?: "sm" | "md" }) => {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return <span aria-hidden className={clsx("flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand", size === "sm" ? "size-8 text-xs" : "size-10 text-sm")}>{initials}</span>;
};
export const ErrorBox = ({ children }: { children: ReactNode }) => children ? <div role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{children}</div> : null;

export function ShortageList({ shortages }: { shortages: Shortage[] }) {
  return (
    <ul className="mt-2 space-y-2 text-sm">
      {shortages.map((s) => (
        <li key={s.itemId} className="rounded-lg border border-danger/20 bg-white p-3 text-ink">
          <div className="font-semibold">{s.itemName}: need {s.needed}, {s.free} free</div>
          {s.holders.length > 0 && (
            <ul className="mt-1 text-xs text-muted">
              {s.holders.map((h) => <li key={h.bookingId}><Link className="underline" href={`/bookings/${h.bookingId}`}>{h.title}</Link> is holding {h.qty}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Compresses on the phone before upload (PHOTO-02). Prototype keeps it smaller because photos stay in the browser. */
export async function compressImage(file: File, maxSide = 800): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing unavailable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.6);
  } finally {
    bitmap.close();
  }
}

export function PhotoPicker({ label = "Add photo", value, onChange, sampleLabel = "Bill", multiple, onBusyChange }: {
  label?: string; value: string[]; onChange: (v: string[]) => void; sampleLabel?: string; multiple?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className={clsx(base, variants.secondary, "focus-within:ring-2 focus-within:ring-brand", busy ? "opacity-50" : "cursor-pointer")}>
          {busy ? "Reading photos…" : label}
          <input type="file" accept="image/*" multiple={multiple} disabled={busy} className="sr-only" onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            setErr("");
            setBusy(true);
            onBusyChange?.(true);
            const sources: string[] = [];
            const unreadable: string[] = [];
            for (const file of files) {
              try {
                if (!file.type.startsWith("image/")) throw new Error("Not an image");
                sources.push(await compressImage(file));
              } catch {
                unreadable.push(file.name);
              }
            }
            if (sources.length) onChange(multiple ? [...value, ...sources] : sources);
            if (unreadable.length) setErr(`Couldn’t read: ${unreadable.join(", ")}. Try a different image.`);
            setBusy(false);
            onBusyChange?.(false);
          }} />
        </label>
        <button type="button" disabled={busy} className="min-h-11 px-2 text-sm font-semibold text-brand underline disabled:opacity-50" onClick={() => {
          const src = samplePhoto(sampleLabel, 30); onChange(multiple ? [...value, src] : [src]);
        }}>Use sample</button>
      </div>
      {err && <p role="alert" className="mt-1 break-words text-xs text-danger">{err}</p>}
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {value.map((src, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${sampleLabel} ${i + 1}`} className="size-16 rounded-lg border border-line object-cover" />
              <button type="button" disabled={busy} aria-label={`Remove pending photo ${i + 1}`} className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-ink text-white disabled:opacity-50" onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={15} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function useAction() {
  const [error, setError] = useState("");
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const handle = (r: Result, onOk?: () => void) => {
    if (r.ok) { setError(""); setShortages([]); onOk?.(); }
    else { setError(r.error); setShortages(r.shortages ?? []); }
    return r.ok;
  };
  return { error, shortages, handle, clear: () => { setError(""); setShortages([]); } };
}

export const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line">{children}</ul>;
export const NotAllowed = () => (
  <div className="mx-auto mt-16 max-w-sm text-center">
    <h1 className="text-lg font-bold">This page isn&apos;t available for your role</h1>
    <p className="mt-1 text-sm text-muted">If you think you should have access, ask the Owner.</p>
    <LinkButton href="/" variant="secondary" className="mt-4">Go to home</LinkButton>
  </div>
);

export function ConfirmModal({ title, body, confirmLabel, danger, onConfirm, onClose, reasonLabel, error }: {
  title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: (reason: string) => void; onClose: () => void; reasonLabel?: string; error?: string;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-3">
        {body && <div className="text-sm text-muted">{body}</div>}
        {reasonLabel && <Field label={reasonLabel}><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Keep as is</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={() => onConfirm(reason)}>{confirmLabel}</Button>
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
          <li key={s} className="relative flex flex-col items-center gap-1 text-center" aria-current={i === at ? "step" : undefined}>
            {i > 0 && <span className={clsx("absolute right-1/2 top-3.5 h-1 w-full -translate-y-1/2 rounded", done ? "bg-brand" : "bg-line")} />}
            <span className={clsx("tnum relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-bold", done ? "bg-brand text-white" : "bg-paper text-muted ring-1 ring-line")}>{i + 1}</span>
            <span className={clsx("text-xs font-semibold", i === at ? "text-ink" : "text-muted")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
