"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CheckInCard } from "@/components/CheckIn";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Select, StatusBadge, Tabs, Textarea, useAction } from "@/components/ui";
import { can } from "@/lib/policy";
import { decideLeave, editAttendance } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, fmtDateShort, fmtDateTime, inputToIso, isoToInput, istTime, istYmd } from "@/lib/time";
import type { Attendance } from "@/lib/types";

function Inner() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run); const params = useSearchParams();
  const [tab, setTab] = useState<"records" | "leave">(params.get("tab") === "leave" ? "leave" : "records");
  const [person, setPerson] = useState(""); const [editing, setEditing] = useState<Attendance | null>(null);
  const { error, handle } = useAction();
  if (!can(db, me, "attendance.editAny")) return <NotAllowed />;
  const today = istYmd();
  const rows = db.attendance.filter((a) => !person || a.userId === person).sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
  const leave = [...db.leave].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || a.fromDate.localeCompare(b.fromDate));
  const people = db.users.filter((u) => u.status !== "pending" && u.role !== "owner");
  return (
    <>
      <PageTitle title="Attendance and leave" sub="Staff check-ins and leave requests." />
      {can(db, me, "attendance.self") && <div className="mb-4 sm:max-w-sm"><CheckInCard /></div>}
      <Tabs tabs={[{ id: "records", label: "Attendance" }, { id: "leave", label: "Leave requests" }]} active={tab} onChange={setTab} />
      <div className="mt-4">
        <ErrorBox>{error}</ErrorBox>
        {tab === "records" ? (
          <Card title="Records" action={<Select aria-label="Filter by person" className="w-auto" value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Everyone</option>{people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}>
            {rows.length === 0 ? <Empty>No attendance records.</Empty> : (
              <Rows>{rows.map((a) => {
                const u = db.users.find((x) => x.id === a.userId); const b = db.bookings.find((x) => x.id === a.bookingId);
                const flagged = !a.checkOutAt && istYmd(a.checkInAt) < today;
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <div className="min-w-44 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{u?.name}{flagged && <Badge tone="danger">Open past midnight</Badge>}{!a.checkOutAt && !flagged && <Badge tone="ok">In now</Badge>}{a.editedBy && <Badge>Edited</Badge>}</div>
                      <div className="text-xs text-muted">{fmtDateShort(a.checkInAt)}, {istTime(a.checkInAt)} – {a.checkOutAt ? istTime(a.checkOutAt) : "not checked out"}{b ? ` · ${b.title}` : ""}</div>
                      {a.editReason && <div className="text-xs text-muted">Edit reason: {a.editReason}</div>}
                    </div>
                    <Button variant="ghost" onClick={() => setEditing(a)}>Edit</Button>
                  </li>
                );
              })}</Rows>
            )}
          </Card>
        ) : (
          <Card title="Leave requests">
            {leave.length === 0 ? <Empty>No leave requests.</Empty> : (
              <Rows>{leave.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <div className="min-w-44 flex-1"><div className="text-sm font-semibold">{db.users.find((u) => u.id === l.userId)?.name}</div><div className="text-xs text-muted">{fmtDate(l.fromDate)} to {fmtDate(l.toDate)} · {l.reason}</div></div>
                  <StatusBadge status={l.status} />
                  {l.status === "pending" && <><Button variant="secondary" onClick={() => handle(run((d) => decideLeave(d, me, l.id, false)))}>Reject</Button><Button onClick={() => handle(run((d) => decideLeave(d, me, l.id, true)))}>Approve</Button></>}
                </li>
              ))}</Rows>
            )}
          </Card>
        )}
      </div>
      {editing && <EditModal record={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function EditModal({ record, onClose }: { record: Attendance; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run);
  const [inAt, setIn] = useState(isoToInput(record.checkInAt)); const [outAt, setOut] = useState(record.checkOutAt ? isoToInput(record.checkOutAt) : ""); const [reason, setReason] = useState("");
  const { error, handle } = useAction();
  return (
    <Modal title="Edit attendance" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => editAttendance(d, me, record.id, inputToIso(inAt), outAt ? inputToIso(outAt) : undefined, reason)), onClose); }}>
        <p className="text-xs text-muted">Originally checked in {fmtDateTime(record.checkInAt)}. This edit is logged.</p>
        <Field label="Check-in"><Input type="datetime-local" value={inAt} onChange={(e) => setIn(e.target.value)} /></Field>
        <Field label="Check-out"><Input type="datetime-local" value={outAt} onChange={(e) => setOut(e.target.value)} /></Field>
        <Field label="Reason"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
