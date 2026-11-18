"use client";
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ErrorBox, Field, Input, Modal, PhotoPicker, Select, Textarea, useAction } from "@/components/ui";
import { categoryLabel, ledgerCategories } from "@/lib/ledgerCategories";
import { cap, toPaise } from "@/lib/format";
import { can, canViewSalary, isSalariedStaff } from "@/lib/policy";
import { bookingForWorker } from "@/lib/serializers";
import { addEntry, bookingLinkRule, editEntry, ledgerBookingError } from "@/lib/services/ledger";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateShort, istYmd, monthKey } from "@/lib/time";
import type { Booking, LedgerCategory, LedgerEntry, LedgerType } from "@/lib/types";

export function LedgerEntryActions({ onAdd, compact }: { onAdd: (type: LedgerType) => void; compact?: boolean }) {
  const size = compact ? "min-h-9 px-2.5 text-xs max-sm:min-h-11 [&_svg]:size-4" : undefined;
  return (
    <div className="flex flex-wrap gap-2">
      <Button className={size} variant="success" onClick={() => onAdd("income")}><ArrowDownLeft size={18} />Add income</Button>
      <Button className={size} variant="secondary" onClick={() => onAdd("expense")}><ArrowUpRight size={18} className="text-danger" />Add expense</Button>
    </div>
  );
}

export function LedgerFormModal({ onClose, categories, bookingId, staffUserId, initial, type, payrollPeriod, selectedCategory, onCategoryChange }: {
  onClose: () => void; categories?: readonly LedgerCategory[]; bookingId?: string; staffUserId?: string;
  initial?: LedgerCategory; type?: LedgerType; payrollPeriod?: string;
  selectedCategory?: LedgerCategory; onCategoryChange?: (category: LedgerCategory) => void;
}) {
  const db = useDb();
  const me = useMe()!;
  const run = useStore((s) => s.run);
  const [choice, setCategory] = useState(initial);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(istYmd());
  const [payrollMonth, setPayrollMonth] = useState(payrollPeriod || monthKey(istYmd()));
  const [note, setNote] = useState("");
  const [booking, setBooking] = useState(bookingId ?? "");
  const [vehicle, setVehicle] = useState("");
  const [staff, setStaff] = useState(staffUserId ?? "");
  const [bill, setBill] = useState<string[]>([]);
  const [lines, setLines] = useState([{ stockItemId: "", qty: "", rate: "" }]);
  const { error, handle, clear } = useAction();

  const linkedBooking = bookingId ? db.bookings.find((entry) => entry.id === bookingId) : undefined;
  const defaultCategories = type ? ledgerCategories[type] : ["Petrol", "Event expense"] as const;
  const allowed = (categories ?? defaultCategories).filter((entry) => {
    if (type && !ledgerCategories[type].includes(entry)) return false;
    if (entry === "Temp expense") return !!onCategoryChange;
    if (entry === "Salary" && !can(db, me, "pay.salary")) return false;
    if (entry === "Temp wage" && !can(db, me, "pay.temp")) return false;
    return !linkedBooking || !ledgerBookingError(db, me, entry, linkedBooking);
  });
  const requested = selectedCategory ?? choice;
  const category = requested && allowed.includes(requested) ? requested : allowed[0];
  if (!category) {
    return <Modal title={type === "income" ? "Add income" : "Add expense"} onClose={onClose}>
      <ErrorBox>No entry categories are available for this booking.</ErrorBox>
    </Modal>;
  }

  const link = bookingLinkRule(category);
  const showBooking = !bookingId && link !== "none";
  const bookingRequired = link === "required";
  const bookingKind = category === "Rental" || category === "Damage payment" ? "Rental"
    : category === "Event management" || category === "Event advance" ? "Event" : "Booking";
  const bookings: Booking[] = showBooking ? db.bookings.filter((item) => !ledgerBookingError(db, me, category, item))
    .sort((a, b) => b.startAt.localeCompare(a.startAt)) : [];
  const currentBooking = bookings.some((item) => item.id === booking) ? booking : "";
  const bookingLabel = (item: Booking) => {
    const title = me.role === "worker" ? bookingForWorker(item).title : item.title;
    return `${title} · ${fmtDateShort(item.startAt)} ${istYmd(item.startAt).slice(0, 4)} · ${cap(item.status)}`;
  };
  const staffChoices = db.users.filter((user) => {
    if (user.status !== "active") return false;
    if (category === "Temp wage") return user.workerType === "temporary";
    if (category === "Salary") return canViewSalary(db, me, user);
    return user.workerType === "temporary" || (can(db, me, "pay.permanent") && isSalariedStaff(user));
  });
  const staffMember = staffChoices.find((user) => user.id === staff);
  const isPayroll = category === "Salary" || (category === "Advance" && staffMember && isSalariedStaff(staffMember));
  const isPurchase = category === "Purchase";
  const lineTotal = lines.reduce((n, l) => n + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const billRequired = category === "Petrol" || category === "Event expense";
  const income = ledgerCategories.income.includes(category);
  const payment = category === "Event advance" || category === "Damage payment";
  const staffLine = category === "Salary" || category === "Temp wage" || category === "Advance";

  function changeCategory(value: string) {
    const next = value as LedgerCategory;
    const chosen = db.bookings.find((entry) => entry.id === booking);
    if (chosen && ledgerBookingError(db, me, next, chosen)) setBooking("");
    clear();
    if (onCategoryChange) onCategoryChange(next);
    else setCategory(next);
  }

  return (
    <Modal title={payment ? `Record ${category.toLowerCase()}` : income ? "Add income" : "Add expense"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const amountPaise = isPurchase ? toPaise(lineTotal) : toPaise(amount);
        handle(run((d) => addEntry(d, me, {
          type: income ? "income" : "expense", category, amountPaise, entryDate: date, note: note || undefined,
          bookingId: bookingId || (showBooking ? currentBooking || undefined : undefined),
          vehicleId: category === "Petrol" ? vehicle || undefined : undefined, staffUserId: staffLine ? staff || undefined : undefined,
          payrollMonth: isPayroll ? payrollMonth : undefined, billPhoto: bill[0],
          purchaseLines: isPurchase ? lines.map((l) => ({ stockItemId: l.stockItemId, qty: Number(l.qty), ratePaise: toPaise(l.rate || 0) })) : undefined,
        }), { requireStorage: true }), onClose);
      }}>
        <div className={`rounded-lg px-3 py-2 text-sm font-semibold ${income ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
          {income ? "Income · Money received" : "Expense · Money paid out"}
        </div>
        {allowed.length > 1 ? (
          <Field label="Category"><Select value={category} onValueChange={changeCategory}>
            {allowed.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}
          </Select></Field>
        ) : <p className="text-sm"><strong>Category</strong> · {categoryLabel(category)}</p>}
        {showBooking && (
          <Field label={bookingRequired ? bookingKind : `${bookingKind} (optional)`}
            hint="Choose from upcoming, current, and completed bookings across all months.">
            <Select required={bookingRequired} value={currentBooking} onValueChange={(value) => { setBooking(value); clear(); }}>
              <option value="">{bookingRequired ? `Choose a ${bookingKind.toLowerCase()}` : "No booking"}</option>
              {(["event", "rental"] as const).map((kind) => {
                const items = bookings.filter((item) => item.type === kind);
                return items.length > 0 && <optgroup key={kind} label={kind === "event" ? "Events" : "Rentals"}>
                  {items.map((item) => <option key={item.id} value={item.id}>{bookingLabel(item)}</option>)}
                </optgroup>;
              })}
            </Select>
          </Field>
        )}
        {bookingId && linkedBooking && <p className="text-sm"><strong>Booking</strong> · {bookingLabel(linkedBooking)}</p>}
        {showBooking && bookingRequired && bookings.length === 0 && <p className="text-sm text-muted">No bookings are eligible for this category.</p>}
        {staffLine && (staffUserId ? <p className="text-sm font-semibold">{staffMember?.name}</p> :
          <Field label="Staff member"><Select required value={staff} onValueChange={setStaff}>
            <option value="">Choose a staff member</option>
            {staffChoices.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
          </Select></Field>)}
        {isPurchase ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Item lines (these add to stock)</legend>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_2.75rem] items-center gap-1.5 rounded-xl bg-paper p-2">
                <Select aria-label="Item" className="col-span-3" value={l.stockItemId} onValueChange={(value) => setLines((x) => x.map((y, j) => j === i ? { ...y, stockItemId: value } : y))}><option value="">Item…</option>{db.stockItems.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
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
        <Field label="Payment date"><Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {isPayroll && <Field label="Payroll month"><Input required type="month" value={payrollMonth} onChange={(e) => setPayrollMonth(e.target.value)} /></Field>}
        {category === "Petrol" && <Field label="Vehicle" hint="Register vehicles in Infrastructure.">
          <Select required value={vehicle} onValueChange={setVehicle}><option value="">Choose a vehicle</option>
            {db.vehicles.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.regNumber} ({item.name})</option>)}
          </Select>
        </Field>}
        {!payment && <div><div className="mb-1 text-sm font-semibold">Bill photo{billRequired ? "" : " (optional)"}</div><PhotoPicker value={bill} onChange={setBill} label="Add bill" sampleLabel="Bill" /></div>}
        <Field label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit" disabled={showBooking && bookingRequired && bookings.length === 0} variant={income ? "success" : "primary"}>{income ? "Save income" : "Save expense"}</Button></div>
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
