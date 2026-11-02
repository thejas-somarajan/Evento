"use client";
import { CalendarSearch, Package } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Select, useAction } from "@/components/ui";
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
      <PageTitle title="Stock" sub="See what is free for any date and time." action={<Button onClick={() => setAdding(true)}>+ Add item</Button>} />
      <Card className="mb-4" icon={CalendarSearch} title="Check availability" hint="Choose when you need the items.">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          <Field label="From"><Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Search"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name" /></Field>
        </div>
        {!valid && <p className="px-4 pb-4 text-sm text-danger">The To time must be after the From time.</p>}
      </Card>
      <Card icon={Package} title="All items" hint="The bar shows how much is free and how much is held for bookings." action={
        <span className="flex gap-3 text-xs text-muted">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[#5b4fe8]" />Free</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[#ee8a3c]" />Held</span>
        </span>
      }>
        {rows.length === 0 ? <Empty icon={Package}>No items match.</Empty> : (
          <Rows>
            {rows.map(({ item, a }) => {
              const free = a ? Math.max(0, a.available) : 0; const held = a?.allocated ?? 0; const total = Math.max(1, free + held);
              return (
                <li key={item.id}>
                  <Link href={`/stock/${item.id}`} className="block px-4 py-3 hover:bg-paper">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">{item.name}{item.isSerialised && <Badge tone="info">Serialised</Badge>}{a && a.onHand - a.inRepair < item.lowStockThreshold && <Badge tone="danger">Low stock</Badge>}</div>
                        <div className="tnum mt-0.5 text-xs text-muted">{item.category} · {a?.onHand ?? 0} on hand · {held} held{a?.inRepair ? ` · ${a.inRepair} in repair` : ""}</div>
                      </div>
                      <div className="shrink-0 text-right"><div className="tnum text-lg font-extrabold leading-none">{a ? free : "–"}</div><div className="text-xs text-muted">free</div></div>
                    </div>
                    <div aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-paper">
                      {free > 0 && <div className="rounded-full bg-[#5b4fe8]" style={{ width: `${(free / total) * 100}%` }} />}
                      {held > 0 && <div className="rounded-full bg-[#ee8a3c]" style={{ width: `${(held / total) * 100}%` }} />}
                    </div>
                  </Link>
                </li>
              );
            })}
          </Rows>
        )}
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
