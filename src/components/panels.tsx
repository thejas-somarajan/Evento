"use client";
import clsx from "clsx";
import { Check, ExternalLink, Star, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Badge, Button, Card, ConfirmModal, Empty, ErrorBox, Field, Input, Modal, PhotoPicker, Rows, Select, ShortageList, StatusBadge, useAction } from "@/components/ui";
import { samplePhoto } from "@/lib/seed";
import { can } from "@/lib/policy";
import { availability, backToBack, freeUnits } from "@/lib/services/availability";
import { assignStaff, removeAllocation, setAllocation, setDispatched, unassignStaff } from "@/lib/services/bookings";
import { submitChecklist, type ChecklistLineInput } from "@/lib/services/checklist";
import { addPhoto, deletePhoto, setGallery, toggleSelected } from "@/lib/services/photos";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";
import type { Booking, BookingItem } from "@/lib/types";
import type { WorkerBooking } from "@/lib/serializers";

type AnyBooking = Booking | WorkerBooking;

/** Item lines with dispatch ticks for whoever can tick. Others see them read-only (ALLOC-05). */
export function DispatchList({ booking }: { booking: AnyBooking }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const full = db.bookings.find((b) => b.id === booking.id)!;
  const canTick = can(db, me, "dispatch.tick", full) && full.status === "confirmed";
  const canEdit = can(db, me, "stock.allocate") && (full.status === "confirmed" || full.status === "tentative");
  const lines = db.bookingItems.filter((l) => l.bookingId === booking.id);
  const { error, handle } = useAction();
  if (!lines.length) return <Empty>No items allocated yet.</Empty>;
  return (
    <>
      {error && <div className="p-3"><ErrorBox>{error}</ErrorBox></div>}
      <Rows>
        {lines.map((l) => {
          const item = db.stockItems.find((i) => i.id === l.stockItemId)!;
          const units = l.unitIds.map((id) => db.stockUnits.find((u) => u.id === id)?.label).filter(Boolean).join(", ");
          const by = db.users.find((u) => u.id === l.dispatchedBy)?.name;
          return (
            <li key={l.id} className="flex items-center gap-3 px-4 py-2">
              {canTick && l.dispatchStatus !== "returned" && (
                <button type="button" role="checkbox" aria-checked={l.dispatchStatus === "dispatched"} aria-label={`Dispatched: ${item.name}`}
                  onClick={() => handle(run((d) => setDispatched(d, me, l.id, l.dispatchStatus !== "dispatched")))}
                  className="flex size-11 shrink-0 items-center justify-center">
                  <span className={clsx("flex size-6 items-center justify-center rounded-md border-2", l.dispatchStatus === "dispatched" ? "border-brand bg-brand text-white" : "border-line bg-white")}>{l.dispatchStatus === "dispatched" && <Check size={15} strokeWidth={3} />}</span>
                </button>
              )}
              <div className="min-w-0 flex-1 py-1">
                <div className="text-sm font-semibold">{item.name} <span className="tnum font-normal text-muted">× {l.qty} {item.unit}</span></div>
                {units && <div className="text-xs text-muted">{units}</div>}
                {l.dispatchedAt && l.dispatchStatus === "dispatched" && <div className="text-xs text-muted">Sent {fmtDateTime(l.dispatchedAt)}{by ? ` by ${by}` : ""}</div>}
              </div>
              <StatusBadge status={l.dispatchStatus} />
              {canEdit && l.dispatchStatus === "pending" && (
                <button type="button" aria-label={`Remove ${item.name}`} onClick={() => handle(run((d) => removeAllocation(d, me, l.id)))} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-black/5"><Trash2 size={16} /></button>
              )}
            </li>
          );
        })}
      </Rows>
    </>
  );
}

/** ALLOC-01: free quantity for the booking's window is shown while typing. */
export function AllocateModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const items = db.stockItems.filter((i) => i.active);
  const [itemId, setItemId] = useState(items[0]?.id ?? ""); const [qty, setQty] = useState(""); const [units, setUnits] = useState<string[]>([]);
  const { error, shortages, handle } = useAction();
  const item = items.find((i) => i.id === itemId);
  const now = useMemo(() => new Date(), []);
  const a = item ? availability(db, item.id, booking.startAt, booking.endAt, now, booking.id) : null;
  const free = item?.isSerialised ? freeUnits(db, item.id, booking.startAt, booking.endAt, now, booking.id) : [];
  const b2b = item ? backToBack(db, item.id, booking.startAt, now, booking.id) : [];
  const wanted = item?.isSerialised ? units.length : Number(qty) || 0;
  const over = a ? wanted > a.available : false;
  return (
    <Modal title="Allocate stock" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const r = run((d) => setAllocation(d, me, booking.id, itemId, Number(qty), units));
        if (!r.ok && r.shortages?.length) useStore.getState().raiseConflict(booking.id, `${booking.title}: short on ${r.shortages.map((s) => s.itemName).join(", ")}`);
        handle(r, onClose);
      }}>
        <Field label="Item"><Select value={itemId} onChange={(e) => { setItemId(e.target.value); setUnits([]); setQty(""); }}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Field>
        {item?.isSerialised ? (
          <fieldset><legend className="mb-1 text-sm font-semibold">Pick units</legend>
            {free.length === 0 && <p className="text-sm text-danger">No units free for this window.</p>}
            {free.map((u) => (
              <label key={u.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-[#4338ca]" checked={units.includes(u.id)} onChange={(e) => setUnits((x) => e.target.checked ? [...x, u.id] : x.filter((y) => y !== u.id))} />{u.label} <span className="text-muted">({u.code})</span></label>
            ))}
          </fieldset>
        ) : (
          <Field label="Quantity"><Input type="number" min={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        )}
        {a && (
          <div className={clsx("rounded-lg p-3 text-sm", over ? "bg-danger-soft" : "bg-paper")}>
            <div className="tnum font-semibold">{Math.max(0, a.available)} {item?.unit} free for this window</div>
            <div className="tnum text-xs text-muted">{a.onHand} on hand · {a.allocated} allocated · {a.inRepair} in repair</div>
            {a.holders.length > 0 && <ul className="mt-1 text-xs text-muted">{a.holders.map((h) => <li key={h.bookingId}>{h.title}: {h.qty}</li>)}</ul>}
            {over && booking.status === "tentative" && <p className="mt-1 text-xs font-semibold text-danger">Allowed while Tentative, but confirmation will be blocked unless stock frees up.</p>}
          </div>
        )}
        {b2b.length > 0 && <p className="rounded-lg bg-gold-soft p-3 text-sm text-[#7a5213]">Back-to-back: this depends on the return from {b2b.map((x) => `${x.title} (ends ${fmtDateTime(x.endAt)})`).join(", ")}.</p>}
        {error && <div role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}{shortages.length > 0 && <ShortageList shortages={shortages} />}</div>}
        <div className="flex justify-end"><Button type="submit">Allocate</Button></div>
      </form>
    </Modal>
  );
}

export function StaffPanel({ booking }: { booking: Booking }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [open, setOpen] = useState(false);
  const canAssign = can(db, me, "staff.assign") && booking.status !== "completed" && booking.status !== "cancelled";
  const staff = db.bookingStaff.filter((s) => s.bookingId === booking.id).sort((a, b) => Number(b.isLead) - Number(a.isLead));
  return (
    <Card title="Staff" action={canAssign && <Button variant="secondary" onClick={() => setOpen(true)}>+ Assign</Button>}>
      {staff.length === 0 ? <Empty>{booking.type === "rental" ? "Staff are optional on a rental." : "No one assigned yet."}</Empty> : (
        <Rows>
          {staff.map((s) => {
            const u = db.users.find((x) => x.id === s.userId)!; const role = db.assignmentRoles.find((r) => r.id === s.assignmentRoleId);
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2">
                <Avatar name={u.name} size="sm" />
                <div className="min-w-0 flex-1 py-1"><div className="flex items-center gap-1.5 text-sm font-semibold">{u.name}{s.isLead && <Star size={14} className="shrink-0 fill-spark text-spark" aria-label="Team lead" />}</div><div className="text-xs text-muted">{s.isLead ? "Lead · " : ""}{role?.name} · {u.workerType === "temporary" ? "Temp" : "Permanent"}</div></div>
                {canAssign && <button type="button" aria-label={`Remove ${u.name}`} onClick={() => run((d) => unassignStaff(d, me, s.id))} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-black/5"><Trash2 size={16} /></button>}
              </li>
            );
          })}
        </Rows>
      )}
      {open && <AssignModal booking={booking} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function AssignModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const people = db.users.filter((u) => u.status === "active" && u.role === "worker" && !db.bookingStaff.some((s) => s.bookingId === booking.id && s.userId === u.id));
  const roles = db.assignmentRoles.filter((r) => r.active);
  const [userId, setUserId] = useState(people[0]?.id ?? ""); const [roleId, setRoleId] = useState(roles[0]?.id ?? ""); const [lead, setLead] = useState(false);
  const { error, handle } = useAction();
  const person = people.find((p) => p.id === userId);
  const currentLead = db.bookingStaff.find((s) => s.bookingId === booking.id && s.isLead);
  return (
    <Modal title="Assign staff" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => assignStaff(d, me, booking.id, userId, roleId, lead)), onClose); }}>
        <Field label="Worker"><Select value={userId} onChange={(e) => { setUserId(e.target.value); setLead(false); }}>{people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.workerType === "temporary" ? "Temp" : "Permanent"})</option>)}</Select></Field>
        <Field label="Role"><Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
        {person?.workerType === "permanent" && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[#4338ca]" checked={lead} onChange={(e) => setLead(e.target.checked)} />Make team lead{currentLead ? <span className="font-normal text-muted">(replaces {db.users.find((u) => u.id === currentLead.userId)?.name})</span> : null}</label>
        )}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit" disabled={!userId}>Assign</Button></div>
      </form>
    </Modal>
  );
}

type UnitOutcome = "returned" | "damaged" | "missing";

/** ALLOC-06 to 08 */
export function ChecklistPanel({ booking }: { booking: AnyBooking }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const full = db.bookings.find((b) => b.id === booking.id)!;
  const lines = db.bookingItems.filter((l) => l.bookingId === booking.id);
  const submitted = db.checklists.find((c) => c.bookingId === booking.id);
  const [state, setState] = useState<Record<string, { returned: string; damaged: string; missing: string; note: string; photos: string[]; units: Record<string, UnitOutcome> }>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, { returned: String(l.qty), damaged: "0", missing: "0", note: "", photos: [], units: Object.fromEntries(l.unitIds.map((u) => [u, "returned" as UnitOutcome])) }])));
  const [ask, setAsk] = useState(false);
  const { error, handle } = useAction();

  if (submitted) {
    return (
      <Card title="Return checklist" action={<Badge tone="ok">Submitted {fmtDateTime(submitted.submittedAt)}</Badge>}>
        <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2 font-semibold">Item</th><th className="px-2 font-semibold">Sent</th><th className="px-2 font-semibold">Returned</th><th className="px-2 font-semibold">Damaged</th><th className="px-2 font-semibold">Missing</th></tr></thead>
          <tbody className="divide-y divide-line">
            {lines.map((l) => { const r = db.returnLines.find((x) => x.bookingItemId === l.id); return (
              <tr key={l.id}><td className="px-4 py-2 font-semibold">{db.stockItems.find((i) => i.id === l.stockItemId)?.name}{r?.note && <div className="text-xs font-normal text-muted">{r.note}</div>}</td><td className="tnum px-2">{l.qty}</td><td className="tnum px-2">{r?.returnedQty}</td><td className="tnum px-2">{r?.damagedQty}</td><td className="tnum px-2">{r?.missingQty}</td></tr>
            ); })}
          </tbody>
        </table></div>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">Submitted by {db.users.find((u) => u.id === submitted.submittedBy)?.name}</p>
      </Card>
    );
  }
  if (full.status === "cancelled") return <Card title="Return checklist"><Empty>This booking was cancelled, so its stock has been released.</Empty></Card>;
  if (full.status === "tentative") return <Card title="Return checklist"><Empty>The checklist opens after the booking is confirmed and has started.</Empty></Card>;
  if (!can(db, me, "checklist.submit", full)) return <Card title="Return checklist"><Empty>Only the team lead, Manager or Owner can submit this.</Empty></Card>;
  if (+new Date(full.startAt) > Date.now()) return <Card title="Return checklist"><Empty>The checklist opens when the booking starts.</Empty></Card>;

  const toInput = (): ChecklistLineInput[] => lines.map((l) => {
    const s = state[l.id];
    if (l.unitIds.length) {
      const by = (o: UnitOutcome) => l.unitIds.filter((u) => s.units[u] === o);
      return { lineId: l.id, returned: by("returned").length, damaged: by("damaged").length, missing: by("missing").length, note: s.note, photos: s.photos, damagedUnitIds: by("damaged"), missingUnitIds: by("missing") };
    }
    return { lineId: l.id, returned: Number(s.returned), damaged: Number(s.damaged), missing: Number(s.missing), note: s.note, photos: s.photos };
  });
  const up = (id: string, patch: Partial<(typeof state)[string]>) => setState((x) => ({ ...x, [id]: { ...x[id], ...patch } }));

  return (
    <Card title="Return checklist">
      <div className="divide-y divide-line">
        {lines.length === 0 && <Empty>No items on this booking. Submit to complete it.</Empty>}
        {lines.map((l: BookingItem) => {
          const item = db.stockItems.find((i) => i.id === l.stockItemId)!; const s = state[l.id];
          const input = toInput().find((i) => i.lineId === l.id)!;
          const total = input.returned + input.damaged + input.missing;
          const needsPhoto = input.damaged + input.missing > 0;
          return (
            <div key={l.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">{item.name} <span className="tnum font-normal text-muted">· Sent {l.qty}</span></div>
                <Badge tone={total === l.qty ? "ok" : "danger"}><span className="tnum">{total} of {l.qty}</span></Badge>
              </div>
              {l.unitIds.length ? l.unitIds.map((u) => (
                <Field key={u} label={db.stockUnits.find((x) => x.id === u)?.label ?? u}>
                  <Select value={s.units[u]} onChange={(e) => up(l.id, { units: { ...s.units, [u]: e.target.value as UnitOutcome } })}><option value="returned">Returned</option><option value="damaged">Damaged (goes to repair)</option><option value="missing">Missing (leaves stock)</option></Select>
                </Field>
              )) : (
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Returned"><Input type="number" min={0} inputMode="numeric" aria-label={`${item.name} returned`} value={s.returned} onChange={(e) => up(l.id, { returned: e.target.value })} /></Field>
                  <Field label="Damaged"><Input type="number" min={0} inputMode="numeric" aria-label={`${item.name} damaged`} value={s.damaged} onChange={(e) => up(l.id, { damaged: e.target.value })} /></Field>
                  <Field label="Missing"><Input type="number" min={0} inputMode="numeric" aria-label={`${item.name} missing`} value={s.missing} onChange={(e) => up(l.id, { missing: e.target.value })} /></Field>
                </div>
              )}
              {needsPhoto && (
                <div className="space-y-2 rounded-lg bg-paper p-3">
                  <div className="text-sm font-semibold">Photo required</div>
                  <PhotoPicker value={s.photos} multiple sampleLabel={`${item.name} damage`} onChange={(photos) => up(l.id, { photos })} />
                  <Field label="Note (optional)"><Input value={s.note} onChange={(e) => up(l.id, { note: e.target.value })} /></Field>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="space-y-2 border-t border-line p-4">
        <ErrorBox>{error}</ErrorBox>
        <Button className="w-full sm:w-auto" onClick={() => setAsk(true)}>Submit checklist</Button>
      </div>
      {ask && (
        <ConfirmModal title="Submit checklist?" confirmLabel="Submit and release stock" onClose={() => setAsk(false)}
          body="This writes the damaged and missing counts to stock, releases the rest, and marks the booking Completed. It can't be undone here."
          onConfirm={() => { setAsk(false); handle(run((d) => submitChecklist(d, me, booking.id, toInput()))); }} />
      )}
    </Card>
  );
}

export function PhotosPanel({ booking }: { booking: AnyBooking }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const full = db.bookings.find((b) => b.id === booking.id)!;
  const canUpload = can(db, me, "photo.upload", full); const owner = can(db, me, "gallery.manage");
  const photos = db.photos.filter((p) => p.bookingId === booking.id && p.kind !== "bill");
  const [kind, setKind] = useState<"gallery" | "work">("gallery");
  const [copied, setCopied] = useState(false);
  const link = db.galleryLinks.find((g) => g.bookingId === booking.id);
  const url = link && typeof window !== "undefined" ? `${window.location.origin}/g/${link.token}` : "";
  const selected = photos.filter((p) => p.selected).length;
  return (
    <div className="space-y-4">
      {owner && (
        <Card title="Customer gallery link" action={<Badge tone={link?.enabled ? "ok" : "neutral"}>{link?.enabled ? "On" : "Off"}</Badge>}>
          <div className="space-y-3 p-4">
            <p className="text-sm text-muted">{selected} photo{selected === 1 ? "" : "s"} selected. The customer sees those photos, the booking title and the date, and nothing else.</p>
            {link?.enabled && <p className="break-all rounded-lg bg-paper p-2 text-xs">{url}</p>}
            <div className="flex flex-wrap gap-2">
              {link?.enabled ? (
                <>
                  <Button onClick={async () => {
                    if (navigator.share) { try { await navigator.share({ title: full.title, url }); } catch { /* share sheet closed */ } }
                    else { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked; the link is visible above */ } }
                  }}>{copied ? "Copied" : "Share link"}</Button>
                  <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-sm font-semibold hover:bg-paper">Open <ExternalLink size={14} /></a>
                  <Button variant="secondary" onClick={() => run((d) => setGallery(d, me, booking.id, "regenerate"))}>New link</Button>
                  <Button variant="danger" onClick={() => run((d) => setGallery(d, me, booking.id, "off"))}>Turn off</Button>
                </>
              ) : <Button onClick={() => run((d) => setGallery(d, me, booking.id, "on"))}>Turn on link</Button>}
            </div>
          </div>
        </Card>
      )}
      <Card title="Photos" action={canUpload && (
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Photo kind" className="w-auto" value={kind} onChange={(e) => setKind(e.target.value as "gallery" | "work")}><option value="gallery">Gallery</option><option value="work">Work</option></Select>
          <PhotoPicker label="Upload" value={[]} sampleLabel={kind === "gallery" ? "Event moment" : "Work in progress"} onChange={(v) => { if (v[0]) run((d) => addPhoto(d, me, booking.id, kind, v[0] || samplePhoto("Photo"))); }} />
        </div>
      )}>
        {photos.length === 0 ? <Empty>No photos yet.</Empty> : (
          <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((p) => (
              <figure key={p.id} className="overflow-hidden rounded-lg border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={`${p.kind} photo`} className="aspect-[4/3] w-full object-cover" />
                <figcaption className="flex min-h-11 flex-wrap items-center justify-between gap-1 px-2 py-1 text-xs">
                  <Badge tone={p.kind === "gallery" ? "brand" : p.kind === "damage" ? "danger" : "neutral"}>{p.kind}</Badge>
                  <span className="flex items-center gap-1">
                    {owner && p.kind === "gallery" && <label className="flex min-h-11 items-center gap-1 font-semibold"><input type="checkbox" className="size-4 accent-[#4338ca]" checked={p.selected} onChange={() => run((d) => toggleSelected(d, me, p.id))} />Select</label>}
                    {canUpload && p.kind !== "damage" && <button type="button" aria-label="Delete photo" onClick={() => run((d) => deletePhoto(d, me, p.id))} className="flex size-11 items-center justify-center rounded text-muted hover:bg-black/5"><Trash2 size={14} /></button>}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
