"use client";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useState } from "react";
import { BookingForm } from "@/components/BookingForm";
import { LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { AllocateModal, ChecklistPanel, DispatchList, PhotosPanel, StaffPanel } from "@/components/panels";
import { Button, Card, ConfirmModal, Modal, NotAllowed, ShortageList, StatusBadge, Tabs, TypeBadge, useAction } from "@/components/ui";
import { inr, SLOT_LABEL } from "@/lib/format";
import { can, isAssigned } from "@/lib/policy";
import { ledgerForUser } from "@/lib/serializers";
import { cancelBooking, confirmBooking, deleteBooking } from "@/lib/services/bookings";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, fmtRange } from "@/lib/time";

type Tab = "details" | "stock" | "staff" | "money" | "checklist" | "photos";
const TABS: { id: Tab; label: string }[] = [
  { id: "details", label: "Details" }, { id: "stock", label: "Stock" }, { id: "staff", label: "Staff" },
  { id: "money", label: "Expenses & income" }, { id: "checklist", label: "Checklist" }, { id: "photos", label: "Photos" },
];

function Inner({ id }: { id: string }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run); const router = useRouter(); const params = useSearchParams();
  const booking = db.bookings.find((b) => b.id === id);
  const assigned = isAssigned(db, me.id, id);
  const allowed = can(db, me, "booking.viewAll");
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) ?? "details");
  const [editing, setEditing] = useState(false); const [allocating, setAllocating] = useState(false);
  const [ask, setAsk] = useState<"cancel" | "delete" | null>(null); const [addMoney, setAddMoney] = useState(false);
  const { error, shortages, handle, clear } = useAction();
  useEffect(() => { if (!allowed && assigned) router.replace(`/assignment/${id}`); }, [allowed, assigned, id, router]);

  if (!allowed) return assigned ? null : <NotAllowed />;
  if (!booking) return <div className="mt-16 text-center"><h1 className="text-lg font-bold">Booking not found</h1><Link href="/calendar" className="text-sm font-semibold text-brand underline">Back to calendar</Link></div>;

  const open = booking.status === "tentative" || booking.status === "confirmed";
  const linked = db.ledger.filter((e) => e.bookingId === id);
  const visible = can(db, me, "ledger.viewAll") ? linked : ledgerForUser(db, me).filter((e) => e.bookingId === id);
  const income = linked.filter((e) => !e.voidedAt && e.type === "income").reduce((n, e) => n + e.amountPaise, 0);
  const expense = linked.filter((e) => !e.voidedAt && e.type === "expense").reduce((n, e) => n + e.amountPaise, 0);

  const confirm = () => {
    const r = run((d) => confirmBooking(d, me, id));
    if (!r.ok && r.shortages?.length) useStore.getState().raiseConflict(id, `${booking.title}: can't confirm, short on ${r.shortages.map((s) => s.itemName).join(", ")}`);
    handle(r);
  };

  return (
    <>
      <Link href="/calendar" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={16} />Calendar</Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">{booking.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2"><TypeBadge type={booking.type} /><StatusBadge status={booking.status} /></div>
          <p className="mt-2 text-sm text-muted">{fmtDate(booking.startAt)} · {SLOT_LABEL[booking.slot]} · {fmtRange(booking.startAt, booking.endAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {booking.status === "tentative" && <Button onClick={confirm}>Confirm booking</Button>}
          {open && <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>}
          {open && <Button variant="secondary" onClick={() => setAsk("cancel")}>Cancel booking</Button>}
          {can(db, me, "booking.delete") && <Button variant="danger" onClick={() => setAsk("delete")}>Delete</Button>}
        </div>
      </div>
      {error && (
        <div role="alert" className="mb-4 rounded-xl bg-danger-soft p-4 text-sm text-danger">
          <div className="flex items-start justify-between gap-2"><span className="font-semibold">{error}</span><button type="button" onClick={clear} className="min-h-11 shrink-0 text-xs font-semibold underline">Dismiss</button></div>
          {shortages.length > 0 && <ShortageList shortages={shortages} />}
        </div>
      )}
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      <div className="mt-4">
        {tab === "details" && (
          <Card>
            <dl className="grid gap-x-6 gap-y-4 p-4 text-sm sm:grid-cols-2">
              <Item label="Venue">{booking.venueName}</Item>
              <Item label="Address">{booking.venueAddress} {booking.mapUrl && <a href={booking.mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand underline">Map <ExternalLink size={12} /></a>}</Item>
              <Item label="Customer">{booking.customerName || "Not entered"}</Item>
              <Item label="Customer phone">{booking.customerPhone ? <a className="font-semibold text-brand underline" href={`tel:${booking.customerPhone}`}>{booking.customerPhone}</a> : "Not entered"}</Item>
              <Item label="Head-count"><span className="tnum">{booking.headcount || "Not entered"}</span></Item>
              <Item label="Notes">{booking.notes || "None"}</Item>
            </dl>
          </Card>
        )}
        {tab === "stock" && (
          <Card title="Allocated items" action={open && can(db, me, "stock.allocate") && <Button variant="secondary" onClick={() => setAllocating(true)}>+ Allocate</Button>}>
            <DispatchList booking={booking} />
            {booking.status === "tentative" && <p className="border-t border-line px-4 py-2 text-xs text-muted">Tentative bookings don&apos;t hold stock. Confirming re-checks everything listed here.</p>}
          </Card>
        )}
        {tab === "staff" && <StaffPanel booking={booking} />}
        {tab === "money" && (
          <div className="space-y-4">
            {can(db, me, "reports.view") && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-white p-4 text-center text-sm">
                <div><div className="text-xs text-muted">Income</div><div className="tnum font-bold">{inr(income)}</div></div>
                <div><div className="text-xs text-muted">Expenses</div><div className="tnum font-bold">{inr(expense)}</div></div>
                <div><div className="text-xs text-muted">Profit</div><div className="tnum font-bold">{inr(income - expense)}</div></div>
              </div>
            )}
            <Card title="Entries" action={<Button variant="secondary" onClick={() => setAddMoney(true)}>+ Add entry</Button>}>
              {me.role === "manager" && <p className="border-b border-line px-4 py-2 text-xs text-muted">Showing the entries you created (LEDG-08).</p>}
              <LedgerList entries={visible} showBooking={false} />
            </Card>
          </div>
        )}
        {tab === "checklist" && <ChecklistPanel key={booking.status} booking={booking} />}
        {tab === "photos" && <PhotosPanel booking={booking} />}
      </div>
      {editing && <Modal wide title="Edit booking" onClose={() => setEditing(false)}><BookingForm booking={booking} onDone={() => setEditing(false)} /></Modal>}
      {allocating && <AllocateModal booking={booking} onClose={() => setAllocating(false)} />}
      {addMoney && <LedgerFormModal bookingId={id} onClose={() => setAddMoney(false)} />}
      {ask === "cancel" && <ConfirmModal title="Cancel this booking?" danger confirmLabel="Cancel booking" body="All its stock allocations will be released." onClose={() => setAsk(null)} onConfirm={() => { handle(run((d) => cancelBooking(d, me, id))); setAsk(null); }} />}
      {ask === "delete" && <ConfirmModal title="Delete this booking?" danger confirmLabel="Delete booking" body="This removes the booking and its allocations and staff. Linked ledger entries stay, without the booking. This can't be undone." onClose={() => setAsk(null)} onConfirm={() => { run((d) => deleteBooking(d, me, id)); router.replace("/calendar"); }} />}
    </>
  );
}
const Item = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt className="text-xs font-semibold text-muted">{label}</dt><dd className="mt-0.5">{children}</dd></div>;

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense><Inner id={id} /></Suspense>;
}
