"use client";
import { CircleDot, LogIn, LogOut } from "lucide-react";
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
    <div className="space-y-3 rounded-2xl border border-line bg-white p-4 shadow-card">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <CircleDot size={20} className={open ? "text-ok" : "text-faint"} />
        {open ? `You are checked in, since ${fmtDateTime(open.checkInAt)}${taggedTo ? ` at ${taggedTo.venueName}` : ""}` : "You are not checked in"}
      </p>
      {!open && today.length > 1 && (
        <Field label="Which job are you checking in for?">
          <Select value={choice} onValueChange={(value) => setChoice(value)}><option value="">Choose…</option>{today.map((b) => <option key={b.id} value={b.id}>{istTime(b.startAt)}: {b.title}</option>)}</Select>
        </Field>
      )}
      <ErrorBox>{error}</ErrorBox>
      <button type="button" onClick={() => handle(run((d) => open ? checkOut(d, me) : checkIn(d, me, choice || undefined), { requireStorage: true }))}
        className={`flex min-h-16 w-full items-center justify-center gap-2 rounded-xl text-lg font-bold text-white shadow-sm transition-colors ${open ? "bg-ink hover:bg-black" : "bg-brand hover:bg-brand-dark"}`}>
        {open ? <LogOut size={27} /> : <LogIn size={27} />}{open ? "Check out" : "Check in"}
      </button>
    </div>
  );
}
