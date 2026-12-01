"use client";
import { accountDisplayName } from "@/lib/branding";
import {
  canOperate,
  companyBookings,
  companyFinance,
  supportsWorkerPolicy,
} from "@/lib/permissions";
import { usePermission } from "@/components/AccessContext";
import { UserInputError } from "@/lib/errors";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import {
  Button,
  LinkButton,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  NotAllowed,
  Select,
  StatusBadge,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { uploadImages, type SelectedImage } from "@/lib/api/media";
import type {
  Booking,
  BookingDetail,
  Schema,
  WorkerBooking,
} from "@/lib/api/types";
import { inr, toPaise } from "@/lib/format";
import { istYmd } from "@/lib/time";
import {
  Action,
  compact,
  Form,
  FormFields,
  More,
  Search,
  State,
  text,
  WriteForm,
} from "./common";
import { FilePicker, PrivateImage } from "./media";
export function CashPanel({
  bookingId,
  detail,
  personal = false,
}: {
  bookingId?: string;
  detail?: BookingDetail;
  personal?: boolean;
}) {
  const me = useMe();
  const visible = usePermission("cash.view");
  const allowed = me?.role !== "worker" || me.workerType === "permanent";
  const [status, setStatus] = useState("");
  const [month, setMonth] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [create, setCreate] = useState<"request" | "issue" | null>(null);
  const canIssue =
    canOperate(me, "cash.issue") && !(supportsWorkerPolicy(me) && personal);
  const q = usePages<Schema<"TempExpense">>(
    "/temp-expenses",
    {
      bookingId,
      status,
      historyMonth: month,
      q: search,
      ...(supportsWorkerPolicy(me) && personal ? { workerId: me?.id } : {}),
    },
    allowed,
  );
  const summary = useApi<Schema<"CashSummary">>(
    "/temp-expenses/summary",
    { bookingId },
    allowed && (!supportsWorkerPolicy(me) || me?.role === "owner"),
  );
  if (!visible) return null;
  if (!allowed) return <NotAllowed />;
  return (
    <div className="space-y-4">
      <Card
        title="Event cash"
        action={
          <>
            {canIssue && (
              <Button
                permission="cash.issue"
                onClick={() => setCreate("issue")}
              >
                + Issue cash
              </Button>
            )}
            {me?.role === "worker" &&
              (!detail || detail.capabilities.canRequestTempExpense) && (
                <Button
                  permission="cash.request"
                  onClick={() => setCreate("request")}
                >
                  + Request cash
                </Button>
              )}
          </>
        }
      >
        <div className="space-y-3 p-4">
          {(!supportsWorkerPolicy(me) || me?.role === "owner") && (
            <State query={summary}>
              {summary.data && (
                <p className="text-sm">
                  Across all months: {summary.data.pendingCount} requests ·{" "}
                  {summary.data.reviewCount} awaiting review ·{" "}
                  {inr(summary.data.awaitingSettlementPaise)} awaiting
                  settlement
                </p>
              )}
            </State>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Status">
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {[
                  "pending",
                  "rejected",
                  "cancelled",
                  "issued",
                  "review",
                  "settled",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="History month (optional)">
              <Input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </Field>
          </div>
          <Search value={search} onChange={setSearch} />
          <State query={q}>
            {q.data?.pages
              .flatMap((p) => p.data)
              .map((cash) => (
                <div
                  key={cash.id}
                  className="space-y-2 border-b border-line py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {accountDisplayName(cash.workerName) || "Event cash"} ·{" "}
                      {inr(cash.amountPaise)}
                    </p>
                    <StatusBadge status={cash.status} />
                  </div>
                  <p className="text-sm">{cash.reason}</p>
                  <LinkButton
                    variant="soft"
                    size="compact"
                    href={`/${companyBookings(me) ? "bookings" : "assignment"}/${cash.bookingId}`}
                  >
                    <CalendarDays size={17} aria-hidden="true" />
                    {cash.bookingTitle || "Open booking"}
                  </LinkButton>
                  <div>
                    <Button
                      variant="secondary"
                      onClick={() => setSelected(cash.id)}
                    >
                      Details & settlement
                    </Button>
                  </div>
                </div>
              ))}
            {!q.data?.pages[0].data.length && (
              <Empty>No event cash records.</Empty>
            )}
            <More query={q} />
          </State>
        </div>
      </Card>
      {selected && (
        <Modal
          title="Event cash details"
          wide
          onClose={() => setSelected(null)}
        >
          <CashDetails id={selected} />
        </Modal>
      )}
      {create && (
        <Modal
          title={
            create === "request" ? "Request event cash" : "Issue event cash"
          }
          onClose={() => setCreate(null)}
        >
          <CreateCash
            fixedBookingId={bookingId}
            requesting={create === "request"}
            onDone={() => setCreate(null)}
          />
        </Modal>
      )}
    </div>
  );
}
function CreateCash({
  fixedBookingId,
  requesting,
  onDone,
}: {
  fixedBookingId?: string;
  requesting: boolean;
  onDone: () => void;
}) {
  const me = useMe();
  const permanent = requesting && !companyBookings(me);
  const choices = usePages<Booking | { booking: WorkerBooking }>(
    permanent ? "/me/assignments" : "/bookings",
    permanent ? {} : { status: "confirmed" },
    !fixedBookingId,
  );
  const [bookingId, setBookingId] = useState(fixedBookingId || "");
  const detail = useApi<BookingDetail>(
    `/bookings/${bookingId}`,
    {},
    !!bookingId,
  );
  const a = useWrite();
  return (
    <Form
      submit={permanent ? "Request cash" : "Issue cash"}
      onSubmit={async (d) => {
        if (!bookingId) throw new UserInputError("Choose a booking.");
        if (permanent && !detail.data?.capabilities.canRequestTempExpense)
          throw new UserInputError(
            "You can’t request cash for this booking. Ask the owner or a manager for help.",
          );
        const common = {
          bookingId,
          amountPaise: toPaise(text(d, "amount")),
          reason: text(d, "reason"),
        };
        await a.write(
          "POST",
          permanent ? "/temp-expenses/requests" : "/temp-expenses/issues",
          permanent
            ? common
            : {
                ...common,
                workerId: text(d, "workerId"),
                issuedOn: text(d, "issuedOn"),
              },
        );
        onDone();
      }}
    >
      {!fixedBookingId && (
        <>
          <Field label="Booking">
            <Select
              required
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
            >
              <option value="">Choose…</option>
              {choices.data?.pages
                .flatMap((p) => p.data)
                .map((row) => {
                  const b = "booking" in row ? row.booking : row;
                  return (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  );
                })}
            </Select>
          </Field>
          <More query={choices} />
        </>
      )}
      {!permanent && (
        <FormFields
          fields={[
            {
              name: "workerId",
              label: "Assigned worker",
              type: "select",
              required: true,
              options: detail.data?.assignments.map((w) => ({
                value: w.userId,
                label: accountDisplayName(w.name),
              })),
            },
            {
              name: "issuedOn",
              label: "Cash handed over on",
              type: "date",
              required: true,
              value: istYmd(),
            },
          ]}
        />
      )}
      <FormFields
        fields={[
          {
            name: "amount",
            label: "Amount (₹)",
            type: "number",
            required: true,
            min: 0.01,
            step: 0.01,
          },
          {
            name: "reason",
            label: "Reason",
            type: "textarea",
            required: true,
            maxLength: 500,
          },
        ]}
      />
    </Form>
  );
}
function CashDetails({ id }: { id: string }) {
  const q = useApi<Schema<"TempExpense">>(`/temp-expenses/${id}`);
  const [action, setAction] = useState("");
  return (
    <State query={q}>
      {q.data && (
        <div className="space-y-4">
          <p className="font-semibold">
            {accountDisplayName(q.data.workerName)} · {inr(q.data.amountPaise)}
          </p>
          <StatusBadge status={q.data.status} />
          <p className="text-sm">{q.data.reason}</p>
          {q.data.settlement && (
            <Card title={`Settlement · revision ${q.data.settlement.revision}`}>
              <div className="space-y-3 p-3">
                <p className="text-sm">
                  Spent {inr(q.data.settlement.spentPaise)} · Returned{" "}
                  {inr(q.data.settlement.returnedPaise)}
                </p>
                <p className="text-sm text-muted">{q.data.settlement.note}</p>
                <div className="grid grid-cols-2 gap-2">
                  {q.data.settlement.receipts.map((p) => (
                    <PrivateImage
                      key={p.id}
                      src={p.url}
                      alt="Settlement receipt"
                    />
                  ))}
                </div>
              </div>
            </Card>
          )}
          <div className="flex flex-wrap gap-2">
            {q.data.capabilities.canPay && (
              <Button
                permission="cash.issue"
                onClick={() => setAction("payment")}
              >
                Record handover
              </Button>
            )}
            {q.data.capabilities.canReject && (
              <Button
                permission="cash.issue"
                variant="danger"
                onClick={() => setAction("rejection")}
              >
                Reject request
              </Button>
            )}
            {q.data.capabilities.canSubmitSettlement && (
              <Button
                permission="cash.settle"
                onClick={() => setAction("settlement")}
              >
                Submit settlement
              </Button>
            )}
            {q.data.capabilities.canApproveSettlement && (
              <Action path={`/temp-expenses/${id}/settlement/approval`}>
                Approve settlement
              </Action>
            )}
            {q.data.capabilities.canReopenSettlement && (
              <Button
                permission="cash.approve"
                variant="secondary"
                onClick={() => setAction("reopen")}
              >
                Reopen settlement
              </Button>
            )}
          </div>
          {action === "payment" && q.data.capabilities.canPay && (
            <WriteForm
              path={`/temp-expenses/${id}/payment`}
              fields={[
                {
                  name: "issuedOn",
                  label: "Cash handed over on",
                  type: "date",
                  required: true,
                  value: istYmd(),
                },
              ]}
              body={(d) => ({ issuedOn: text(d, "issuedOn") })}
              onDone={() => setAction("")}
            />
          )}
          {action === "rejection" && q.data.capabilities.canReject && (
            <WriteForm
              path={`/temp-expenses/${id}/rejection`}
              fields={[
                {
                  name: "reason",
                  label: "Reason",
                  type: "textarea",
                  required: true,
                  maxLength: 500,
                },
              ]}
              body={(d) => ({ reason: text(d, "reason") })}
              onDone={() => setAction("")}
            />
          )}
          {action === "reopen" && q.data.capabilities.canReopenSettlement && (
            <WriteForm
              path={`/temp-expenses/${id}/settlement/reopen`}
              fields={[
                {
                  name: "reason",
                  label: "Reason for reopening",
                  type: "textarea",
                  required: true,
                  maxLength: 500,
                },
              ]}
              body={(d) => ({ reason: text(d, "reason") })}
              onDone={() => setAction("")}
            />
          )}
          {action === "settlement" &&
            q.data.capabilities.canSubmitSettlement && (
              <Settlement cash={q.data} onDone={() => setAction("")} />
            )}
        </div>
      )}
    </State>
  );
}
function Settlement({
  cash,
  onDone,
}: {
  cash: Schema<"TempExpense">;
  onDone: () => void;
}) {
  const a = useWrite();
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [retain, setRetain] = useState(cash.settlement?.receiptPhotoIds || []);
  return (
    <Form
      submit="Submit for review"
      onSubmit={async (d) => {
        const spentPaise = toPaise(text(d, "spent"));
        const returnedPaise = toPaise(text(d, "returned"));
        if (spentPaise + returnedPaise !== cash.amountPaise)
          throw new UserInputError(
            "The amount spent plus the cash returned must add up to the cash received.",
          );
        const ids = await uploadImages(images, {
          purpose: "bill",
          bookingId: cash.bookingId,
          tempExpenseId: cash.id,
        });
        const body: Schema<"SubmitSettlementInput"> = {
          spentPaise,
          returnedPaise,
          spentOn: text(d, "spentOn"),
          note: text(d, "note"),
          receiptPhotoIds: [...retain, ...ids],
        };
        await a.write("POST", `/temp-expenses/${cash.id}/settlement`, body);
        onDone();
      }}
    >
      <FormFields
        fields={[
          {
            name: "spent",
            label: "Spent (₹)",
            type: "number",
            required: true,
            min: 0,
            step: 0.01,
            value: cash.settlement ? cash.settlement.spentPaise / 100 : 0,
          },
          {
            name: "returned",
            label: "Returned (₹)",
            type: "number",
            required: true,
            min: 0,
            step: 0.01,
            value: cash.settlement
              ? cash.settlement.returnedPaise / 100
              : cash.amountPaise / 100,
          },
          {
            name: "spentOn",
            label: "Spent on",
            type: "date",
            required: true,
            value: cash.settlement?.spentOn || istYmd(),
          },
          {
            name: "note",
            label: "Settlement note",
            type: "textarea",
            maxLength: 500,
            value: cash.settlement?.note,
          },
        ]}
      />
      {cash.settlement?.receipts.map((receipt) => (
        <label
          key={receipt.id}
          className="flex min-h-11 items-center gap-2 text-sm"
        >
          <input
            type="checkbox"
            checked={retain.includes(receipt.id)}
            onChange={(e) =>
              setRetain(
                e.target.checked
                  ? [...retain, receipt.id]
                  : retain.filter((id) => id !== receipt.id),
              )
            }
          />
          Keep receipt {receipt.id.slice(0, 8)}
        </label>
      ))}
      <FilePicker
        multiple
        label="Add receipts"
        value={images}
        onChange={setImages}
      />
    </Form>
  );
}
