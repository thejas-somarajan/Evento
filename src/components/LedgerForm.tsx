"use client";
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ErrorBox, Field, Input, Modal, PhotoPicker, Select, Textarea, useAction } from "@/components/ui";
import { categoryLabel, ledgerCategories } from "@/lib/ledgerCategories";
import { toPaise } from "@/lib/format";
import { can, isAssigned } from "@/lib/policy";
import { bookingForWorker } from "@/lib/serializers";
import { addEntry, editEntry } from "@/lib/services/ledger";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateShort, istYmd } from "@/lib/time";
import type { LedgerCategory, LedgerEntry, LedgerType } from "@/lib/types";

export function LedgerEntryActions({ onAdd }: { onAdd: (type: LedgerType) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="success" onClick={() => onAdd("income")}><ArrowDownLeft size={18} />Add income</Button>
      <Button variant="secondary" onClick={() => onAdd("expense")}><ArrowUpRight size={18} className="text-danger" />Add expense</Button>
    </div>
  );
}

export function LedgerFormModal({ onClose, categories, bookingId, staffUserId, initial, type }: {
  onClose: () => void; categories?: LedgerCategory[]; bookingId?: string; staffUserId?: string; initial?: LedgerCategory; type?: LedgerType;
}) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const linkedBooking = db.bookings.find((entry) => entry.id === bookingId);
  const incomeCategories = linkedBooking?.type === "rental" ? ["Rental" as const] : ledgerCategories.income.filter(
    (entry) => entry !== "Damage payment" && !(linkedBooking && entry === "Rental") &&
      !(linkedBooking?.status === "cancelled" && entry === "Event advance"),
  );
  const allowed: LedgerCategory[] = (categories ?? [
    ...(can(db, me, "ledger.income") ? incomeCategories : []),
    ...(can(db, me, "ledger.field") ? (["Petrol", "Event expense"] as LedgerCategory[]) : []),
    ...(can(db, me, "ledger.expense") ? (["Purchase", "Other"] as LedgerCategory[]) : []),
    ...(can(db, me, "pay.temp") ? (["Temp wage", "Advance"] as LedgerCategory[]) : []),
    ...(can(db, me, "pay.permanent") ? (["Salary"] as LedgerCategory[]) : []),
  ]).filter((entry) => !type || ledgerCategories[type].includes(entry));
  const [category, setCategory] = useState<LedgerCategory>(initial ?? allowed[0]);
  const [amount, setAmount] = useState(""); const [date, setDate] = useState(istYmd()); const [note, setNote] = useState("");
  const [booking, setBooking] = useState(bookingId ?? ""); const [vehicle, setVehicle] = useState(""); const [staff, setStaff] = useState(staffUserId ?? ""); const [bill, setBill] = useState<string[]>([]);
  const [lines, setLines] = useState([{ stockItemId: "", qty: "", rate: "" }]);
  const { error, handle } = useAction();

  const bookings = me.role === "worker"
    ? db.bookings.filter((b) => isAssigned(db, me.id, b.id) && b.status !== "tentative" && b.status !== "cancelled").map(bookingForWorker)
    : db.bookings.filter((b) => b.status !== "cancelled");
  const sorted = bookings.filter((booking) => category !== "Event advance" || booking.type === "event")
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const staffChoices = db.users.filter((u) => {
    if (u.status !== "active" || u.role === "owner") return false;
    if (category === "Temp wage") return u.workerType === "temporary";
    if (category === "Salary") return u.role === "manager" || u.workerType === "permanent";
    return can(db, me, "pay.permanent") || u.workerType === "temporary"; // Advance: O1 default
  });
  const isPurchase = category === "Purchase";
  const lineTotal = lines.reduce((n, l) => n + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const billRequired = category === "Petrol" || category === "Event expense";
  const income = ledgerCategories.income.includes(category);
  const payment = category === "Event advance" || category === "Damage payment";
  const bookingRequired = category === "Event advance" || category === "Event expense";
  const staffLine = category === "Salary" || category === "Temp wage" || category === "Advance";

  return (
    <Modal title={payment ? `Record ${category.toLowerCase()}` : income ? "Add income" : "Add expense"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const amountPaise = isPurchase ? toPaise(lineTotal) : toPaise(amount);
        handle(run((d) => addEntry(d, me, {
          type: income ? "income" : "expense", category, amountPaise, entryDate: date, note: note || undefined,
          bookingId: booking || undefined, vehicleId: vehicle || undefined, staffUserId: staff || undefined, billPhoto: bill[0],
          purchaseLines: isPurchase ? lines.map((l) => ({ stockItemId: l.stockItemId, qty: Number(l.qty), ratePaise: toPaise(l.rate || 0) })) : undefined,
        }), { requireStorage: true }), onClose);
      }}>
        <div className={`rounded-lg px-3 py-2 text-sm font-semibold ${income ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
          {income ? "Income · Money received" : "Expense · Money paid out"}
        </div>
        {allowed.length > 1 && <Field label="Category"><Select value={category} onChange={(e) => { setCategory(e.target.value as LedgerCategory); setStaff(staffUserId ?? ""); }}>{allowed.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}</Select></Field>}
        {staffLine && <Field label="Staff member"><Select value={staff} onChange={(e) => setStaff(e.target.value)}><option value="">Choose…</option>{staffChoices.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>}
        {isPurchase ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Item lines (these add to stock)</legend>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_2.75rem] items-center gap-1.5 rounded-xl bg-paper p-2">
                <Select aria-label="Item" className="col-span-3" value={l.stockItemId} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, stockItemId: e.target.value } : y))}><option value="">Item…</option>{db.stockItems.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
                <Input aria-label="Quantity" placeholder="Qty" type="number" min={1} value={l.qty} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, qty: e.target.value } : y))} />
                <Input aria-label="Rate in rupees" placeholder="Rate ₹" type="number" min={0} value={l.rate} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, rate: e.target.value } : y))} />
                <button type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((x) => x.filter((_, j) => j !== i))} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-black/5 disabled:opacity-30"><Trash2 size={20} /></button>
              </div>
            ))}
            <div className="flex items-center justify-between">
              <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-brand" onClick={() => setLines((x) => [...x, { stockItemId: "", qty: "", rate: "" }])}><Plus size={19} />Add line</button>
              <span className="tnum text-sm font-bold">Total ₹{new Intl.NumberFormat("en-IN").format(lineTotal)}</span>
            </div>
          </fieldset>
        ) : (
          <Field label="Amount (₹)"><Input type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        )}
        <Field label="Date"><Input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} /></Field>
        {category === "Petrol" && <Field label="Vehicle"><Select value={vehicle} onChange={(e) => setVehicle(e.target.value)}><option value="">Choose…</option>{db.vehicles.filter((v) => v.active).map((v) => <option key={v.id} value={v.id}>{v.regNumber} ({v.name})</option>)}</Select></Field>}
        {!bookingId && !staffLine && !isPurchase && (
          <Field label={category === "Event advance" ? "Event" : bookingRequired ? "Booking" : "Booking (optional)"} hint={me.role === "worker" && category === "Event expense" ? "Only bookings you are assigned to." : undefined}>
            <Select value={booking} required={bookingRequired} onChange={(e) => setBooking(e.target.value)}><option value="">{bookingRequired ? "Choose…" : "None"}</option>{sorted.map((b) => <option key={b.id} value={b.id}>{fmtDateShort(b.startAt)}: {b.title}</option>)}</Select>
          </Field>
        )}
        {category === "Temp wage" && !bookingId && (
          <Field label="Booking (optional)"><Select value={booking} onChange={(e) => setBooking(e.target.value)}><option value="">None</option>{sorted.map((b) => <option key={b.id} value={b.id}>{fmtDateShort(b.startAt)}: {b.title}</option>)}</Select></Field>
        )}
        {!payment && <div><div className="mb-1 text-sm font-semibold">Bill photo{billRequired ? "" : " (optional)"}</div><PhotoPicker value={bill} onChange={setBill} label="Add bill" sampleLabel="Bill" /></div>}
        <Field label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit" variant={income ? "success" : "primary"}>{income ? "Save income" : "Save expense"}</Button></div>
      </form>
    </Modal>
  );
}

export function EditEntryModal({ entry, onClose }: { entry: LedgerEntry; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run);
  const [amount, setAmount] = useState(String(entry.amountPaise / 100)); const [note, setNote] = useState(entry.note ?? "");
  const { error, handle } = useAction();
  return (
    <Modal title={`Edit ${categoryLabel(entry.category)}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => editEntry(d, me, entry.id, { amountPaise: toPaise(amount), note })), onClose); }}>
        <Field label="Amount (₹)"><Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}
