"use client";
import clsx from "clsx";
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Result, Shortage } from "@/lib/types";
import { samplePhoto } from "@/lib/seed";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "bg-white text-ink border border-line hover:bg-paper",
  ghost: "text-ink hover:bg-black/5",
  danger: "bg-white text-danger border border-danger/30 hover:bg-danger-soft",
};
const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none";

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={clsx(base, variants[variant], className)} />;
}
export function LinkButton({ variant = "primary", className, href, children }: { variant?: Variant; className?: string; href: string; children: ReactNode }) {
  return <Link href={href} className={clsx(base, variants[variant], className)}>{children}</Link>;
}
export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={clsx("rounded-xl border border-line bg-card", className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-sm font-bold">{title}</h2>{action}
        </header>
      )}
      {children}
    </section>
  );
}
const tones = {
  neutral: "bg-black/5 text-muted", brand: "bg-brand-soft text-brand", gold: "bg-gold-soft text-gold",
  danger: "bg-danger-soft text-danger", ok: "bg-ok-soft text-ok", info: "bg-info-soft text-info",
};
export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}
export const StatusBadge = ({ status }: { status: string }) => {
  const tone = ({ tentative: "gold", confirmed: "brand", completed: "neutral", cancelled: "danger", pending: "gold", dispatched: "info", returned: "ok", active: "ok", inactive: "neutral", approved: "ok", rejected: "danger", available: "ok", repair: "gold", retired: "neutral" } as const)[status] ?? "neutral";
  return <Badge tone={tone}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
};
export const TypeBadge = ({ type }: { type: string }) => <Badge tone={type === "event" ? "brand" : "info"}>{type === "event" ? "Event" : "Rental"}</Badge>;

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = "min-h-11 w-full rounded-lg border border-line bg-white px-3 text-base sm:text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-paper";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={clsx(inputCls, p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={clsx(inputCls, p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={clsx(inputCls, "py-2", p.className)} />;

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={clsx("flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white sm:rounded-2xl", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <header className="flex items-center justify-between border-b border-line py-2 pl-4 pr-2">
          <h2 className="font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-black/5"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={clsx("min-h-11 whitespace-nowrap border-b-2 px-3 text-sm font-semibold", active === t.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-8 text-center text-sm text-muted">{children}</p>;
export const PageTitle = ({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0"><h1 className="text-xl font-bold sm:text-2xl">{title}</h1>{sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}</div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
);
export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "danger" | "ok" }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className={clsx("tnum mt-1 text-2xl font-bold", tone === "danger" && "text-danger", tone === "ok" && "text-ok")}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}
export const ErrorBox = ({ children }: { children: ReactNode }) => children ? <div role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{children}</div> : null;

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
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.6);
}

export function PhotoPicker({ label = "Add photo", value, onChange, sampleLabel = "Bill", multiple }: { label?: string; value: string[]; onChange: (v: string[]) => void; sampleLabel?: string; multiple?: boolean }) {
  const [err, setErr] = useState("");
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className={clsx(base, variants.secondary, "cursor-pointer")}>
          {label}
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            if (!f.type.startsWith("image/")) { setErr("Choose an image file."); return; }
            try { setErr(""); const src = await compressImage(f); onChange(multiple ? [...value, src] : [src]); }
            catch { setErr("That image couldn't be read. Try another one."); }
          }} />
        </label>
        <button type="button" className="min-h-11 px-2 text-sm font-semibold text-brand underline" onClick={() => {
          const src = samplePhoto(sampleLabel, 30); onChange(multiple ? [...value, src] : [src]);
        }}>Use sample</button>
      </div>
      {err && <p className="mt-1 text-xs text-danger">{err}</p>}
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {value.map((src, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${sampleLabel} ${i + 1}`} className="size-16 rounded-lg border border-line object-cover" />
              <button type="button" aria-label="Remove photo" className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-ink text-white" onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={12} /></button>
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
