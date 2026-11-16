"use client";
import { ArrowLeft, ImagePlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { PhotoUpload } from "@/components/PhotoUpload";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Stat, StatusBadge, useAction } from "@/components/ui";
import { cap } from "@/lib/format";
import { can } from "@/lib/policy";
import { availability, inRepair, onHand } from "@/lib/services/availability";
import { addUnit, adjustStock, resolveRepair, saveItemPhotos, setUnitStatus } from "@/lib/services/stock";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";

export default function StockItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const item = db.stockItems.find((i) => i.id === id);
  const [modal, setModal] = useState<"adjust" | "repair" | "unit" | null>(null);
  const { error, handle } = useAction();
  const photoAction = useAction();
  const now = useMemo(() => new Date(), []);
  if (!can(db, me, "stock.manage")) return <NotAllowed />;
  if (!item) return <p className="mt-16 text-center text-sm">Item not found. <Link className="text-brand underline" href="/stock">Back to stock</Link></p>;
  const hand = onHand(db, id), repair = inRepair(db, id);
  const nowAvail = availability(db, id, now.toISOString(), new Date(+now + 1).toISOString(), now);
  const units = db.stockUnits.filter((u) => u.stockItemId === id);
  const photos = item.photos ?? [];
  const history = db.movements.filter((m) => m.stockItemId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <Link href="/stock" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={20} />Stock</Link>
      <PageTitle title={item.name} sub={`${item.category} · ${item.unit} · low-stock below ${item.lowStockThreshold}`} action={
        <>
          {!item.isSerialised && <Button variant="secondary" onClick={() => setModal("adjust")}>Adjust</Button>}
          {!item.isSerialised && repair > 0 && <Button onClick={() => setModal("repair")}>Mark repaired</Button>}
          {item.isSerialised && <Button variant="secondary" onClick={() => setModal("unit")}>+ Add unit</Button>}
        </>
      } />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total stock" value={hand} /><Stat label="In repair" value={repair} /><Stat label="Held now" value={nowAvail.allocated} /><Stat label="Available now" value={Math.max(0, nowAvail.available)} />
      </div>
      <ErrorBox>{error}</ErrorBox>
      <Card icon={ImagePlus} title="Item photos" className="mb-4">
        <div className="p-4">
          <PhotoUpload sampleLabel="Stock item" saveLabel="Save photos" onSave={(sources) => run(
            (draft) => saveItemPhotos(draft, me, id, [...photos, ...sources]), { requireStorage: true },
          )} />
        </div>
        {photoAction.error && <div className="px-4"><ErrorBox>{photoAction.error}</ErrorBox></div>}
        {photos.length === 0 ? <Empty icon={ImagePlus}>No item photos yet.</Empty> : (
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((src, index) => (
              <figure key={index} className="relative overflow-hidden rounded-xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`${item.name}, photo ${index + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                <button type="button" aria-label={`Remove item photo ${index + 1}`}
                  className="absolute right-1 top-1 flex size-10 items-center justify-center rounded-lg bg-white text-ink shadow-sm hover:text-danger"
                  onClick={() => photoAction.handle(run(
                    (draft) => saveItemPhotos(draft, me, id, photos.filter((_, position) => position !== index)), { requireStorage: true },
                  ))}>
                  <Trash2 size={18} />
                </button>
              </figure>
            ))}
          </div>
        )}
      </Card>
      {item.isSerialised && (
        <Card title="Units" className="mb-4">
          {units.length === 0 ? <Empty>No units yet.</Empty> : (
            <Rows>{units.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <div className="min-w-0 flex-1 py-1"><div className="text-sm font-semibold">{u.label}</div><div className="text-xs text-muted">{u.code}</div></div>
                <StatusBadge status={u.status} />
                {u.status === "repair" && <Button variant="secondary" onClick={() => handle(run((d) => setUnitStatus(d, me, u.id, "repaired")))}>Repaired</Button>}
                {u.status === "available" && <Button variant="ghost" onClick={() => handle(run((d) => setUnitStatus(d, me, u.id, "to_repair")))}>To repair</Button>}
                {u.status !== "retired" && <Button variant="ghost" className="text-danger" onClick={() => handle(run((d) => setUnitStatus(d, me, u.id, "write_off")))}>Write off</Button>}
              </li>
            ))}</Rows>
          )}
        </Card>
      )}
      <Card title="History">
        {history.length === 0 ? <Empty>No movements yet.</Empty> : (
          <Rows>{history.map((m) => {
            const who = db.users.find((u) => u.id === m.createdBy)?.name; const b = db.bookings.find((x) => x.id === m.bookingId);
            const show = m.reason === "to_repair" || m.reason === "repaired" ? `${Math.abs(m.qtyDelta)}` : `${m.qtyDelta > 0 ? "+" : "−"}${Math.abs(m.qtyDelta)}`;
            return (
              <li key={m.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{cap(m.reason)}{m.fromRepair && <Badge>from repair</Badge>}</div>
                  <div className="text-xs text-muted">{fmtDateTime(m.createdAt)} · {who}{b && <> · <Link className="underline" href={`/bookings/${b.id}`}>{b.title}</Link></>}{m.note ? ` · ${m.note}` : ""}</div></div>
                <div className="tnum shrink-0 text-sm font-bold">{show}</div>
              </li>
            );
          })}</Rows>
        )}
      </Card>
      {modal === "adjust" && <AdjustModal id={id} onClose={() => setModal(null)} />}
      {modal === "repair" && <RepairModal id={id} max={repair} onClose={() => setModal(null)} />}
      {modal === "unit" && <UnitModal id={id} onClose={() => setModal(null)} />}
    </>
  );
}

function AdjustModal({ id, onClose }: { id: string; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run); const [qty, setQty] = useState(""); const [note, setNote] = useState(""); const { error, handle } = useAction();
  return (
    <Modal title="Adjust stock" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => adjustStock(d, me, id, Number(qty), note)), onClose); }}>
        <Field label="Change" hint="Positive to add, negative to remove."><Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Reason"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}
function RepairModal({ id, max, onClose }: { id: string; max: number; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run); const [qty, setQty] = useState(String(max)); const { error, handle } = useAction();
  return (
    <Modal title="Items in repair" onClose={onClose}>
      <div className="space-y-3">
        <Field label={`Quantity (up to ${max})`}><Input type="number" min={1} max={max} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end gap-2">
          <Button variant="danger" onClick={() => handle(run((d) => resolveRepair(d, me, id, Number(qty), "write_off")), onClose)}>Write off</Button>
          <Button onClick={() => handle(run((d) => resolveRepair(d, me, id, Number(qty), "repaired")), onClose)}>Mark repaired</Button>
        </div>
      </div>
    </Modal>
  );
}
function UnitModal({ id, onClose }: { id: string; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run); const [code, setCode] = useState(""); const [label, setLabel] = useState(""); const { error, handle } = useAction();
  return (
    <Modal title="Add unit" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => addUnit(d, me, id, code, label || code)), onClose); }}>
        <Field label="Code"><Input value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        <Field label="Label"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Add unit</Button></div>
      </form>
    </Modal>
  );
}
