"use client";
import { useState } from "react";
import { useOperation } from "@/components/Feedback";
import { features } from "@/lib/features";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { supportsDelegation } from "@/lib/permissions";
import { useApi, useMe, useWrite } from "@/lib/api/hooks";
import type { Schema, Response } from "@/lib/api/types";
import { Loading, Failure, compact } from "@/components/live/common";

import { addDays, inputToIso, isoToInput, istIso, istYmd } from "@/lib/time";
import type { Booking } from "@/lib/api/types";
type Slot = "breakfast" | "lunch" | "dinner";

export function BookingForm({
  booking,
  date,
  initialType = "event",
  onDone,
}: {
  booking?: Booking;
  date?: string;
  initialType?: Booking["type"];
  onDone: (id: string) => void;
}) {
  const me = useMe();
  const settings = useApi<Pick<Schema<"Settings">, "slots" | "timeZone">>(
    supportsDelegation(me) ? "/bookings/form-options" : "/settings",
  );
  if (settings.isPending) return <Loading />;
  if (settings.isError)
    return <Failure error={settings.error} retry={() => settings.refetch()} />;
  return (
    <BookingFormInner
      key={booking?.id ?? date ?? "new"}
      booking={booking}
      date={date}
      initialType={initialType}
      onDone={onDone}
      slots={settings.data!.slots}
    />
  );
}
function BookingFormInner({
  booking,
  date,
  initialType = "event",
  onDone,
  slots,
}: {
  booking?: Booking;
  date?: string;
  initialType?: Booking["type"];
  onDone: (id: string) => void;
  slots: Schema<"Settings">["slots"];
}) {
  const action = useWrite();
  const operation = useOperation();
  const [error, setError] = useState<unknown>(null);
  const startDate = date ?? istYmd();
  const fill = (ymd: string, s: Slot) => ({
    start: isoToInput(istIso(ymd, slots[s].start)),
    end: isoToInput(istIso(ymd, slots[s].end)),
  });

  const [slot, setSlot] = useState<Slot>(booking?.slot ?? "lunch");
  const [times, setTimes] = useState(
    booking
      ? { start: isoToInput(booking.startAt), end: isoToInput(booking.endAt) }
      : fill(startDate, "lunch"),
  );
  const changeStart = (start: string) => {
    setTimes((current) => {
      const oldDate = current.start.slice(0, 10);
      const newDate = start.slice(0, 10);
      const endDate = current.end.slice(0, 10);
      if (!oldDate || !newDate || !endDate || oldDate === newDate)
        return { ...current, start };
      // Move the window together when its start day changes, retaining multi-day spans.
      const span = Math.round(
        (Date.parse(endDate) - Date.parse(oldDate)) / 86400000,
      );
      return {
        start,
        end:
          span >= 0
            ? `${addDays(newDate, span)}${current.end.slice(10)}`
            : current.end,
      };
    });
  };
  const [f, setF] = useState({
    type: booking?.type ?? initialType,
    status: booking?.status ?? "tentative",
    title: booking?.title ?? "",
    venueName: booking?.venueName ?? "",
    venueAddress: booking?.venueAddress ?? "",
    mapUrl: booking?.mapUrl ?? "",
    customerName: booking?.customerName ?? "",
    customerPhone: booking?.customerPhone ?? "",
    headcount: booking?.headcount ?? 0,
    notes: booking?.notes ?? "",
    rentalCategory: booking?.rentalCategory ?? "",
  });
  const up = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((x) => ({ ...x, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (operation.isRunning()) return;
    setError(null);
    try {
      await operation.run(
        async () => {
          const input = compact({
            ...f,
            slot,
            startAt: inputToIso(times.start),
            endAt: inputToIso(times.end),
            headcount: Number(f.headcount) || 0,
          });
          const { status, ...patch } = input;
          const r = await action.write<Response<Booking>>(
            booking ? "PATCH" : "POST",
            booking ? `/bookings/${booking.id}` : "/bookings",
            booking ? patch : input,
          );
          if (r) onDone(r.data.id);
        },
        booking ? "Changes saved." : "Booking saved.",
      );
    } catch (error) {
      setError(error);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={operation.pending} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Type">
            <Select
              value={f.type}
              onChange={(e) => up("type", e.target.value as Booking["type"])}
            >
              <option value="event">Event</option>
              <option value="rental">Rental</option>
            </Select>
          </Field>
          {booking ? null : (
            <Field
              label="Status"
              hint="Tentative doesn't block stock. Allocate first, then confirm to re-check it."
            >
              <Select
                value={f.status}
                onChange={(e) =>
                  up("status", e.target.value as Booking["status"])
                }
              >
                <option value="tentative">Tentative</option>
                <option value="confirmed">Confirmed</option>
              </Select>
            </Field>
          )}
          {features.standaloneBookingDate && (
            <Field label="Date">
              <Input
                type="date"
                value={times.start.slice(0, 10)}
                onChange={(e) => {
                  if (!e.target.value) return;
                  changeStart(
                    `${e.target.value}${times.start.slice(10) || `T${slots[slot].start}`}`,
                  );
                }}
              />
            </Field>
          )}
          <Field label="Slot">
            <Select
              value={slot}
              onChange={(e) => {
                const s = e.target.value as Slot;
                setSlot(s);
                setTimes((current) => {
                  const day = current.start.slice(0, 10) || startDate;
                  const endDay = current.end.slice(0, 10);
                  return {
                    ...fill(day, s),
                    end: isoToInput(
                      istIso(endDay >= day ? endDay : day, slots[s].end),
                    ),
                  };
                });
              }}
            >
              {(["breakfast", "lunch", "dinner"] as Slot[]).map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)} ({slots[s].start}–
                  {slots[s].end})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Start date and time">
            <Input
              required
              type="datetime-local"
              value={times.start}
              onChange={(e) => changeStart(e.target.value)}
            />
          </Field>
          <Field label="End date and time" hint="Can span several days.">
            <Input
              required
              type="datetime-local"
              min={times.start}
              value={times.end}
              onChange={(e) => setTimes((t) => ({ ...t, end: e.target.value }))}
            />
          </Field>
        </div>
        <Field label="Party name">
          <Input
            required
            maxLength={200}
            value={f.title}
            onChange={(e) => up("title", e.target.value)}
            placeholder="e.g. Wedding Reception"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Venue name">
            <Input
              value={f.venueName}
              onChange={(e) => up("venueName", e.target.value)}
            />
          </Field>
          <Field label="Head-count">
            <Input
              type="number"
              min={0}
              value={f.headcount}
              onChange={(e) => up("headcount", Number(e.target.value))}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <Input
              value={f.venueAddress}
              onChange={(e) => up("venueAddress", e.target.value)}
            />
          </Field>
          <Field label="Map link" className="sm:col-span-2">
            <Input
              type="url"
              value={f.mapUrl}
              onChange={(e) => up("mapUrl", e.target.value)}
              placeholder="https://maps.google.com/…"
            />
          </Field>
          <Field label="Customer name">
            <Input
              value={f.customerName}
              onChange={(e) => up("customerName", e.target.value)}
            />
          </Field>
          <Field
            label="Customer phone"
            hint={
              f.type === "event"
                ? "Use the customer's WhatsApp number. Add the country code for numbers outside India."
                : undefined
            }
          >
            <Input
              type="tel"
              value={f.customerPhone}
              onChange={(e) => up("customerPhone", e.target.value)}
            />
          </Field>
        </div>
        {f.type === "rental" && (
          <Field label="Rental category">
            <Select
              value={f.rentalCategory}
              onChange={(e) => up("rentalCategory", e.target.value)}
            >
              <option value="" disabled={!!booking?.rentalCategory}>
                Uncategorized
              </option>
              {[
                "furniture",
                "lighting",
                "audio",
                "decor",
                "linen",
                "power",
                "mixed_equipment",
                "other",
              ].map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, " ")}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Notes">
          <Textarea
            rows={3}
            value={f.notes}
            onChange={(e) => up("notes", e.target.value)}
          />
        </Field>
        {error != null && <Failure error={error} />}
        <div className="flex justify-end">
          <Button type="submit" loading={operation.pending}>
            {booking ? "Save changes" : "Save booking"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
