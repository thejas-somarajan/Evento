/** Read-only v2 contract/auth/CORS verification. Never logs in or modifies staff. */
import { writeFile } from "node:fs/promises";
const base = (
  process.env.EVENTO_API_BASE_URL ||
  "https://evento-backend-stage.evento-backend.workers.dev/api/v1"
).replace(/\/$/, "");
const origins = (
  process.env.EVENTO_UI_ORIGINS ||
  "http://localhost:3000,https://evento.evento-backend.workers.dev"
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const report = {
  checkedAt: new Date().toISOString(),
  base,
  origins,
  checks: [],
  authenticatedFlowTested: false,
  operationalWrites: false,
};
function require(condition, message) {
  if (!condition) throw new Error(message);
}
async function get(path, options = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fetch(base + path, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    } catch (error) {
      if (attempt === 2)
        throw new Error(
          `${options.method || "GET"} ${path}: ${error.cause?.code || error.message}`,
          { cause: error },
        );
      console.warn(
        `Retrying ${options.method || "GET"} ${path} after a connection failure`,
      );
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
}
const response = await get("/openapi.json");
require(response.ok, `OpenAPI HTTP ${response.status}`);
const spec = await response.json();
report.contractVersion = spec.info.version;
const resolve = (schema) =>
  schema?.$ref
    ? resolve(spec.components.schemas[schema.$ref.split("/").at(-1)])
    : schema;
const schemaAt = (operation) =>
  resolve(operation?.content?.["application/json"]?.schema);
const operations = [
  ["get", "/permissions/catalog"],
  ["get", "/staff/{userId}/permissions"],
  ["put", "/staff/{userId}/permissions"],
  ["get", "/bookings/form-options"],
  ["get", "/bookings"],
  ["post", "/bookings"],
  ["get", "/bookings/{bookingId}"],
  ["get", "/calendar"],
  ["get", "/rentals"],
  ["get", "/vehicles"],
  ["post", "/vehicles"],
  ["get", "/infrastructure/assets"],
  ["post", "/infrastructure/assets"],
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
const session = resolve(spec.components.schemas.Session);
require(resolve(session.properties.features)?.properties?.employeeAccessV2
  ?.type === "boolean", "Missing employeeAccessV2 session flag");
const definition = resolve(spec.components.schemas.PermissionDefinition);
require(["manager", "permanent_worker", "temporary_worker"].every((value) =>
  definition.properties.grantableTo?.items?.enum?.includes(value),
), "Incompatible grantableTo recipients");
const variants = (schema) => [
  ...(schema?.enum || []),
  ...(schema?.anyOf || []).flatMap(variants),
  ...(schema?.oneOf || []).flatMap(variants),
];
require(variants(
  resolve(spec.components.schemas.PermissionCatalog).properties.version,
).includes(2), "Catalog version 2 is absent");
const options = resolve(
  schemaAt(spec.paths["/bookings/form-options"].get.responses[200]).properties
    .data,
);
require(["slots", "timeZone"].every((key) =>
  options.required?.includes(key),
), "Incomplete form options");
const slots = resolve(options.properties.slots);
for (const key of ["breakfast", "lunch", "dinner"]) {
  const slot = resolve(slots.properties[key]);
  require(["start", "end"].every(
    (field) => resolve(slot.properties[field])?.type === "string",
  ), `Incompatible ${key} slot`);
}
const save = schemaAt(
  spec.paths["/staff/{userId}/permissions"].put.requestBody,
);
require(["revision", "overrides"].every((key) =>
  save.required?.includes(key),
), "Incompatible access save input");
const document = resolve(
  schemaAt(spec.paths["/staff/{userId}/permissions"].put.responses[200])
    .properties.data,
);
require([
  "userId",
  "revision",
  "baseline",
  "effective",
  "overrides",
  "serverTime",
].every((key) =>
  document.required?.includes(key),
), "Incomplete saved permission document");
report.checks.push({
  check:
    "v2 flag, catalog, grant recipients, options and save document contract",
  passed: true,
});
for (const origin of origins) {
  for (const path of [
    "/permissions/catalog",
    "/staff/__availability_check__/permissions",
    "/bookings/form-options",
    "/bookings",
    "/calendar",
    "/rentals",
    "/vehicles",
    "/infrastructure/assets",
  ]) {
    const result = await get(path, { headers: { Origin: origin } });
    require(result.status ===
      401, `${path}: expected signed-out 401, got ${result.status}`);
    const body = await result.json();
    require(typeof body.error?.code === "string" &&
      typeof body.error?.requestId ===
        "string", `Missing error code/requestId for ${path}`);
    require(result.headers.get("access-control-allow-origin") === origin &&
      result.headers.get("access-control-allow-credentials") ===
        "true", `Credentialed GET CORS failed for ${origin} ${path}`);
    report.checks.push({
      check: "signed-out GET and credentialed CORS",
      path,
      origin,
      status: result.status,
      passed: true,
    });
  }
  for (const [method, path] of [
    ["PUT", "/staff/__availability_check__/permissions"],
    ["POST", "/bookings"],
    ["POST", "/vehicles"],
    ["POST", "/infrastructure/assets"],
  ]) {
    const result = await get(path, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": method,
        "Access-Control-Request-Headers": "content-type,idempotency-key",
      },
    });
    const allowedMethods =
      result.headers.get("access-control-allow-methods")?.split(/\s*,\s*/) ||
      [];
    const allowedHeaders =
      result.headers
        .get("access-control-allow-headers")
        ?.toLowerCase()
        .split(/\s*,\s*/) || [];
    require(result.ok &&
      result.headers.get("access-control-allow-origin") === origin &&
      result.headers.get("access-control-allow-credentials") === "true" &&
      allowedMethods.includes(method) &&
      ["content-type", "idempotency-key"].every((key) =>
        allowedHeaders.includes(key),
      ), `Preflight failed for ${origin} ${method} ${path}`);
    report.checks.push({
      check: "write preflight (OPTIONS only)",
      method,
      path,
      origin,
      status: result.status,
      passed: true,
    });
  }
}
if (process.argv[2])
  await writeFile(process.argv[2], JSON.stringify(report, null, 2) + "\n");
console.log(
  `PASS ${report.checks.length} employee-access API contract/auth/CORS checks. No login or operational writes. Runtime grants and backend record scopes need an authenticated manual check.`,
);
