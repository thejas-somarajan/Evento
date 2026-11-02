"use client";
import { LogIn, LogOut } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field, Select, useAction } from "@/components/ui";
import { bookingForWorker } from "@/lib/serializers";
import { bookingsForDay, checkIn, checkOut, openCheckIn } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime, istTime, istYmd } from "@/lib/time";

/** ATT-01, ATT-02: one tap; choose the booking only when there are two. */
export function CheckInCard() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const open = openCheckIn(db, me.id);
  const today = bookingsForDay(db, me.id, istYmd()).map(bookingForWorker);
  const [choice, setChoice] = useState("");
  const { error, handle } = useAction();
  const taggedTo = open?.bookingId && db.bookings.find((b) => b.id === open.bookingId);
  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-4">
      {!open && today.length > 1 && (
        <Field label="Which booking are you checking in for?">
          <Select value={choice} onChange={(e) => setChoice(e.target.value)}><option value="">Choose…</option>{today.map((b) => <option key={b.id} value={b.id}>{istTime(b.startAt)}: {b.title}</option>)}</Select>
        </Field>
      )}
      <ErrorBox>{error}</ErrorBox>
      <button type="button" onClick={() => handle(run((d) => open ? checkOut(d, me) : checkIn(d, me, choice || undefined)))}
        className={`flex min-h-16 w-full items-center justify-center gap-2 rounded-xl text-lg font-bold text-white ${open ? "bg-ink hover:bg-black" : "bg-brand hover:bg-brand-dark"}`}>
        {open ? <LogOut size={22} /> : <LogIn size={22} />}{open ? "CHECK OUT" : "CHECK IN"}
      </button>
      {open && <p className="text-center text-sm text-muted">Checked in {fmtDateTime(open.checkInAt)}{taggedTo ? ` for the job at ${taggedTo.venueName}` : ""}</p>}
    </div>
  );
}
