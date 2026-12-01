import { validateInvoiceExport, type InvoiceExport } from "../invoices";

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const string = (v: unknown) => typeof v === "string";
const money = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const nullableString = (v: unknown) => v === null || string(v);
const pick = (v: unknown, keys: string[]) => {
  if (!object(v)) throw new Error("Expected an invoice object.");
  return Object.fromEntries(keys.filter((k) => k in v).map((k) => [k, v[k]]));
};
const require = (condition: boolean) => {
  if (!condition) throw new Error("Invalid invoice API response.");
};
const summary = (v: unknown) => {
  const r = pick(v, [
    "id",
    "number",
    "status",
    "issuedAt",
    "totalPaise",
    "replacesInvoiceId",
  ]);
  require(
    string(r.id) &&
      string(r.number) &&
      ["issued", "superseded"].includes(String(r.status)) &&
      string(r.issuedAt) &&
      Number.isFinite(Date.parse(String(r.issuedAt))) &&
      money(r.totalPaise) &&
      nullableString(r.replacesInvoiceId),
  );
  return r;
};
const line = (v: unknown) => {
  const r = pick(v, [
    "kind",
    "sourceId",
    "description",
    "quantity",
    "unitLabel",
    "unitPricePaise",
    "amountPaise",
  ]);
  require(
    ["stock", "additional"].includes(String(r.kind)) &&
      string(r.sourceId) &&
      string(r.description) &&
      string(r.unitLabel) &&
      money(r.quantity) &&
      Number(r.quantity) > 0 &&
      (r.unitPricePaise === null || money(r.unitPricePaise)) &&
      (r.amountPaise === null || money(r.amountPaise)),
  );
  require(
    r.unitPricePaise === null
      ? r.amountPaise === null
      : r.amountPaise === Number(r.unitPricePaise) * Number(r.quantity),
  );
  return r;
};
const profile = (v: unknown) => {
  const r = pick(v, [
    "businessName",
    "address",
    "phone",
    "email",
    "paymentInstructions",
    "terms",
    "revision",
  ]);
  require(
    r.businessName === "Golden Leaf" &&
      Object.values(r).every(string) &&
      Object.keys(r).length === 7,
  );
  return r;
};
const priceType = (v: unknown) => {
  const r = pick(v, [
    "id",
    "name",
    "unitLabel",
    "unitPricePaise",
    "active",
    "revision",
  ]);
  require(
    string(r.id) &&
      string(r.name) &&
      string(r.unitLabel) &&
      money(r.unitPricePaise) &&
      typeof r.active === "boolean" &&
      string(r.revision),
  );
  return r;
};

/** A narrow allowlist prevents invoice access from becoming company-finance access. */
export function invoiceContractResponse(path: string, data: unknown): unknown {
  const route = new URL(path, "https://local.invalid").pathname.replace(
    /^\/api\/v1/,
    "",
  );
  if (route.startsWith("/pricing/stock-items/")) {
    const r = pick(data, ["stockItemId", "unitPricePaise", "revision"]);
    require(
      string(r.stockItemId) &&
        (r.unitPricePaise === null || money(r.unitPricePaise)) &&
        string(r.revision),
    );
    return r;
  }
  if (route.startsWith("/pricing/price-types"))
    return Array.isArray(data) ? data.map(priceType) : priceType(data);
  if (route === "/pricing/billing-profile") return profile(data);
  if (route.endsWith("/exports")) {
    const r = pick(data, [
      "exportId",
      "invoice",
      "seller",
      "customer",
      "booking",
      "lines",
      "payments",
    ]);
    r.invoice = summary(r.invoice);
    r.seller = profile(r.seller);
    const customer = (r.customer = pick(r.customer, ["name", "phone"]));
    const b = (r.booking = pick(r.booking, [
      "id",
      "title",
      "type",
      "startAt",
      "endAt",
      "venue",
    ]));
    require(
      Object.keys(customer).length === 2 &&
        Object.values(customer).every(string) &&
        Object.keys(b).length === 6 &&
        Object.values(b).every(string) &&
        ["event", "rental"].includes(String(b.type)) &&
        Number.isFinite(Date.parse(String(b.startAt))) &&
        Number.isFinite(Date.parse(String(b.endAt))),
    );
    require(Array.isArray(r.lines));
    r.lines = (r.lines as unknown[]).map(line);
    r.payments = pick(r.payments, [
      "paidPaise",
      "balancePaise",
      "excessPaise",
      "asOf",
    ]);
    validateInvoiceExport(r as InvoiceExport);
    return r;
  }
  if (route === "/invoices") {
    const r = pick(data, ["draft", "current", "history", "allocationChanged"]);
    require(
      Array.isArray(r.history) && typeof r.allocationChanged === "boolean",
    );
    r.history = (r.history as unknown[]).map(summary);
    r.current = r.current === null ? null : summary(r.current);
    r.draft = r.draft === null ? null : draft(r.draft);
    return r;
  }
  if (route === "/invoices/draft") return draft(data);
  if (route === "/invoices/draft/issue") return summary(data);
  throw new Error("Unknown invoice API route.");
}
function draft(v: unknown) {
  const r = pick(v, [
    "revision",
    "bookingId",
    "replacesInvoiceId",
    "additionalCharges",
    "lines",
    "totalPaise",
    "issues",
  ]);
  require(
    string(r.revision) &&
      string(r.bookingId) &&
      nullableString(r.replacesInvoiceId) &&
      Array.isArray(r.additionalCharges) &&
      Array.isArray(r.lines) &&
      (r.totalPaise === null || money(r.totalPaise)) &&
      Array.isArray(r.issues) &&
      r.issues.every(string),
  );
  r.lines = (r.lines as unknown[]).map(line);
  r.additionalCharges = (r.additionalCharges as unknown[]).map((c) => {
    const row = pick(c, ["priceTypeId", "quantity"]);
    require(
      string(row.priceTypeId) &&
        money(row.quantity) &&
        Number(row.quantity) > 0,
    );
    return row;
  });
  const lines = r.lines as { amountPaise: number | null }[];
  const sum = lines.some((l) => l.amountPaise === null)
    ? null
    : lines.reduce((n, l) => n + l.amountPaise!, 0);
  require(r.totalPaise === sum && (sum === null || money(sum)));
  return r;
}
