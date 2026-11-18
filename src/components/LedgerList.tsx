"use client";
import { FileImage } from "lucide-react";
import { useState } from "react";
import { Badge, ConfirmModal, Empty, Modal, Rows } from "@/components/ui";
import { inr } from "@/lib/format";
import { categoryLabel } from "@/lib/ledgerCategories";
import { can, isAssigned } from "@/lib/policy";
import { bookingForWorker } from "@/lib/serializers";
import { canEditOwn, deleteEntry, voidEntry } from "@/lib/services/ledger";
import { EditEntryModal } from "@/components/LedgerForm";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateShort, monthLabel } from "@/lib/time";
import type { LedgerEntry } from "@/lib/types";

export function LedgerList({ entries, showBooking = true, emptyText = "No entries yet." }: { entries: LedgerEntry[]; showBooking?: boolean; emptyText?: string }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [voiding, setVoiding] = useState<LedgerEntry | null>(null);
  const [deleting, setDeleting] = useState<LedgerEntry | null>(null);
  const [bill, setBill] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!entries.length) return <Empty>{emptyText}</Empty>;
  const sorted = [...entries].sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt));
  const owner = can(db, me, "ledger.viewAll");
  return (
    <>
      <Rows>
        {sorted.map((e) => {
          const vehicle = db.vehicles.find((v) => v.id === e.vehicleId);
          const staff = db.users.find((u) => u.id === e.staffUserId);
          const by = db.users.find((u) => u.id === e.createdBy);
          const raw = db.bookings.find((b) => b.id === e.bookingId);
          const booking = raw && (me.role === "worker" ? (isAssigned(db, me.id, raw.id) ? bookingForWorker(raw) : undefined) : raw);
          const photo = db.photos.find((p) => p.ledgerEntryId === e.id);
          const editable = canEditOwn(e, me);
          const voidable = owner && !e.voidedAt && e.category !== "Temp expense";
          const meta = [fmtDateShort(e.entryDate), e.payrollMonth ? `Payroll ${monthLabel(e.payrollMonth)}` : undefined,
            vehicle?.regNumber, staff?.name, showBooking ? booking?.title : undefined, e.note, me.role !== "worker" && by ? `by ${by.name}` : undefined].filter(Boolean).join(" · ");
          return (
            <li key={e.id} className={e.voidedAt ? "px-4 py-3 opacity-60" : "px-4 py-3"}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {categoryLabel(e.category)}<Badge tone={e.type === "income" ? "ok" : "danger"}>{e.type === "income" ? "Income" : "Expense"}</Badge>
                    {e.voidedAt && <Badge tone="danger">Voided</Badge>}
                  </div>
                  <div className="text-xs text-muted">{meta}</div>
                  {e.voidReason && <div className="text-xs text-danger">Void reason: {e.voidReason}</div>}
                </div>
                <div className={`tnum shrink-0 text-sm font-bold ${e.type === "income" ? "text-ok" : "text-danger"}`}>{e.type === "income" ? "+" : "−"}{inr(e.amountPaise)}</div>
              </div>
              {(photo || editable || voidable) && (
                <div className="mt-1 flex flex-wrap gap-x-1 text-xs font-semibold">
                  {photo && <button type="button" onClick={() => setBill(photo.src)} className="flex min-h-11 items-center gap-1 pr-2 text-brand"><FileImage size={18} />Bill</button>}
                  {editable && <button type="button" onClick={() => setEditing(e)} className="min-h-11 px-2 text-brand underline">Edit</button>}
                  {editable && <button type="button" onClick={() => setDeleting(e)} className="min-h-11 px-2 text-danger underline">Delete</button>}
                  {voidable && <button type="button" onClick={() => { setErr(""); setVoiding(e); }} className="min-h-11 px-2 text-danger underline">Void</button>}
                </div>
              )}
            </li>
          );
        })}
      </Rows>
      {editing && <EditEntryModal entry={editing} onClose={() => setEditing(null)} />}
      {bill && <Modal title="Bill photo" onClose={() => setBill(null)}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={bill} alt="Bill" className="w-full rounded-lg" /></Modal>}
      {deleting && <ConfirmModal title="Delete this entry?" danger confirmLabel="Delete" body="Entries can be deleted for 24 hours after they are created." onClose={() => setDeleting(null)} onConfirm={() => { run((d) => deleteEntry(d, me, deleting.id)); setDeleting(null); }} />}
      {voiding && (
        <ConfirmModal title={`Void ${categoryLabel(voiding.category)} entry?`} danger confirmLabel="Void entry" reasonLabel="Reason" error={err}
          body={voiding.category === "Purchase" ? "The entry stays on record, leaves the totals, and the stock it added is reversed." : "The entry stays on record but leaves the totals."}
          onClose={() => setVoiding(null)}
          onConfirm={(reason) => { const r = run((d) => voidEntry(d, me, voiding.id, reason)); if (r.ok) setVoiding(null); else setErr(r.error); }} />
      )}
    </>
  );
}
