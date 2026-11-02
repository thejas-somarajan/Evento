"use client";
import { useState } from "react";
import { CheckInCard } from "@/components/CheckIn";
import { Button, Card, Empty, ErrorBox, Field, Input, PageTitle, Rows, StatusBadge, Textarea, useAction } from "@/components/ui";
import { roleLabel } from "@/lib/format";
import { can } from "@/lib/policy";
import { changeOwnPin, requestLeave } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, fmtDateShort, istTime } from "@/lib/time";

export default function MePage() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const records = db.attendance.filter((a) => a.userId === me.id).sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
  const myLeave = db.leave.filter((l) => l.userId === me.id);
  const permanent = can(db, me, "leave.request");
  const tracksAttendance = can(db, me, "attendance.self");
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [reason, setReason] = useState("");
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [saved, setSaved] = useState("");
  const leaveAct = useAction(); const pinAct = useAction();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title={me.name} sub={`${roleLabel(me)} · ${me.phone}`} />
      {tracksAttendance && <CheckInCard />}
      {permanent && (
        <Card title="Leave">
          <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); setSaved(""); leaveAct.handle(run((d) => requestLeave(d, me, from, to, reason)), () => { setFrom(""); setTo(""); setReason(""); setSaved("leave"); }); }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            </div>
            <Field label="Reason"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <ErrorBox>{leaveAct.error}</ErrorBox>
            {saved === "leave" && <p role="status" className="text-sm font-semibold text-ok">Leave request sent.</p>}
            <Button type="submit">Request leave</Button>
          </form>
          {myLeave.length > 0 && <Rows>{myLeave.map((l) => <li key={l.id} className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5"><div className="text-sm">{fmtDate(l.fromDate)} to {fmtDate(l.toDate)}<div className="text-xs text-muted">{l.reason}</div></div><StatusBadge status={l.status} /></li>)}</Rows>}
        </Card>
      )}
      {tracksAttendance && (
        <Card title="My attendance">
          {records.length === 0 ? <Empty>No attendance yet.</Empty> : (
            <Rows>{records.map((a) => {
              const b = db.bookings.find((x) => x.id === a.bookingId);
              return <li key={a.id} className="px-4 py-2.5 text-sm"><span className="font-semibold">{fmtDateShort(a.checkInAt)}</span> · <span className="tnum">{istTime(a.checkInAt)} – {a.checkOutAt ? istTime(a.checkOutAt) : "open"}</span>{b && <div className="text-xs text-muted">{b.venueName}</div>}</li>;
            })}</Rows>
          )}
        </Card>
      )}
      <Card title="Change PIN or password">
        <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); setSaved(""); pinAct.handle(run((d) => changeOwnPin(d, me, cur, next)), () => { setCur(""); setNext(""); setSaved("pin"); }); }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Current"><Input type="password" autoComplete="off" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
            <Field label="New" hint="At least 4 characters."><Input type="password" autoComplete="off" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          </div>
          <ErrorBox>{pinAct.error}</ErrorBox>
          {saved === "pin" && <p role="status" className="text-sm font-semibold text-ok">Changed. Use the new one next time you log in.</p>}
          <Button type="submit" variant="secondary">Save</Button>
        </form>
      </Card>
    </div>
  );
}
