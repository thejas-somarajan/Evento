import type { Schema } from "./api/types";
import { UserInputError } from "./errors";
import { inr } from "./format";
import { whatsappPhoneDigits } from "./bookingWhatsApp";

/** Deployed API snapshot captured on 1 December 2026. */
export type StockPrice = Schema<"StockClientPrice">;
export type PriceType = Schema<"InvoicePriceType">;
export type BillingProfile = Schema<"InvoiceBillingProfile">;
export type AdditionalCharge = Schema<"InvoiceChargeSelection">;
export type InvoiceLine = Schema<"InvoiceLine">;
export type InvoiceDraft = NonNullable<Schema<"ClientInvoiceDraft">>;
export type InvoiceSummary = NonNullable<Schema<"ClientInvoiceSummary">>;
// The published summary schema is globally nullable. Keep issued/history records
// strict while the backend restricts nullability to optional current/draft slots.
export type BookingInvoices = Omit<
  Schema<"BookingClientInvoices">,
  "draft" | "current" | "history"
> & {
  draft: InvoiceDraft | null;
  current: InvoiceSummary | null;
  history: InvoiceSummary[];
};
/** Authenticated, server-calculated export. No ledger or internal-cost fields. */
export type InvoiceExport = Omit<Schema<"ClientInvoiceExport">, "invoice"> & {
  invoice: InvoiceSummary;
};
export const invoiceDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value)) + " IST";

/** Decimal parsing avoids floating point rounding in price writes. */
export function pricePaise(value: string, optional = false): number | null {
  const trimmed = value.trim();
  if (optional && !trimmed) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed))
    throw new UserInputError(
      "Enter a non-negative price with up to two decimal places.",
    );
  const [whole, fraction = ""] = trimmed.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount))
    throw new UserInputError("This price is too large.");
  return amount;
}

export function chargeSelections(rows: AdditionalCharge[]): AdditionalCharge[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    if (
      !row.priceTypeId ||
      seen.has(row.priceTypeId) ||
      !Number.isSafeInteger(row.quantity) ||
      row.quantity < 1
    )
      throw new UserInputError(
        "Choose each additional charge once with a whole quantity of at least 1.",
      );
    seen.add(row.priceTypeId);
    return { priceTypeId: row.priceTypeId, quantity: row.quantity };
  });
}

/** Verify arithmetic, never use client arithmetic as the billing source of truth. */
export function validateInvoiceExport(value: InvoiceExport): void {
  const money = (v: number) => Number.isSafeInteger(v) && v >= 0;
  const fail = () => {
    throw new UserInputError(
      "The invoice response is invalid. Refresh it before sharing.",
    );
  };
  if (
    !value?.exportId ||
    !value.invoice?.id ||
    !value.invoice.number ||
    !["issued", "superseded"].includes(value.invoice.status) ||
    !money(value.invoice.totalPaise) ||
    value.seller?.businessName !== "Golden Leaf" ||
    !value.customer ||
    !value.booking ||
    !Array.isArray(value.lines) ||
    !value.lines.length ||
    !value.payments ||
    !Number.isFinite(Date.parse(value.payments.asOf)) ||
    !Number.isFinite(Date.parse(value.invoice.issuedAt))
  )
    return fail();
  let total = 0;
  for (const line of value.lines) {
    if (
      !Number.isSafeInteger(line.quantity) ||
      line.quantity < 1 ||
      !money(line.unitPricePaise) ||
      !money(line.amountPaise) ||
      line.amountPaise !== line.quantity * line.unitPricePaise ||
      typeof line.description !== "string" ||
      !line.description.trim()
    )
      return fail();
    total += line.amountPaise;
    if (!money(total)) return fail();
  }
  const p = value.payments;
  if (
    total !== value.invoice.totalPaise ||
    !money(p.paidPaise) ||
    !money(p.balancePaise) ||
    !money(p.excessPaise) ||
    p.balancePaise !== Math.max(0, total - p.paidPaise) ||
    p.excessPaise !== Math.max(0, p.paidPaise - total)
  )
    fail();
}

export function invoiceMessage(value: InvoiceExport): string {
  validateInvoiceExport(value);
  return [
    `*Golden Leaf | Invoice ${value.invoice.number}*`,
    ...(value.invoice.status === "superseded"
      ? ["SUPERSEDED - historical invoice"]
      : []),
    `Client: ${value.customer.name}`,
    `${value.booking.type === "rental" ? "Rental" : "Event"}: ${value.booking.title}`,
    `${invoiceDate(value.booking.startAt)} - ${invoiceDate(value.booking.endAt)}`,
    ...(value.booking.venue ? [`Venue: ${value.booking.venue}`] : []),
    "",
    ...value.lines.map(
      (line) =>
        `${line.description}: ${line.quantity} ${line.unitLabel} × ${inr(line.unitPricePaise)} = ${inr(line.amountPaise)}`,
    ),
    "",
    `Total: ${inr(value.invoice.totalPaise)}`,
    `Paid: ${inr(value.payments.paidPaise)}`,
    `Balance: ${inr(value.payments.balancePaise)}`,
    ...(value.payments.excessPaise
      ? [`Excess payment: ${inr(value.payments.excessPaise)}`]
      : []),
    `Payments as of ${invoiceDate(value.payments.asOf)}`,
    ...(value.seller.paymentInstructions
      ? ["", value.seller.paymentInstructions]
      : []),
    ...(value.seller.terms ? ["", value.seller.terms] : []),
  ].join("\n");
}

export function invoiceWhatsAppHref(value: InvoiceExport): string | null {
  const phone = whatsappPhoneDigits(value.customer.phone);
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(invoiceMessage(value))}`
    : null;
}

export function invoiceFileName(value: InvoiceExport) {
  return `Golden-Leaf-${value.invoice.number.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
}
