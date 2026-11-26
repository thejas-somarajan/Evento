/** Read-only contract/auth/CORS checks. Never signs in or sends financial POSTs. */
import { writeFile } from "node:fs/promises";
const base = (
  process.env.EVENTO_API_BASE_URL ||
  "https://evento-backend-stage.evento-backend.workers.dev/api/v1"
).replace(/\/$/, "");
const origin = process.env.EVENTO_UI_ORIGIN || "http://localhost:3000";
const report = {
  checkedAt: new Date().toISOString(),
  base,
  origin,
  checks: [],
  authenticatedFlowTested: false,
  financialWrites: false,
};
function require(condition, description) {
  if (!condition) throw new Error(description);
}
async function fetchApi(path, options = {}) {
  return fetch(base + path, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
}
const contract = await fetchApi("/openapi.json");
require(contract.ok, `Contract returned ${contract.status}`);
const spec = await contract.json();
report.contractVersion = spec.info.version;
const operations = [
  ["get", "/me/payroll"],
  ["get", "/me/salary-advances"],
  ["post", "/me/salary-advances"],
  ["post", "/me/salary-advances/{advanceId}/cancellation"],
  ["get", "/salary-advances"],
  ["post", "/salary-advances/{advanceId}/decision"],
  ["post", "/salary-advances/{advanceId}/payment"],
];
for (const [method, path] of operations) {
  require(spec.paths[path]?.[
    method
  ], `Missing ${method.toUpperCase()} ${path}`);
  report.checks.push({
    check: "published operation",
    method: method.toUpperCase(),
    path,
    passed: true,
  });
}
function resolve(schema) {
  if (!schema?.$ref) return schema;
  require(schema.$ref.startsWith(
    "#/components/schemas/",
  ), "Unsupported schema reference");
  return resolve(spec.components.schemas[schema.$ref.split("/").at(-1)]);
}
const session = resolve(spec.components.schemas.Session);
const features = resolve(session.properties.features);
require(features?.properties?.salaryAdvancesV1?.type ===
  "boolean", "Missing session salary feature flag");
const advance = resolve(spec.components.schemas.SalaryAdvance);
const capabilities = resolve(advance.properties.capabilities);
require(["canApprove", "canReject", "canPay", "canCancel"].every((key) =>
  capabilities.required.includes(key),
), "Incomplete action capabilities");
require(["pending", "approved", "paid", "rejected", "cancelled"].every(
  (state) => advance.properties.status.enum.includes(state),
), "Incomplete advance states");
const alert = spec.components.schemas.AlertView;
require([
  "pending_salary_advances",
  "approved_salary_advances",
  "salary_due",
].every((kind) =>
  alert.properties.kind.enum.includes(kind),
), "Missing salary alert kinds");
require(["salary_advances", "payroll"].every((type) =>
  alert.properties.target.properties.type.enum.includes(type),
), "Missing salary alert destinations");
require(alert.properties.target.properties
  .month, "Salary alerts need their payroll month");
report.checks.push({
  check: "feature, request states, capabilities and alert contract",
  passed: true,
});
const month = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
}).format(new Date());
for (const path of [
  `/me/payroll?month=${month}`,
  "/me/salary-advances?status=outstanding&limit=1",
  "/salary-advances?status=outstanding&limit=1",
]) {
  const response = await fetchApi(path);
  require(response.status ===
    401, `${path} returned ${response.status}; expected unauthenticated 401`);
  const error = await response.json();
  require(typeof error.error?.code ===
    "string", `${path} did not return the standard error envelope`);
  report.checks.push({
    check: "unauthenticated GET denied",
    path,
    status: response.status,
    passed: true,
  });
}
for (const path of [
  "/me/salary-advances",
  "/me/salary-advances/__availability_check__/cancellation",
  "/salary-advances/__availability_check__/decision",
  "/salary-advances/__availability_check__/payment",
]) {
  const response = await fetchApi(path, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,idempotency-key",
    },
  });
  require(response.ok, `CORS preflight failed for ${path}: ${response.status}`);
  require(response.headers.get("access-control-allow-origin") ===
    origin, `CORS origin missing for ${path}`);
  require(response.headers.get("access-control-allow-credentials") ===
    "true", `Credentialed CORS missing for ${path}`);
  require(response.headers
    .get("access-control-allow-methods")
    ?.split(/\s*,\s*/)
    .includes("POST"), `POST CORS permission missing for ${path}`);
  const allowedHeaders =
    response.headers
      .get("access-control-allow-headers")
      ?.toLowerCase()
      .split(/\s*,\s*/) || [];
  require(["content-type", "idempotency-key"].every((key) =>
    allowedHeaders.includes(key),
  ), `Required CORS headers missing for ${path}`);
  report.checks.push({
    check: "credentialed POST preflight (OPTIONS only)",
    path,
    status: response.status,
    passed: true,
  });
}
if (process.argv[2])
  await writeFile(process.argv[2], JSON.stringify(report, null, 2) + "\n");
console.log(
  `PASS ${report.checks.length} salary API contract/auth/CORS checks; no login or financial writes. Authenticated flows and backend accounting remain unverified.`,
);
