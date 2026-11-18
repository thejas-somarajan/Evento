"use client";

import { Banknote } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AccountSearch } from "@/components/AccountFilters";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorBox, Field, Input, Modal, PhotoPicker, Rows, Select, Textarea, useAction } from "@/components/ui";
import { inr, toPaise } from "@/lib/format";
import { matchesAccountSearch } from "@/lib/accountSearch";
import { can } from "@/lib/policy";
import { bookingForWorker } from "@/lib/serializers";
import {
  approveTempSettlement, canRequestTempExpense, canSubmitTempSettlement, cashAwaitingSettlement,
  issueTempCash, payTempExpenseRequest, rejectTempExpenseRequest, reopenTempSettlement,
  requestTempExpense, submitTempSettlement, tempExpenseRecipients, tempExpensesForUser,
} from "@/lib/services/tempExpenses";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateShort, fmtDateTime, istYmd } from "@/lib/time";
import type { TempExpense } from "@/lib/types";

type Decision = "pay" | "reject" | "approve" | "return" | "reopen";
const decisions = {
  pay: { label: "Approve and record payment", title: "Confirm cash handover" },
  reject: { label: "Reject request", title: "Reject Temp expense request", reason: "Rejection reason" },
  approve: { label: "Approve settlement", title: "Approve cash settlement" },
  return: { label: "Return for correction", title: "Return settlement for correction", reason: "What needs to be corrected?" },
  reopen: { label: "Reopen settlement", title: "Reopen cash settlement", reason: "Correction reason" },
} satisfies Record<Decision, { label: string; title: string; reason?: string }>;

const statuses = {
  pending: { label: "Requested", tone: "gold" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  issued: { label: "Cash issued", tone: "info" },
  review: { label: "Awaiting review", tone: "gold" },
  settled: { label: "Settled", tone: "ok" },
} as const;
const priority = { review: 0, pending: 1, issued: 2, settled: 3, rejected: 3, cancelled: 3 };

export function TempExpenses({ bookingId, searchable }: { bookingId?: string; searchable?: boolean }) {
  const db = useDb();
  const me = useMe()!;
  const manage = can(db, me, "tempExpense.manage");
  const eligible = db.bookings.filter((booking) => {
    if (bookingId && booking.id !== bookingId) return false;
    return manage
      ? booking.type === "event" && booking.status === "confirmed" && tempExpenseRecipients(db, booking.id).length > 0
      : canRequestTempExpense(db, me, booking.id);
  });
  const records = tempExpensesForUser(db, me).filter((record) => !bookingId || bookingId === record.bookingId)
    .sort((a, b) => priority[a.status] - priority[b.status] || b.createdAt.localeCompare(a.createdAt));
  const [creating, setCreating] = useState(false);
  const [settling, setSettling] = useState<TempExpense>();
  const [decision, setDecision] = useState<{ record: TempExpense; action: Decision }>();
  const [receipt, setReceipt] = useState<string>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const visible = records.filter((record) => (!filter || record.status === filter) && matchesAccountSearch(query,
    (() => { const booking = db.bookings.find((row) => row.id === record.bookingId); return booking && (manage ? booking.title : bookingForWorker(booking).title); })(),
    db.users.find((worker) => worker.id === record.workerId)?.name, record.reason));

  return (
    <>
      <Card title="Temp expenses" icon={Banknote} action={eligible.length > 0 && (
        <Button variant="secondary" onClick={() => setCreating(true)}>{manage ? "Record upfront cash" : "Request Temp expense"}</Button>
      )}>
        {records.length > 0 && (
          <p className="border-b border-line px-4 py-3 text-sm text-muted">
            Cash awaiting settlement <strong className="tnum ml-1 text-ink">{inr(cashAwaitingSettlement(records))}</strong>
            {manage && <> · {records.filter((record) => record.status === "pending").length} pending requests</>}
          </p>
        )}
        {searchable && <div className="flex flex-wrap gap-2 border-b border-line p-3">
          <AccountSearch label="Search Temp expenses" value={query} onChange={setQuery} />
          <Select aria-label="Temp expense status" className="w-auto" value={filter} onValueChange={(value) => setFilter(value)}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, status]) => <option key={value} value={value}>{status.label}</option>)}
          </Select>
        </div>}
        {visible.length === 0 ? <Empty icon={Banknote}>{query.trim() || filter ? "No Temp expenses match these filters." : "No Temp expenses yet."}</Empty> : (
          <Rows>
            {visible.map((record) => {
              const booking = db.bookings.find((row) => row.id === record.bookingId);
              const worker = db.users.find((row) => row.id === record.workerId);
              const issuer = db.users.find((row) => row.id === record.issuedBy);
              const bookingLabel = booking && (manage ? booking.title : bookingForWorker(booking).title);
              const status = statuses[record.status];
              const choose = (action: Decision) => setDecision({ record, action });
              const canPay = booking?.status === "confirmed" && tempExpenseRecipients(db, booking.id).some((row) => row.id === record.workerId);
              const settlement = record.status !== "issued" ? record.settlement : undefined;
              return (
                <li key={record.id} className="space-y-2 px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="tnum">{inr(record.amountPaise)}</strong>
                    <Badge tone={status.tone}>{status.label}</Badge>
                    {manage && <span className="font-semibold">{worker?.name}</span>}
                    {!bookingId && booking && (manage
                      ? <Link href={`/bookings/${booking.id}?tab=money`} className="min-w-0 break-words font-semibold text-brand underline">{bookingLabel}</Link>
                      : <span>{bookingLabel} · {fmtDateShort(booking.startAt)}</span>)}
                  </div>
                  <p className="break-words">{record.reason}</p>
                  <p className="text-xs text-muted">
                    {record.issuedOn ? `Handed over by ${issuer?.name ?? "Staff"} on ${fmtDateShort(record.issuedOn)}` : `Recorded ${fmtDateTime(record.createdAt)}`}
                  </p>
                  {record.decisionNote && <p className="break-words text-sm text-muted">{record.decisionNote}</p>}
                  {settlement && (
                    <div className="space-y-1 rounded-xl bg-paper p-3">
                      <p><strong>{inr(settlement.spentPaise)}</strong> spent{settlement.spentOn && <> on {fmtDateShort(settlement.spentOn)}</>} · <strong>{inr(settlement.returnedPaise)}</strong> returned</p>
                      {settlement.note && <p className="break-words text-muted">{settlement.note}</p>}
                      <div className="flex flex-wrap gap-1">
                        {settlement.receipts.map((src, index) => <Button key={index} variant="secondary" onClick={() => setReceipt(src)}>Receipt {index + 1}</Button>)}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {canSubmitTempSettlement(db, me, record) && <Button onClick={() => setSettling(record)}>{manage ? "Record settlement" : "Submit settlement"}</Button>}
                    {manage && record.status === "pending" && (
                      <>
                        {canPay && <Button onClick={() => choose("pay")}>{decisions.pay.label}</Button>}
                        <Button variant="secondary" onClick={() => choose("reject")}>{decisions.reject.label}</Button>
                      </>
                    )}
                    {manage && record.status === "review" && (
                      <>
                        <Button onClick={() => choose("approve")}>{decisions.approve.label}</Button>
                        <Button variant="secondary" onClick={() => choose("return")}>{decisions.return.label}</Button>
                      </>
                    )}
                    {manage && record.status === "settled" && <Button variant="secondary" onClick={() => choose("reopen")}>{decisions.reopen.label}</Button>}
                  </div>
                </li>
              );
            })}
          </Rows>
        )}
      </Card>
      {creating && <CashForm bookingIds={eligible.map((booking) => booking.id)} bookingId={bookingId} onClose={() => setCreating(false)} />}
      {settling && <SettlementForm record={settling} onClose={() => setSettling(undefined)} />}
      {decision && <DecisionModal {...decision} onClose={() => setDecision(undefined)} />}
      {receipt && (
        <Modal title="Temp expense receipt" onClose={() => setReceipt(undefined)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={receipt} alt="Temp expense receipt" className="max-h-[70dvh] w-full rounded-lg object-contain" />
        </Modal>
      )}
    </>
  );
}

export function CashForm({ bookingIds, bookingId, onClose, intro }: { bookingIds: string[]; bookingId?: string; onClose: () => void; intro?: ReactNode }) {
  const db = useDb();
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const manage = can(db, me, "tempExpense.manage");
  const [eventId, setEventId] = useState(bookingId ?? "");
  const [workerId, setWorkerId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(istYmd());
  const { error, handle } = useAction();
  const choices = db.bookings.filter((booking) => bookingIds.includes(booking.id)).sort((a, b) => a.startAt.localeCompare(b.startAt));
  return (
    <Modal title={manage ? "Record upfront cash" : "Request Temp expense"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const input = { bookingId: eventId, amountPaise: toPaise(amount), reason };
        handle(run((draft) => manage
          ? issueTempCash(draft, me, { ...input, workerId, issuedOn: date })
          : requestTempExpense(draft, me, input), { requireStorage: true }), onClose);
      }}>
        {intro}
        {manage && <p className="text-sm text-muted">Cash is posted as an expense after its settlement is approved.</p>}
        {!bookingId && <Field label="Event"><Select required value={eventId} onValueChange={(value) => {
          setEventId(value); setWorkerId("");
        }}><option value="">Choose an event</option>{choices.map((booking) => (
          <option key={booking.id} value={booking.id}>{fmtDateShort(booking.startAt)} · {manage ? booking.title : bookingForWorker(booking).title}</option>
        ))}</Select></Field>}
        {manage && <Field label="Worker"><Select required value={workerId} disabled={!eventId} onValueChange={(value) => setWorkerId(value)}>
          <option value="">Choose an assigned worker</option>
          {tempExpenseRecipients(db, eventId).map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>)}
        </Select></Field>}
        <Field label="Amount (₹)"><Input required type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
        {manage && <Field label="Handover date"><Input required type="date" max={istYmd()} value={date} onChange={(event) => setDate(event.target.value)} /></Field>}
        <Field label="Reason"><Textarea required rows={2} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        {!choices.length && <p className="text-sm text-muted">No confirmed events with eligible staff.</p>}
        <div className="flex justify-end"><Button type="submit" disabled={!choices.length}>{manage ? "Record cash handover" : "Send request"}</Button></div>
      </form>
    </Modal>
  );
}

function SettlementForm({ record, onClose }: { record: TempExpense; onClose: () => void }) {
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const previous = record.settlement;
  const [spent, setSpent] = useState(previous ? String(previous.spentPaise / 100) : "");
  const [returned, setReturned] = useState(previous ? String(previous.returnedPaise / 100) : "");
  const [spentOn, setSpentOn] = useState(previous?.spentOn ?? istYmd());
  const [note, setNote] = useState(previous?.note ?? "");
  const [receipts, setReceipts] = useState(previous?.receipts ?? []);
  const [busy, setBusy] = useState(false);
  const { error, handle } = useAction();
  return (
    <Modal title="Settle event cash" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const input = { spentPaise: toPaise(spent), returnedPaise: toPaise(returned), spentOn, note, receipts };
        handle(run((draft) => submitTempSettlement(draft, me, record.id, input), { requireStorage: true }), onClose);
      }}>
        <p className="rounded-xl bg-paper p-3 text-sm">Cash issued <strong className="tnum">{inr(record.amountPaise)}</strong></p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Spent (₹)"><Input required type="number" min="0" step="0.01" inputMode="decimal" value={spent} onChange={(event) => setSpent(event.target.value)} /></Field>
          <Field label="Returned (₹)"><Input required type="number" min="0" step="0.01" inputMode="decimal" value={returned} onChange={(event) => setReturned(event.target.value)} /></Field>
        </div>
        {Number(spent) > 0 && <Field label="Spending date"><Input required type="date" min={record.issuedOn} max={istYmd()} value={spentOn} onChange={(event) => setSpentOn(event.target.value)} /></Field>}
        <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        <div>
          <p className="mb-1 text-sm font-semibold">Receipts (optional)</p>
          <PhotoPicker multiple label="Add receipts" value={receipts} onChange={setReceipts} onBusyChange={setBusy} />
        </div>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit" disabled={busy}>Submit for review</Button></div>
      </form>
    </Modal>
  );
}

function DecisionModal({ record, action, onClose }: { record: TempExpense; action: Decision; onClose: () => void }) {
  const run = useStore((state) => state.run);
  const me = useMe()!;
  const [date, setDate] = useState(istYmd());
  const { error, handle } = useAction();
  const config = decisions[action];
  if (action === "pay") return (
    <Modal title={config.title} onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        handle(run((draft) => payTempExpenseRequest(draft, me, record.id, date), { requireStorage: true }), onClose);
      }}>
        <p className="text-sm text-muted">Confirm after handing over {inr(record.amountPaise)}.</p>
        <Field label="Handover date"><Input required type="date" max={istYmd()} value={date} onChange={(event) => setDate(event.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">{config.label}</Button></div>
      </form>
    </Modal>
  );
  return (
    <ConfirmModal title={config.title} confirmLabel={config.label} onClose={onClose} error={error}
      reasonLabel={"reason" in config ? config.reason : undefined}
      body={action === "approve" ? "Confirm the spending and any cash returned." : action === "reopen" && record.settlement?.ledgerEntryId
        ? "The linked expense will be voided and the cash will await settlement again." : undefined}
      onConfirm={(reason) => handle(run((draft) => {
        if (action === "reject") return rejectTempExpenseRequest(draft, me, record.id, reason);
        if (action === "approve") return approveTempSettlement(draft, me, record.id);
        return reopenTempSettlement(draft, me, record.id, reason);
      }, { requireStorage: true }), onClose)} />
  );
}
