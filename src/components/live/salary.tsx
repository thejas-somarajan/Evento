"use client";
import { accountDisplayName } from "@/lib/branding";
import { advancePermission, canOperate } from "@/lib/permissions";
import { useState } from "react";
import { Wallet } from "lucide-react";
import { AccountsMonth } from "@/components/AccountFilters";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  Select,
  Stat,
  Textarea,
} from "@/components/ui";
import { useApi, useMe, usePages, useSession, useWrite } from "@/lib/api/hooks";
import { can } from "@/lib/permissions";
import { inr } from "@/lib/format";
import { fmtDate, istYmd, monthLabel } from "@/lib/time";
import type { MyPayroll, SalaryAdvance } from "@/lib/salary";
import { salaryAdvanceInput } from "@/lib/salary";
import { UserInputError } from "@/lib/errors";
import { ApiError } from "@/lib/api/client";
import { Form, More, State, text } from "./common";

function useSalaryEnabled() {
  return useSession().data?.features?.salaryAdvancesV1 === true;
}

export function MySalary() {
  const me = useMe();
  const enabled = useSalaryEnabled();
  const allowed =
    enabled && me?.role === "worker" && me.workerType === "permanent";
  const [month, setMonth] = useState(istYmd().slice(0, 7));
  const [requesting, setRequesting] = useState(false);
  const q = useApi<MyPayroll>("/me/payroll", { month }, allowed);
  if (!allowed) return null;
  return (
    <Card title="My salary" icon={Wallet}>
      <div className="space-y-4 p-4">
        <AccountsMonth label="Salary month" value={month} onChange={setMonth} />
        <State query={q}>
          {q.data && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Stat
                  label="Monthly salary"
                  value={inr(q.data.summary.salaryPaise)}
                />
                <Stat
                  label="Salary paid"
                  value={inr(q.data.summary.paidPaise)}
                />
                <Stat
                  label="Advances paid"
                  value={inr(q.data.summary.advancesPaise)}
                />
                <Stat
                  label="Remaining salary"
                  value={inr(q.data.summary.balancePaise)}
                />
              </div>
              <p className="text-xs text-muted">
                Salary due {fmtDate(q.data.dueDate)}. Approved requests reduce
                the remaining salary only after the money is handed over.
              </p>
              {Array.isArray(q.data.payments) && (
                <section
                  aria-label="My salary payment history"
                  className="space-y-2"
                >
                  <h3 className="text-sm font-semibold">My salary payments</h3>
                  {q.data.payments.length ? (
                    q.data.payments.map((payment) => (
                      <div
                        key={payment.id}
                        className="rounded-2xl border border-line p-3 text-sm"
                      >
                        <p className="font-semibold">
                          {payment.category === "salary"
                            ? "Salary payment"
                            : "Salary advance"}{" "}
                          · {inr(payment.amountPaise)}
                        </p>
                        <p className="text-xs text-muted">
                          {fmtDate(payment.entryDate)}
                          {payment.paymentMethod
                            ? ` · ${payment.paymentMethod === "cash" ? "Cash" : "Bank transfer"}`
                            : ""}
                        </p>
                        {payment.reference && (
                          <p className="break-words text-xs text-muted">
                            {payment.reference}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <Empty>No salary payments this month.</Empty>
                  )}
                </section>
              )}
              {q.data.canRequestAdvance && (
                <Button onClick={() => setRequesting(true)}>
                  Request salary advance
                </Button>
              )}
            </>
          )}
        </State>
        <AdvanceList personal />
      </div>
      {requesting && (
        <Modal
          title="Request salary advance"
          onClose={() => setRequesting(false)}
        >
          <AdvanceRequest month={month} onDone={() => setRequesting(false)} />
        </Modal>
      )}
    </Card>
  );
}

function AdvanceRequest({
  month,
  onDone,
}: {
  month: string;
  onDone: () => void;
}) {
  const a = useWrite();
  return (
    <Form
      submit="Send advance request"
      onSubmit={async (d) => {
        await a.write(
          "POST",
          "/me/salary-advances",
          salaryAdvanceInput({
            payrollMonth: text(d, "payrollMonth"),
            amount: text(d, "amount"),
            reason: text(d, "reason"),
          }),
        );
        onDone();
      }}
    >
      <Field label="Salary month">
        <Input name="payrollMonth" type="month" defaultValue={month} required />
      </Field>
      <Field label="Advance amount (₹)">
        <Input name="amount" type="number" min="0.01" step="0.01" required />
      </Field>
      <Field label="Reason">
        <Textarea name="reason" maxLength={1000} required />
      </Field>
      <p className="text-xs text-muted">
        An owner or manager will review your request and record the payment
        after giving you the money.
      </p>
    </Form>
  );
}

export function SalaryAdvanceReview() {
  const me = useMe();
  const enabled = useSalaryEnabled();
  if (!enabled || !canOperate(me, advancePermission(me))) return null;
  return (
    <Card title="Salary advance requests" icon={Wallet}>
      <div id="salary-advance-requests" className="space-y-3 p-4">
        <p className="text-xs text-muted">
          Requests across all salary months. Approve first, then record the
          handover after giving the worker the money.
        </p>
        <AdvanceList />
      </div>
    </Card>
  );
}

const statusLabels = {
  pending: "Awaiting approval",
  approved: "Approved · awaiting payment",
  paid: "Paid",
  rejected: "Rejected",
  cancelled: "Cancelled",
};
function AdvanceList({ personal = false }: { personal?: boolean }) {
  const me = useMe();
  const [status, setStatus] = useState(personal ? "" : "outstanding");
  const q = usePages<SalaryAdvance>(
    personal ? "/me/salary-advances" : "/salary-advances",
    { status },
  );
  const [action, setAction] = useState<{
    request: SalaryAdvance;
    kind: "approve" | "reject" | "pay" | "cancel";
  } | null>(null);
  return (
    <div className="space-y-3">
      <Field label={personal ? "My advance requests" : "Request status"}>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All requests</option>
          <option value="outstanding">Awaiting approval or payment</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <State query={q}>
        {q.data?.pages
          .flatMap((p) => p.data)
          .map((r) => (
            <article
              key={r.id}
              className="space-y-2 rounded-xl border border-line p-3"
              aria-label={`Salary advance ${r.id}`}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {personal
                    ? monthLabel(r.payrollMonth)
                    : accountDisplayName(r.workerName)}{" "}
                  · {inr(r.amountPaise)}
                </h3>
                <Badge tone={r.status === "paid" ? "ok" : "brand"}>
                  {statusLabels[r.status]}
                </Badge>
              </div>
              {!personal && (
                <p className="text-xs text-muted">
                  Salary month: {monthLabel(r.payrollMonth)}
                </p>
              )}
              <p className="break-words text-sm">{r.reason}</p>
              {r.decisionNote && (
                <p className="text-xs text-muted">
                  Decision note: {r.decisionNote}
                </p>
              )}
              {r.paidAt && (
                <p className="text-xs text-muted">Paid {fmtDate(r.paidAt)}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {!personal &&
                  r.status === "pending" &&
                  r.capabilities.canApprove && (
                    <Button
                      permission={advancePermission(me)}
                      onClick={() => setAction({ request: r, kind: "approve" })}
                    >
                      Approve advance
                    </Button>
                  )}
                {!personal &&
                  r.status === "pending" &&
                  r.capabilities.canReject && (
                    <Button
                      permission={advancePermission(me)}
                      variant="danger"
                      onClick={() => setAction({ request: r, kind: "reject" })}
                    >
                      Reject request
                    </Button>
                  )}
                {!personal &&
                  r.status === "approved" &&
                  r.capabilities.canPay && (
                    <Button
                      permission={advancePermission(me)}
                      onClick={() => setAction({ request: r, kind: "pay" })}
                    >
                      Record money handover
                    </Button>
                  )}
                {personal &&
                  r.status === "pending" &&
                  r.capabilities.canCancel && (
                    <Button
                      variant="secondary"
                      onClick={() => setAction({ request: r, kind: "cancel" })}
                    >
                      Cancel request
                    </Button>
                  )}
              </div>
            </article>
          ))}
        {!q.data?.pages.some((p) => p.data.length) && (
          <Empty>No salary advance requests.</Empty>
        )}
        <More query={q} />
      </State>
      {action && (
        <Modal
          title={
            action.kind === "pay"
              ? "Record money handover"
              : action.kind === "approve"
                ? "Approve salary advance"
                : action.kind === "reject"
                  ? "Reject salary advance"
                  : "Cancel salary advance"
          }
          onClose={() => setAction(null)}
        >
          <AdvanceAction
            {...action}
            personal={personal}
            onDone={() => setAction(null)}
          />
        </Modal>
      )}
    </div>
  );
}

function AdvanceAction({
  request: r,
  kind,
  personal,
  onDone,
}: {
  request: SalaryAdvance;
  kind: "approve" | "reject" | "pay" | "cancel";
  personal: boolean;
  onDone: () => void;
}) {
  const a = useWrite();
  const me = useMe();
  const payment = kind === "pay";
  const conflict = a.error instanceof ApiError && a.error.status === 409;
  return (
    <Form
      submitDisabled={conflict}
      permission={personal ? undefined : advancePermission(me)}
      submit={
        payment
          ? "Confirm money handed over"
          : kind === "approve"
            ? "Approve request"
            : kind === "reject"
              ? "Reject request"
              : "Confirm cancellation"
      }
      onSubmit={async (d) => {
        if (kind === "reject" && !text(d, "note").trim())
          throw new UserInputError(
            "Enter a reason for rejecting this request.",
          );
        const prefix = personal ? "/me/salary-advances" : "/salary-advances";
        await a.write(
          "POST",
          `${prefix}/${encodeURIComponent(r.id)}/${payment ? "payment" : kind === "cancel" ? "cancellation" : "decision"}`,
          {
            revision: r.revision,
            ...(payment
              ? {
                  entryDate: text(d, "entryDate"),
                  paymentMethod: text(d, "paymentMethod"),
                  reference: text(d, "reference").trim() || undefined,
                }
              : kind === "cancel"
                ? {}
                : {
                    action: kind,
                    note: text(d, "note").trim() || undefined,
                  }),
          },
        );
        onDone();
      }}
    >
      <p className="text-sm font-semibold">
        {accountDisplayName(r.workerName)} · {inr(r.amountPaise)} ·{" "}
        {monthLabel(r.payrollMonth)}
      </p>
      {conflict && (
        <div className="space-y-2">
          <p className="text-sm text-danger">
            The request or salary balance changed. Review the updated request
            before continuing.
          </p>
          <Button variant="secondary" onClick={onDone}>
            Review updated request
          </Button>
        </div>
      )}
      {payment ? (
        <>
          <Field label="Date money was given">
            <Input
              name="entryDate"
              type="date"
              defaultValue={istYmd()}
              max={istYmd()}
              required
            />
          </Field>
          <Field label="Payment method">
            <Select name="paymentMethod" defaultValue="cash">
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
            </Select>
          </Field>
          <Field label="Payment reference (optional)">
            <Input name="reference" maxLength={200} />
          </Field>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="handedOver" required />I have given
            this money to the worker.
          </label>
          <p className="text-xs text-muted">
            This records one paid salary advance against the selected salary
            month and updates the remaining salary.
          </p>
        </>
      ) : kind === "cancel" ? (
        <p className="text-sm text-muted">Cancel this unpaid request?</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {kind === "approve"
              ? "Approval allows payment. The remaining salary changes only after the handover is recorded."
              : "The worker will see the reason for rejection."}
          </p>
          <Field
            label={
              kind === "reject"
                ? "Reason for rejection"
                : "Approval note (optional)"
            }
          >
            <Textarea
              name="note"
              maxLength={1000}
              required={kind === "reject"}
            />
          </Field>
        </>
      )}
    </Form>
  );
}
