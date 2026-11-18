"use client";
import { useState } from "react";
import { Button, Field, Input, Select, ShortageList, Textarea, useAction } from "@/components/ui";
import { rentalCategories } from "@/lib/rentalCategories";
import { createBooking, updateBooking, type BookingInput } from "@/lib/services/bookings";
import { useDb, useMe, useStore } from "@/lib/store";
import { inputToIso, isoToInput, istIso, istYmd } from "@/lib/time";
import type { Booking, RentalCategory, Slot } from "@/lib/types";

export function BookingForm({ booking, date, initialType = "event", onDone }: { booking?: Booking; date?: string; initialType?: Booking["type"]; onDone: (id: string) => void }) {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const slots = db.settings.slots;
  const { error, shortages, handle } = useAction();
  const startDate = date ?? istYmd();
  const fill = (ymd: string, s: Slot) => ({ start: isoToInput(istIso(ymd, slots[s].start)), end: isoToInput(istIso(ymd, slots[s].end)) });

  const [day, setDay] = useState(booking ? istYmd(booking.startAt) : startDate);
  const [rentalCategory, setRentalCategory] = useState<RentalCategory | "">(booking?.rentalCategory ?? "");
  const [slot, setSlot] = useState<Slot>(booking?.slot ?? "lunch");
  const [times, setTimes] = useState(booking ? { start: isoToInput(booking.startAt), end: isoToInput(booking.endAt) } : fill(startDate, "lunch"));
  const [f, setF] = useState({
    type: booking?.type ?? initialType, status: booking?.status ?? "tentative", title: booking?.title ?? "",
    venueName: booking?.venueName ?? "", venueAddress: booking?.venueAddress ?? "", mapUrl: booking?.mapUrl ?? "",
    customerName: booking?.customerName ?? "", customerPhone: booking?.customerPhone ?? "",
    headcount: booking?.headcount ?? 0, notes: booking?.notes ?? "",
  });
  const up = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const input: BookingInput = {
      ...f, slot, startAt: inputToIso(times.start), endAt: inputToIso(times.end), headcount: Number(f.headcount) || 0,
      rentalCategory: f.type === "rental" && rentalCategory ? rentalCategory : undefined,
    };
    const r = run((d) => booking ? updateBooking(d, me, booking.id, input) : createBooking(d, me, input));
    if (!r.ok && r.shortages?.length && booking) useStore.getState().raiseConflict(booking.id, `${booking.title}: new times are short on ${r.shortages.map((s) => s.itemName).join(", ")}`);
    handle(r, () => onDone(r.ok && r.id ? r.id : booking!.id));
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type"><Select value={f.type} onValueChange={(value) => up("type", value as Booking["type"])}><option value="event">Event</option><option value="rental">Rental</option></Select></Field>
        {f.type === "rental" && <Field label="Rental category">
          <Select required value={rentalCategory} onValueChange={(value) => setRentalCategory(value as RentalCategory | "")}>
            <option value="">Choose a category</option>
            {rentalCategories.map((category) => <option key={category}>{category}</option>)}
          </Select>
        </Field>}
        {booking ? null : (
          <Field label="Status" hint="Tentative doesn't block stock. Allocate first, then confirm to re-check it.">
            <Select value={f.status} onValueChange={(value) => up("status", value as Booking["status"])}><option value="tentative">Tentative</option><option value="confirmed">Confirmed</option></Select>
          </Field>
        )}
        <Field label="Date"><Input type="date" value={day} onChange={(e) => { if (!e.target.value) return; setDay(e.target.value); setTimes(fill(e.target.value, slot)); }} /></Field>
        <Field label="Slot"><Select value={slot} onValueChange={(value) => { const s = value as Slot; setSlot(s); setTimes(fill(day, s)); }}>
          {(["breakfast", "lunch", "dinner"] as Slot[]).map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)} ({slots[s].start}–{slots[s].end})</option>)}
        </Select></Field>
        <Field label="Start"><Input type="datetime-local" value={times.start} onChange={(e) => setTimes((t) => ({ ...t, start: e.target.value }))} /></Field>
        <Field label="End" hint="Can span several days."><Input type="datetime-local" min={times.start} value={times.end} onChange={(e) => setTimes((t) => ({ ...t, end: e.target.value }))} /></Field>
      </div>
      <Field label="Party name"><Input value={f.title} onChange={(e) => up("title", e.target.value)} placeholder="e.g. Wedding Reception" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Venue name"><Input value={f.venueName} onChange={(e) => up("venueName", e.target.value)} /></Field>
        <Field label="Head-count"><Input type="number" min={0} value={f.headcount} onChange={(e) => up("headcount", Number(e.target.value))} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.venueAddress} onChange={(e) => up("venueAddress", e.target.value)} /></Field>
        <Field label="Map link" className="sm:col-span-2"><Input type="url" value={f.mapUrl} onChange={(e) => up("mapUrl", e.target.value)} placeholder="https://maps.google.com/…" /></Field>
        <Field label="Customer name"><Input value={f.customerName} onChange={(e) => up("customerName", e.target.value)} /></Field>
        <Field label="Customer phone"><Input inputMode="tel" value={f.customerPhone} onChange={(e) => up("customerPhone", e.target.value)} /></Field>
      </div>
      <Field label="Notes"><Textarea rows={3} value={f.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
      {error && <div role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}{shortages.length > 0 && <ShortageList shortages={shortages} />}</div>}
      <div className="flex justify-end"><Button type="submit">{booking ? "Save changes" : "Save booking"}</Button></div>
    </form>
  );
}
