import { readFileSync, writeFileSync } from "node:fs";

// Extend the proposed v3 contract; never change the published v1.2 snapshot.
const doc = JSON.parse(
  readFileSync("Docs/openapi-employee-access-v3.proposed.json", "utf8"),
);
const schemas = doc.components.schemas;
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const str = (maxLength = 160) => ({ type: "string", maxLength });
const id = { ...str(120), minLength: 1 };
const nullableId = { ...id, nullable: true };
const money = {
  type: "integer",
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
  description: "INR paise; use exact integer arithmetic and reject overflow.",
};
const nullableMoney = { ...money, nullable: true };
const quantity = {
  type: "integer",
  minimum: 1,
  maximum: Number.MAX_SAFE_INTEGER,
};
const bool = { type: "boolean" };
const date = { type: "string", format: "date-time" };
const array = (items) => ({ type: "array", items });
const obj = (properties, required = Object.keys(properties)) => ({
  type: "object",
  additionalProperties: false,
  properties,
  required,
});
const response = (schema, description = "Success") => ({
  description,
  content: { "application/json": { schema: obj({ data: schema }) } },
});
const parameter = (name, location = "path") => ({
  name,
  in: location,
  required: true,
  schema: id,
});
const errors = Object.fromEntries(
  [401, 403, 404, 409, 422].map((code) => [
    code,
    {
      description: {
        401: "Sign in required",
        403: "Role, feature or access denied",
        404: "Not found or outside authorized booking scope",
        409: "Revision, rate, allocation or current invoice changed; refresh and review",
        422: "Invalid fields, unpriced stock, retired rates or invalid totals",
      }[code],
    },
  ]),
);
function op(method, name, result, body, parameters = [], description = "") {
  return {
    operationId: name,
    tags: ["Client invoices (proposed)"],
    description,
    "x-golden-leaf-roles": description.startsWith("Owner only")
      ? ["owner"]
      : ["owner", "manager"],
    parameters: [
      ...parameters,
      ...(method === "post"
        ? [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: id,
            },
          ]
        : []),
    ],
    ...(body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: body } },
          },
        }
      : {}),
    responses: { 200: response(result), ...errors },
  };
}
schemas.SessionFeatures.properties.invoicingV1 = {
  type: "boolean",
  description:
    "Enable only after permanent-worker/manager/owner stock pricing, owner-controlled additional-charge rates, immutable numbered invoices, scoped current payments, export snapshots and server authorization are enforced. Independent of employeeAccessV3.",
};
schemas.CreateStockItemRequest.properties.unitPricePaise = {
  ...nullableMoney,
  description:
    "Client stock rate editable by active owners, managers and permanent workers with existing stock creation access. Missing/null means Not priced; explicit zero means free. Temporary workers cannot supply the field.",
};
schemas.PatchStockItemRequest.properties.unitPricePaise = {
  ...nullableMoney,
  description:
    "Owners, managers and permanent workers with stock edit access may supply this field. Require priceRevision. Price-only edits use PATCH /pricing/stock-items/{itemId} without granting inventory edit access.",
};
schemas.PatchStockItemRequest.properties.priceRevision = id;
schemas.StockClientPrice = obj({
  stockItemId: id,
  unitPricePaise: nullableMoney,
  revision: id,
});
schemas.InvoicePriceType = obj({
  id,
  name: { ...str(120), minLength: 1 },
  unitLabel: { ...str(40), minLength: 1 },
  unitPricePaise: money,
  active: bool,
  revision: id,
});
schemas.InvoiceBillingProfile = obj({
  businessName: { type: "string", enum: ["Golden Leaf"] },
  address: str(600),
  phone: str(40),
  email: str(120),
  paymentInstructions: str(1000),
  terms: str(2000),
  revision: id,
});
schemas.InvoiceChargeSelection = obj({ priceTypeId: id, quantity });
schemas.InvoiceLine = obj({
  kind: { type: "string", enum: ["stock", "additional"] },
  sourceId: id,
  description: { ...str(600), minLength: 1 },
  quantity,
  unitLabel: { ...str(40), minLength: 1 },
  unitPricePaise: nullableMoney,
  amountPaise: nullableMoney,
});
schemas.IssuedInvoiceLine = structuredClone(schemas.InvoiceLine);
schemas.IssuedInvoiceLine.properties.unitPricePaise = money;
schemas.IssuedInvoiceLine.properties.amountPaise = money;
schemas.ClientInvoiceDraft = obj({
  revision: id,
  bookingId: id,
  replacesInvoiceId: nullableId,
  additionalCharges: array(ref("InvoiceChargeSelection")),
  lines: array(ref("InvoiceLine")),
  totalPaise: nullableMoney,
  issues: array(str(600)),
});
schemas.ClientInvoiceSummary = obj({
  id,
  number: { ...str(40), pattern: "^GL-[0-9]{4}-[0-9]{6,}$" },
  status: { type: "string", enum: ["issued", "superseded"] },
  issuedAt: date,
  totalPaise: money,
  replacesInvoiceId: nullableId,
});
schemas.BookingClientInvoices = obj({
  draft: { ...ref("ClientInvoiceDraft"), nullable: true },
  current: { ...ref("ClientInvoiceSummary"), nullable: true },
  history: array(ref("ClientInvoiceSummary")),
  allocationChanged: bool,
});
schemas.ClientInvoiceExport = obj({
  exportId: id,
  invoice: ref("ClientInvoiceSummary"),
  seller: ref("InvoiceBillingProfile"),
  customer: obj({ name: str(160), phone: str(40) }),
  booking: obj({
    id,
    title: str(160),
    type: { type: "string", enum: ["event", "rental"] },
    startAt: date,
    endAt: date,
    venue: str(600),
  }),
  lines: { ...array(ref("IssuedInvoiceLine")), minItems: 1 },
  payments: obj({
    paidPaise: money,
    balancePaise: money,
    excessPaise: money,
    asOf: date,
  }),
});
const rateBody = obj({
  name: { ...str(120), minLength: 1 },
  unitLabel: { ...str(40), minLength: 1 },
  unitPricePaise: money,
});
doc.paths["/pricing/stock-items/{itemId}"] = {
  get: op(
    "get",
    "getStockClientPrice",
    ref("StockClientPrice"),
    null,
    [parameter("itemId")],
    "Owners, managers and permanent workers may read this client stock rate. Temporary workers/public denied. No internal purchase costs, invoice or inventory administration grants.",
  ),
  patch: op(
    "patch",
    "updateStockClientPrice",
    ref("StockClientPrice"),
    obj({ unitPricePaise: nullableMoney, revision: id }),
    [parameter("itemId")],
    "Owners, managers and permanent workers may set/clear the per-piece stock rate using a revision check, independently of stock.edit. Temporary workers/public denied. Reject inventory fields, additional-charge rate fields and all unknown properties. Preserve issued invoice snapshots; invalidate stale draft rate revisions.",
  ),
};
for (const operation of Object.values(
  doc.paths["/pricing/stock-items/{itemId}"],
))
  operation["x-golden-leaf-roles"] = ["owner", "manager", "worker:permanent"];
doc.paths["/pricing/price-types"] = {
  get: {
    ...op("get", "listInvoicePriceTypes", array(ref("InvoicePriceType"))),
    parameters: [{ name: "cursor", in: "query", schema: str() }],
    responses: {
      200: {
        description: "Paginated active and retired rates",
        content: {
          "application/json": {
            schema: obj({
              data: array(ref("InvoicePriceType")),
              nextCursor: { type: "string", nullable: true },
            }),
          },
        },
      },
      ...errors,
    },
  },
  post: op(
    "post",
    "createInvoicePriceType",
    ref("InvoicePriceType"),
    rateBody,
    [],
    "Owner only. Create a fixed client charge; default active=true.",
  ),
};
doc.paths["/pricing/price-types/{priceTypeId}"] = {
  patch: op(
    "patch",
    "updateInvoicePriceType",
    ref("InvoicePriceType"),
    obj({ ...rateBody.properties, active: bool, revision: id }, ["revision"]),
    [parameter("priceTypeId")],
    "Owner only. Change or retire rates using revision checks; issued snapshots never change.",
  ),
};
doc.paths["/pricing/billing-profile"] = {
  get: op(
    "get",
    "getInvoiceBillingProfile",
    ref("InvoiceBillingProfile"),
    null,
    [],
    "Owner only. Return a default Golden Leaf profile with blank contact fields if unset.",
  ),
  put: op(
    "put",
    "updateInvoiceBillingProfile",
    ref("InvoiceBillingProfile"),
    ref("InvoiceBillingProfile"),
    [],
    "Owner only. Revision-checked seller details for future invoices.",
  ),
};
doc.paths["/invoices"] = {
  get: op(
    "get",
    "getBookingClientInvoices",
    ref("BookingClientInvoices"),
    null,
    [parameter("bookingId", "query")],
    "Owner/manager within authorized booking scope. All versions, one current invoice and at most one shared draft.",
  ),
};
doc.paths["/invoices/draft"] = {
  put: op(
    "put",
    "previewClientInvoice",
    ref("ClientInvoiceDraft"),
    obj({
      bookingId: id,
      revision: nullableId,
      replacesInvoiceId: nullableId,
      additionalCharges: array(ref("InvoiceChargeSelection")),
    }),
    [],
    "Owner/manager. Select rates and quantities only; server snapshots billable allocations, latest rates and seller/client details. null revision creates only if no draft exists; replacement must identify the current invoice. Returned/dispatched lines remain billable. Invalid or retired charge selection=422. Unpriced stock is previewable with null totals and issues, but not issuable.",
  ),
};
doc.paths["/invoices/draft/issue"] = {
  post: op(
    "post",
    "issueClientInvoice",
    ref("ClientInvoiceSummary"),
    obj({ bookingId: id, revision: id }),
    [],
    "Owner/manager. Atomic recheck of draft revision, allocations, rate revisions, client/seller details and current invoice. Reject stale preview=409; unpriced/empty=422. Assign unique GL-YYYY-sequence and immutable line/header snapshots; supersede previous version transactionally. Idempotency replay returns original result before checking consumed draft. Do not create ledger income.",
  ),
};
doc.paths["/invoices/{invoiceId}/exports"] = {
  post: op(
    "post",
    "exportClientInvoice",
    ref("ClientInvoiceExport"),
    obj({}),
    [parameter("invoiceId")],
    "Owner/manager, authenticated only. Persist a canonical export snapshot with current booking payments and asOf; latest nonvoid event_advance/event_management/rental income for this booking only, excluding damage_payment. Current outdated/cancelled/archived invoices cannot be shared through the current flow; historical exports stay available and retain status. Frontend renders an actual PDF locally using the bundled logo/font from this snapshot, and builds WhatsApp text from the same payload. No public URLs or automatic delivery.",
  ),
};
doc.info.version += "+invoicing-v1-proposed";
doc.info.description =
  (doc.info.description || "") +
  "\nPROPOSED client invoicing contract. JSON export is the authenticated PDF-generation interface; the frontend renders the PDF locally without changing server amounts. Deploy independently after employee-access policy acceptance.";
writeFileSync(
  "Docs/openapi-invoicing-v1.proposed.json",
  JSON.stringify(doc, null, 2) + "\n",
);
