"use client";

import { useState, useRef } from "react";
import {
  Button,
  Card,
  Empty,
  Field,
  Input,
  LinkButton,
  Modal,
  Select,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { canInvoice } from "@/lib/permissions";
import { ApiError, assertRequestAccess } from "@/lib/api/client";
import { inr } from "@/lib/format";
import { invoiceDate as fmtDateTime } from "@/lib/invoices";
import type { Booking, Response } from "@/lib/api/types";
import {
  chargeSelections,
  invoiceMessage,
  invoiceWhatsAppHref,
  pricePaise,
  validateInvoiceExport,
  type AdditionalCharge,
  type BillingProfile,
  type BookingInvoices,
  type InvoiceExport,
  type InvoiceLine,
  type InvoiceSummary,
  type PriceType,
} from "@/lib/invoices";
import { Action, Failure, Form, FormFields, More, State, text } from "./common";

type InvoiceBooking = Pick<Booking, "id" | "status"> & {
  archivedAt?: string | null;
};
export function BookingInvoice({ booking }: { booking: InvoiceBooking }) {
  const me = useMe();
  // Unmount private previews and PDF files on revocation, including feature rollback.
  if (!canInvoice(me)) return null;
  return (
    <InvoicePanel
      key={`${me?.id}:${me?.role}:${me?.accessControl?.revision}`}
      booking={booking}
    />
  );
}

function InvoiceLines({
  lines,
  total,
}: {
  lines: InvoiceLine[];
  total: number | null;
}) {
  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <div
          key={`${line.kind}:${line.sourceId}:${index}`}
          className="flex flex-wrap justify-between gap-2 border-b border-line pb-3"
        >
          <div className="min-w-0 flex-1 break-words">
            <p className="font-medium">{line.description}</p>
            <p className="text-sm text-muted">
              {line.quantity} {line.unitLabel} ×{" "}
              {line.unitPricePaise === null
                ? "Not priced"
                : inr(line.unitPricePaise)}
            </p>
          </div>
          <p>
            {line.amountPaise === null ? "Not priced" : inr(line.amountPaise)}
          </p>
        </div>
      ))}
      <p className="flex justify-between gap-3 font-semibold">
        <span>Invoice total</span>
        <span>{total === null ? "Not priced" : inr(total)}</span>
      </p>
    </div>
  );
}

function InvoicePanel({ booking }: { booking: InvoiceBooking }) {
  const path = `/invoices?bookingId=${encodeURIComponent(booking.id)}`;
  const q = useApi<BookingInvoices>(path);
  const a = useWrite();
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState<InvoiceExport | null>(null);
  const [historical, setHistorical] = useState<InvoiceSummary | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reviewNeeded, setReviewNeeded] = useState(false);
  const current = q.data?.current;
  const draft = q.data?.draft;
  const open = booking.status !== "cancelled" && !booking.archivedAt;
  async function prepare(invoice: InvoiceSummary) {
    setError(null);
    try {
      const response = await a.write<Response<InvoiceExport>>(
        "POST",
        `/invoices/${invoice.id}/exports`,
        {},
      );
      if (!response) throw new Error("No invoice export was returned.");
      validateInvoiceExport(response.data);
      if (
        response.data.invoice.id !== invoice.id ||
        response.data.booking.id !== booking.id
      )
        throw new Error("The invoice export did not match this booking.");
      setSharing(response.data);
    } catch (err) {
      setError(err);
      throw err;
    }
  }
  return (
    <Card
      title="Invoice"
      hint="Client prices apply once per booking. Additional charges use the owner’s fixed rates."
    >
      <div className="space-y-4 p-4">
        <State query={q}>
          {q.data && (
            <>
              {current ? (
                <div className="space-y-2 rounded-2xl bg-paper p-4">
                  <p className="font-semibold">
                    {current.number} · {inr(current.totalPaise)}
                  </p>
                  <p className="text-sm text-muted">
                    Issued {fmtDateTime(current.issuedAt)}
                  </p>
                  {q.data.allocationChanged && (
                    <p role="alert" className="text-sm text-danger">
                      Booking items changed. Issue a replacement before sharing
                      the current invoice.
                    </p>
                  )}
                  {open && (
                    <Button
                      variant="secondary"
                      disabled={q.data.allocationChanged || a.pending}
                      onClick={() => prepare(current)}
                    >
                      Preview & share invoice
                    </Button>
                  )}
                </div>
              ) : (
                <Empty>No invoice issued yet.</Empty>
              )}
              {draft && (
                <div className="space-y-3 rounded-2xl border border-line p-4">
                  <h3 className="font-semibold">
                    {draft.replacesInvoiceId
                      ? "Replacement draft"
                      : "Invoice draft"}
                  </h3>
                  <InvoiceLines lines={draft.lines} total={draft.totalPaise} />
                  {reviewNeeded && (
                    <p role="alert" className="text-sm text-danger">
                      Prices or booking details changed. Edit / refresh draft,
                      review all amounts, then issue again.
                    </p>
                  )}
                  {draft.issues.map((issue, i) => (
                    <p key={i} role="alert" className="text-sm text-danger">
                      {issue}
                    </p>
                  ))}
                  {open && (
                    <Form
                      submit={
                        draft.replacesInvoiceId
                          ? "Issue replacement"
                          : "Issue invoice"
                      }
                      submitDisabled={
                        draft.totalPaise === null ||
                        draft.issues.length > 0 ||
                        !draft.lines.length ||
                        reviewNeeded
                      }
                      confirmation={{
                        title: "Issue this invoice?",
                        body: "Item quantities, prices and client details will be locked. Changes require a traceable replacement. Payments can update the balance when sharing.",
                        confirmLabel: "Issue invoice",
                      }}
                      onSubmit={async () => {
                        try {
                          await a.write("POST", "/invoices/draft/issue", {
                            bookingId: booking.id,
                            revision: draft.revision,
                          });
                        } catch (err) {
                          if (err instanceof ApiError && err.status === 409)
                            setReviewNeeded(true);
                          throw err;
                        }
                      }}
                    >
                      <p className="text-sm text-muted">
                        Review all items and charges before issuing.
                      </p>
                    </Form>
                  )}
                </div>
              )}
              {open && (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {draft
                    ? "Edit / refresh draft"
                    : current
                      ? "Prepare replacement"
                      : "Prepare invoice"}
                </Button>
              )}
              {!open && (
                <p className="text-sm text-muted">
                  This booking is cancelled or archived. Issued invoices remain
                  in history.
                </p>
              )}
              {q.data.history.length > 0 && (
                <details>
                  <summary className="cursor-pointer font-medium">
                    Invoice history
                  </summary>
                  <div className="mt-3 space-y-3">
                    {q.data.history.map((invoice) => (
                      <div
                        key={invoice.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"
                      >
                        <div>
                          <p>
                            {invoice.number} · {inr(invoice.totalPaise)}
                          </p>
                          <p className="text-sm text-muted">
                            {invoice.status} · {fmtDateTime(invoice.issuedAt)}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            invoice.status === "superseded" || !open
                              ? setHistorical(invoice)
                              : prepare(invoice)
                          }
                        >
                          View invoice
                        </Button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </State>
        {error != null && <Failure error={error} />}
      </div>
      {editing && (
        <Modal
          title={current ? "Prepare replacement invoice" : "Prepare invoice"}
          onClose={() => setEditing(false)}
          wide
        >
          <DraftEditor
            bookingId={booking.id}
            state={q.data!}
            onDone={() => {
              setReviewNeeded(false);
              setEditing(false);
            }}
          />
        </Modal>
      )}
      {historical && (
        <Modal title="Historical invoice" onClose={() => setHistorical(null)}>
          <p className="mb-4 text-sm text-muted">
            {historical.number} is retained for your records. Its prices are
            locked; paid and balance figures will show current booking payments.
            Use the current invoice when billing the client.
          </p>
          <Button
            onClick={async () => {
              await prepare(historical);
              setHistorical(null);
            }}
          >
            View historical export
          </Button>
        </Modal>
      )}
      {sharing && (
        <InvoiceShare value={sharing} onClose={() => setSharing(null)} />
      )}
    </Card>
  );
}

function DraftEditor({
  bookingId,
  state,
  onDone,
}: {
  bookingId: string;
  state: BookingInvoices;
  onDone: () => void;
}) {
  const catalog = usePages<PriceType>("/pricing/price-types");
  const [charges, setCharges] = useState<AdditionalCharge[]>(
    state.draft?.additionalCharges || [],
  );
  const a = useWrite();
  const rows = catalog.data?.pages.flatMap((p) => p.data) || [];
  return (
    <Form
      submit="Save & preview draft"
      submitDisabled={
        catalog.isPending || catalog.isError || !!catalog.hasNextPage
      }
      onSubmit={async () => {
        await a.write("PUT", "/invoices/draft", {
          bookingId,
          revision: state.draft?.revision ?? null,
          replacesInvoiceId: state.current?.id ?? null,
          additionalCharges: chargeSelections(charges),
        });
        onDone();
      }}
    >
      <p className="text-sm text-muted">
        Stock quantities come from this booking. Saving refreshes every line to
        the current stock and additional-charge rates. Owners, managers and
        permanent workers can change stock prices; only the owner can change
        additional-charge rates.
      </p>
      <State query={catalog}>
        {charges.map((charge, index) => (
          <div
            key={index}
            className="space-y-2 rounded-2xl border border-line p-3"
          >
            <Field label={`Additional charge ${index + 1}`}>
              <Select
                required
                value={charge.priceTypeId}
                onChange={(e) =>
                  setCharges(
                    charges.map((c, i) =>
                      i === index ? { ...c, priceTypeId: e.target.value } : c,
                    ),
                  )
                }
              >
                <option value="">Choose a price type</option>
                {rows
                  .filter((r) => r.active || r.id === charge.priceTypeId)
                  .map((r) => (
                    <option
                      key={r.id}
                      value={r.id}
                      disabled={
                        !r.active ||
                        charges.some(
                          (c, i) => i !== index && c.priceTypeId === r.id,
                        )
                      }
                    >
                      {r.name} · {inr(r.unitPricePaise)} / {r.unitLabel}
                      {r.active ? "" : " (retired - remove)"}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={`Charge ${index + 1} quantity`}>
              <Input
                required
                type="number"
                min={1}
                step={1}
                value={Number.isNaN(charge.quantity) ? "" : charge.quantity}
                onChange={(e) =>
                  setCharges(
                    charges.map((c, i) =>
                      i === index
                        ? { ...c, quantity: Number(e.target.value) }
                        : c,
                    ),
                  )
                }
              />
            </Field>
            <Button
              variant="ghost"
              onClick={() => setCharges(charges.filter((_, i) => i !== index))}
            >
              Remove charge {index + 1}
            </Button>
          </div>
        ))}
        <More query={catalog} />
        <Button
          variant="secondary"
          onClick={() =>
            setCharges([...charges, { priceTypeId: "", quantity: 1 }])
          }
        >
          + Additional charge
        </Button>
        {!rows.some((r) => r.active) && (
          <p className="text-sm text-muted">
            The owner can add price types in Settings → Pricing & invoices.
          </p>
        )}
      </State>
    </Form>
  );
}

function InvoiceShare({
  value,
  onClose,
}: {
  value: InvoiceExport;
  onClose: () => void;
}) {
  const message = invoiceMessage(value);
  const href = invoiceWhatsAppHref(value);
  const preview = useRef<HTMLTextAreaElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState("");
  const allowed = () =>
    assertRequestAccess("POST", `/invoices/${value.invoice.id}/exports`);
  function download() {
    allowed();
    if (!file) return;
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setStatus(
      "PDF downloaded. Attach it in the client’s WhatsApp conversation.",
    );
  }
  async function shareFile() {
    allowed();
    if (!file) return;
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      download();
      return;
    }
    try {
      await navigator.share({
        files: [file],
        title: `Golden Leaf invoice ${value.invoice.number}`,
      });
      setStatus(
        "PDF handed to your device’s share menu. Check the recipient and send it there.",
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setStatus("Sharing cancelled. The PDF is still ready.");
        return;
      }
      setStatus(
        "File sharing is unavailable. Download the PDF and attach it manually.",
      );
      setError(err);
    }
  }
  return (
    <Modal
      title={`Share invoice ${value.invoice.number}`}
      onClose={onClose}
      wide
    >
      <div className="space-y-4">
        {value.invoice.status === "superseded" && (
          <p role="alert" className="text-danger">
            Superseded invoice — for historical reference.
          </p>
        )}
        <InvoiceLines lines={value.lines} total={value.invoice.totalPaise} />
        <p>
          Paid {inr(value.payments.paidPaise)} · Balance{" "}
          {inr(value.payments.balancePaise)}
          {value.payments.excessPaise > 0 &&
            ` · Excess ${inr(value.payments.excessPaise)}`}
        </p>
        <p className="text-sm text-muted">
          Payments as of {fmtDateTime(value.payments.asOf)}. Reopen the preview
          to include later payments.
        </p>
        <Field label="WhatsApp invoice text">
          <textarea
            ref={preview}
            readOnly
            value={message}
            rows={9}
            className="w-full rounded-2xl border border-line p-3 text-sm"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {href ? (
            <LinkButton
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              variant="success"
            >
              Open WhatsApp text
            </LinkButton>
          ) : (
            <p className="text-sm text-muted">
              Add a valid client phone number to open WhatsApp directly. You can
              still copy the text and share the PDF.
            </p>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              allowed();
              void navigator.clipboard?.writeText(message).then(
                () => setStatus("Invoice text copied."),
                () => {
                  preview.current?.focus();
                  preview.current?.select();
                  setStatus("Copy the selected invoice text manually.");
                },
              );
              if (!navigator.clipboard) {
                preview.current?.focus();
                preview.current?.select();
                setStatus("Copy the selected invoice text manually.");
              }
            }}
          >
            Copy invoice text
          </Button>
        </div>
        {!file ? (
          <Button
            onClick={async () => {
              allowed();
              const { invoicePdfFile } = await import("@/lib/invoicePdf");
              const next = await invoicePdfFile(value);
              allowed();
              setFile(next);
            }}
            successText="Invoice PDF is ready."
          >
            Prepare PDF
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setError(null);
                void shareFile().catch(setError);
              }}
            >
              Share PDF file
            </Button>
            <Button variant="secondary" onClick={download}>
              Download PDF
            </Button>
          </div>
        )}
        <p className="text-sm text-muted">
          Choose the client in WhatsApp and send the message or attachment
          yourself. Opening a share menu does not confirm delivery.
        </p>
        {error != null && <Failure error={error} />}
        <p role="status" className="text-sm text-muted">
          {status}
        </p>
      </div>
    </Modal>
  );
}

export function PricingSettings() {
  const me = useMe();
  if (!canInvoice(me) || me?.role !== "owner") return null;
  return (
    <div className="space-y-4">
      <PriceTypes />
      <BillingSettings />
    </div>
  );
}
function PriceTypes() {
  const q = usePages<PriceType>("/pricing/price-types");
  const [editing, setEditing] = useState<PriceType | null | undefined>();
  const a = useWrite();
  return (
    <Card
      title="Price types"
      hint="Fixed additional charges for event and rental invoices. Only the owner can change these rates."
    >
      <div className="space-y-3 p-4">
        <Button onClick={() => setEditing(null)}>+ Add price type</Button>
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((rate) => (
              <div
                key={rate.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3"
              >
                <div>
                  <p className="font-semibold">{rate.name}</p>
                  <p className="text-sm text-muted">
                    {inr(rate.unitPricePaise)} / {rate.unitLabel} ·{" "}
                    {rate.active ? "Active" : "Retired"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditing(rate)}>
                    Edit rate
                  </Button>
                  <Action
                    method="PATCH"
                    path={`/pricing/price-types/${rate.id}`}
                    body={{ active: !rate.active, revision: rate.revision }}
                  >
                    {rate.active ? "Retire" : "Restore"}
                  </Action>
                </div>
              </div>
            ))}
          <More query={q} />
        </State>
      </div>
      {editing !== undefined && (
        <Modal
          title={editing ? "Edit price type" : "Add price type"}
          onClose={() => setEditing(undefined)}
        >
          <Form
            onSubmit={async (d) => {
              await a.write(
                editing ? "PATCH" : "POST",
                `/pricing/price-types${editing ? `/${editing.id}` : ""}`,
                {
                  name: text(d, "name"),
                  unitLabel: text(d, "unitLabel"),
                  unitPricePaise: pricePaise(text(d, "price")),
                  ...(editing ? { revision: editing.revision } : {}),
                },
              );
              setEditing(undefined);
            }}
          >
            <FormFields
              fields={[
                {
                  name: "name",
                  label: "Charge name",
                  required: true,
                  maxLength: 120,
                  value: editing?.name,
                },
                {
                  name: "unitLabel",
                  label: "Charged per",
                  required: true,
                  maxLength: 40,
                  value: editing?.unitLabel || "job",
                  hint: "For example: job, person or trip.",
                },
                {
                  name: "price",
                  label: "Fixed price (₹)",
                  type: "number",
                  min: 0,
                  step: 0.01,
                  required: true,
                  value: editing ? editing.unitPricePaise / 100 : "",
                },
              ]}
            />
          </Form>
        </Modal>
      )}
    </Card>
  );
}
function BillingSettings() {
  const q = useApi<BillingProfile>("/pricing/billing-profile");
  const a = useWrite();
  return (
    <Card
      title="Invoice billing details"
      hint="Golden Leaf branding. Invoices in this version do not calculate GST."
    >
      <div className="p-4">
        <State query={q}>
          {q.data && (
            <Form
              key={q.data.revision}
              submit="Save billing details"
              onSubmit={async (d) => {
                await a.write("PUT", "/pricing/billing-profile", {
                  businessName: "Golden Leaf",
                  revision: q.data!.revision,
                  ...Object.fromEntries(
                    [
                      "address",
                      "phone",
                      "email",
                      "paymentInstructions",
                      "terms",
                    ].map((key) => [key, text(d, key)]),
                  ),
                });
              }}
            >
              <FormFields
                fields={[
                  {
                    name: "address",
                    label: "Business address",
                    type: "textarea",
                    maxLength: 600,
                    value: q.data.address,
                  },
                  {
                    name: "phone",
                    label: "Business phone",
                    type: "tel",
                    maxLength: 40,
                    value: q.data.phone,
                  },
                  {
                    name: "email",
                    label: "Business email",
                    type: "email",
                    maxLength: 120,
                    value: q.data.email,
                  },
                  {
                    name: "paymentInstructions",
                    label: "Payment instructions",
                    type: "textarea",
                    maxLength: 1000,
                    value: q.data.paymentInstructions,
                  },
                  {
                    name: "terms",
                    label: "Invoice terms",
                    type: "textarea",
                    maxLength: 2000,
                    value: q.data.terms,
                  },
                ]}
              />
            </Form>
          )}
        </State>
      </div>
    </Card>
  );
}
