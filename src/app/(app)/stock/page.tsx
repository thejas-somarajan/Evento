"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Select, useAction } from "@/components/ui";
import { can } from "@/lib/policy";
import { availability } from "@/lib/services/availability";
import { saveItem } from "@/lib/services/stock";
import { useDb, useMe, useStore } from "@/lib/store";
import { inputToIso, isoToInput } from "@/lib/time";

export default function StockPage() {
  const db = useDb(); const me = useMe()!;
  const now = useMemo(() => new Date(), []);
  const [from, setFrom] = useState(() => isoToInput(now.toISOString()));
  const [to, setTo] = useState(() => isoToInput(new Date(+now + 86_400_000).toISOString()));
  const [adding, setAdding] = useState(false); const [q, setQ] = useState("");
  if (!can(db, me, "stock.manage")) return <NotAllowed />;
  const valid = from && to && to > from;
  const rows = db.stockItems.filter((i) => i.active && i.name.toLowerCase().includes(q.toLowerCase())).map((i) => ({
    item: i, a: valid ? availability(db, i.id, inputToIso(from), inputToIso(to), now) : null,
  }));
  return (
    <>
      <PageTitle title="Stock" sub="Choose a window to see what is free, allocated and in repair." action={<Button onClick={() => setAdding(true)}>+ Add item</Button>} />
      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="From"><Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Search"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name" /></Field>
        </div>
        {!valid && <p className="mt-2 text-sm text-danger">The To time must be after the From time.</p>}
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted"><tr>
              <th className="px-4 py-2 font-semibold">Item</th><th className="px-2 font-semibold">Category</th>
              <th className="px-2 text-right font-semibold">On hand</th><th className="px-2 text-right font-semibold">Allocated</th><th className="px-2 text-right font-semibold">In repair</th><th className="px-4 text-right font-semibold">Free</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ item, a }) => (
                <tr key={item.id} className="hover:bg-paper">
                  <td className="px-4 py-2"><Link href={`/stock/${item.id}`} className="flex min-h-11 flex-wrap items-center gap-2 font-semibold text-brand underline">{item.name}{item.isSerialised && <Badge tone="info">Serialised</Badge>}{a && a.onHand - a.inRepair < item.lowStockThreshold && <Badge tone="danger">Low</Badge>}</Link></td>
                  <td className="px-2 text-muted">{item.category}</td>
                  <td className="tnum px-2 text-right">{a?.onHand}</td><td className="tnum px-2 text-right">{a?.allocated}</td><td className="tnum px-2 text-right">{a?.inRepair}</td>
                  <td className="tnum px-4 text-right font-bold">{a ? Math.max(0, a.available) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted">No items match.</p>}
      </Card>
      {adding && <AddItem onClose={() => setAdding(false)} />}
    </>
  );
}

function AddItem({ onClose }: { onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run);
  const [f, setF] = useState({ name: "", category: "", unit: "pcs", threshold: "5", kind: "quantity", opening: "" });
  const { error, handle } = useAction();
  return (
    <Modal title="Add stock item" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        handle(run((d) => saveItem(d, me, { name: f.name, category: f.category, unit: f.unit, isSerialised: f.kind === "serialised", lowStockThreshold: Number(f.threshold) || 0, openingQty: Number(f.opening) || 0 })), onClose);
      }}>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          <Field label="Unit"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
          <Field label="Low-stock threshold"><Input type="number" min={0} value={f.threshold} onChange={(e) => setF({ ...f, threshold: e.target.value })} /></Field>
          <Field label="Tracking"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="quantity">By quantity</option><option value="serialised">Serialised units</option></Select></Field>
        </div>
        {f.kind === "quantity" ? <Field label="Opening quantity"><Input type="number" min={0} value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} /></Field> : <p className="text-sm text-muted">Add the units on the item&apos;s page after saving.</p>}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">Save item</Button></div>
      </form>
    </Modal>
  );
}
