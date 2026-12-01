/** Read-only published-contract, signed-out authorization and CORS checks. No login or business writes. */
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const base = (
  process.env.EVENTO_API_BASE_URL ||
  "https://evento-backend-stage.evento-backend.workers.dev/api/v1"
).replace(/\/$/, "");
const origins = (
  process.env.EVENTO_UI_ORIGINS ||
  "http://localhost:3000,https://evento.evento-backend.workers.dev"
)
  .split(",")
  .map((v) => v.trim())
  .filter(Boolean);
const expected = JSON.parse(
  await readFile(
    new URL("../Docs/openapi-published-2026-12-01.json", import.meta.url),
    "utf8",
  ),
);
const fetchApi = (path, options = {}) =>
  fetch(base + path, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
const response = await fetchApi("/openapi.json");
if (!response.ok) throw new Error(`OpenAPI HTTP ${response.status}`);
const raw = await response.text(),
  live = JSON.parse(raw);
const resolve = (doc, schema) => {
  if (!schema) return schema;
  if (schema.$ref)
    return {
      ...resolve(doc, doc.components.schemas[schema.$ref.split("/").at(-1)]),
      ...Object.fromEntries(
        Object.entries(schema).filter(([k]) => k !== "$ref"),
      ),
    };
  if (schema.allOf)
    return schema.allOf
      .map((part) => resolve(doc, part))
      .reduce(
        (out, part) => ({
          ...part,
          ...out,
          properties: { ...part.properties, ...out.properties },
          required: [
            ...new Set([...(part.required || []), ...(out.required || [])]),
          ],
        }),
        { ...schema },
      );
  return schema;
};
const report = {
  checkedAt: new Date().toISOString(),
  base,
  contractVersion: live.info.version,
  publishedContractSha256: createHash("sha256").update(raw).digest("hex"),
  authenticatedFlowTested: false,
  operationalWrites: false,
  loginAttempted: false,
  checks: [],
  schemaDifferences: [],
  documentationNotes: [],
  unverified: [
    "Actual authenticated session flag values",
    "Runtime role permissions and financial redaction",
    "Price persistence/revision conflicts",
    "Invoice numbering, snapshots, idempotency and payment calculations",
  ],
};
const add = (check, passed, details = {}) =>
  report.checks.push({ check, passed, ...details });
for (const [path, methods] of Object.entries(expected.paths).filter(([p]) =>
  /^\/(pricing|invoices)(\/|$)/.test(p),
))
  for (const method of Object.keys(methods).filter((m) =>
    ["get", "post", "put", "patch", "delete"].includes(m),
  ))
    add("published operation", !!live.paths[path]?.[method], {
      method: method.toUpperCase(),
      path,
    });
for (const flag of ["employeeAccessV3", "invoicingV1"])
  add(
    "published session feature",
    live.components.schemas.SessionFeatures?.properties?.[flag]?.type ===
      "boolean",
    { flag },
  );
const variants = (schema) => [
  ...(schema?.enum || []),
  ...(schema?.anyOf || []).flatMap(variants),
  ...(schema?.oneOf || []).flatMap(variants),
];
add(
  "catalog version 3 published",
  variants(
    live.components.schemas.PermissionCatalog?.properties?.version,
  ).includes(3),
);
function compare(e, a, path, mode = "response") {
  e = resolve(expected, e);
  a = resolve(live, a);
  if (!a) {
    report.schemaDifferences.push(`${path}: missing`);
    return;
  }
  if (e.type && a.type !== e.type)
    report.schemaDifferences.push(
      `${path}: type ${a.type}, expected ${e.type}`,
    );
  for (const key of e.required || [])
    if (!a.required?.includes(key))
      report.schemaDifferences.push(`${path}.${key}: not required`);
  for (const [key, schema] of Object.entries(e.properties || {}))
    compare(schema, a.properties?.[key], `${path}.${key}`, mode);
  if (e.items) compare(e.items, a.items, `${path}[]`, mode);
  if (mode === "request" && e.nullable && !a.nullable)
    report.schemaDifferences.push(`${path}: expected nullable`);
  if (e.enum?.some((v) => !a.enum?.includes(v)))
    report.schemaDifferences.push(`${path}: missing enum values`);
}
const schemas = [
  "StockClientPrice",
  "InvoicePriceType",
  "InvoiceBillingProfile",
  "InvoiceChargeSelection",
  "InvoiceLine",
  "IssuedInvoiceLine",
  "ClientInvoiceDraft",
  "ClientInvoiceSummary",
  "BookingClientInvoices",
  "ClientInvoiceExport",
  "CreateStockItemRequest",
  "PatchStockItemRequest",
];
for (const name of schemas)
  compare(
    expected.components.schemas[name],
    live.components.schemas[name],
    name,
  );
add(
  "required client schema fields/types",
  report.schemaDifferences.length === 0,
  { schemas },
);
for (const [path, method] of [
  ["/pricing/stock-items/{itemId}", "patch"],
  ["/pricing/price-types", "post"],
  ["/pricing/price-types/{priceTypeId}", "patch"],
  ["/pricing/billing-profile", "put"],
  ["/invoices/draft", "put"],
  ["/invoices/draft/issue", "post"],
]) {
  const before = report.schemaDifferences.length;
  compare(
    expected.paths[path][method].requestBody.content["application/json"].schema,
    live.paths[path]?.[method]?.requestBody?.content?.["application/json"]
      ?.schema,
    `${method.toUpperCase()} ${path}`,
    "request",
  );
  add(
    "published write body compatibility",
    before === report.schemaDifferences.length,
    { method: method.toUpperCase(), path },
  );
}
add(
  "personal payroll payment history published",
  live.components.schemas.MyPayroll?.properties?.payments?.type === "array",
);
if (/Evento|Kaifan/i.test(live.info.title || ""))
  report.documentationNotes.push(
    "API metadata retains old Evento/Kaifan branding.",
  );
if (live.info.version === "1.2.0")
  report.documentationNotes.push(
    "API version remains 1.2.0 despite newly published operations; publish an accurate release version.",
  );
if (live.components.schemas.ClientInvoiceSummary?.nullable)
  report.documentationNotes.push(
    "ClientInvoiceSummary is globally nullable; limit nullability to BookingClientInvoices.current, not issued/export/history records.",
  );
if (live.components.schemas.ClientInvoiceDraft?.nullable)
  report.documentationNotes.push(
    "ClientInvoiceDraft is globally nullable; limit nullability to BookingClientInvoices.draft, not successful preview responses.",
  );
const tasks = [];
for (const origin of origins) {
  for (const path of [
    "/auth/session",
    "/pricing/stock-items/__availability_check__",
    "/pricing/price-types",
    "/pricing/billing-profile",
    "/invoices?bookingId=__availability_check__",
    "/permissions/catalog",
    "/salary-advances?limit=1",
    "/me/payroll?month=2026-12",
  ])
    tasks.push(async () => {
      const r = await fetchApi(path, { headers: { Origin: origin } });
      let body;
      try {
        body = await r.json();
      } catch {
        body = {};
      }
      add(
        "signed-out GET denied with credentialed CORS",
        r.status === 401 &&
          typeof body.error?.code === "string" &&
          typeof body.error?.requestId === "string" &&
          r.headers.get("access-control-allow-origin") === origin &&
          r.headers.get("access-control-allow-credentials") === "true",
        { path, origin, status: r.status, errorCode: body.error?.code },
      );
    });
  for (const [method, path] of [
    ["PATCH", "/pricing/stock-items/__availability_check__"],
    ["POST", "/stock/items"],
    ["PATCH", "/stock/items/__availability_check__"],
    ["POST", "/pricing/price-types"],
    ["PATCH", "/pricing/price-types/__availability_check__"],
    ["PUT", "/pricing/billing-profile"],
    ["PUT", "/invoices/draft"],
    ["POST", "/invoices/draft/issue"],
    ["POST", "/invoices/__availability_check__/exports"],
    ["PUT", "/staff/__availability_check__/permissions"],
  ])
    tasks.push(async () => {
      const r = await fetchApi(path, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": method,
          "Access-Control-Request-Headers": "content-type,idempotency-key",
        },
      });
      const methods = (
          r.headers.get("access-control-allow-methods") || ""
        ).split(/\s*,\s*/),
        headers = (r.headers.get("access-control-allow-headers") || "")
          .toLowerCase()
          .split(/\s*,\s*/);
      add(
        "write preflight only - no write sent",
        r.ok &&
          r.headers.get("access-control-allow-origin") === origin &&
          r.headers.get("access-control-allow-credentials") === "true" &&
          methods.includes(method) &&
          ["content-type", "idempotency-key"].every((h) => headers.includes(h)),
        { method, path, origin, status: r.status },
      );
    });
}
for (let i = 0; i < tasks.length; i += 4) {
  const results = await Promise.allSettled(
    tasks.slice(i, i + 4).map((task) => task()),
  );
  results.forEach((result, j) => {
    if (result.status === "rejected")
      add("network check", false, {
        task: i + j,
        error: result.reason.message,
      });
  });
}
report.summary = {
  passed: report.checks.filter((c) => c.passed).length,
  failed: report.checks.filter((c) => !c.passed).length,
};
if (process.argv[2])
  await writeFile(process.argv[2], JSON.stringify(report, null, 2) + "\n");
console.log(
  JSON.stringify(
    {
      summary: report.summary,
      schemaDifferences: report.schemaDifferences,
      failedChecks: report.checks.filter((c) => !c.passed),
      documentationNotes: report.documentationNotes,
      authenticatedFlowTested: false,
      operationalWrites: false,
    },
    null,
    2,
  ),
);
if (report.summary.failed) process.exitCode = 1;
