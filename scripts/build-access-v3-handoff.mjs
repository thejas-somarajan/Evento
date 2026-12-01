import { writeFile, readFile } from "node:fs/promises";
import {
  permissionRegistryV3,
  baselinePermission,
} from "../src/lib/permissions.ts";
const save = (name, data) =>
  writeFile(
    new URL(`../Docs/${name}`, import.meta.url),
    JSON.stringify(data, null, 2) + "\n",
  );
await save("permission-catalog-v3.json", {
  data: { version: 3, permissions: permissionRegistryV3 },
});
await save(
  "permission-baselines-v3.json",
  Object.fromEntries(
    [
      ["owner", "owner", null],
      ["manager", "manager", null],
      ["permanent_worker", "worker", "permanent"],
      ["temporary_worker", "worker", "temporary"],
    ].map(([key, role, workerType]) => [
      key,
      Object.fromEntries(
        permissionRegistryV3.map((p) => [
          p.key,
          baselinePermission(
            { role, workerType, employeeAccessV3: true },
            p.key,
          ),
        ]),
      ),
    ]),
  ),
);
// Proposed complete OpenAPI document: never overwrite the published API snapshot.
const spec = JSON.parse(
  await readFile(new URL("../Docs/openapi-v1.2.json", import.meta.url), "utf8"),
);
spec.info.version = "1.3-proposed";
spec.info.description =
  "PROPOSAL ONLY: permanent-worker operational defaults and owner-only company finances. See employee-access-v3.md for enforcement and migration requirements.";
spec.components.schemas.SessionFeatures.properties.employeeAccessV3 = {
  type: "boolean",
  description:
    "Catalog v3, permanent-worker defaults, owner-only company finances and scoped payment approvals are fully enforced. Advertise employeeAccessV2 and salaryAdvancesV1 independently as applicable.",
};
spec.components.schemas.PermissionCatalog.properties.version.enum = [1, 2, 3];
spec.components.schemas.MyPayroll.properties.payments = {
  type: "array",
  description:
    "Required for v3 personal salary history; only this employee and selected payroll month. Never include another employee's ledger.",
  items: {
    type: "object",
    properties: {
      id: { type: "string" },
      entryDate: { type: "string", format: "date" },
      category: { type: "string", enum: ["salary", "staff_advance"] },
      amountPaise: { type: "integer" },
      paymentMethod: { type: "string", enum: ["cash", "bank_transfer"] },
      reference: { type: "string" },
    },
    required: ["id", "entryDate", "category", "amountPaise"],
  },
};
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    if (
      !operation ||
      typeof operation !== "object" ||
      !["get", "post", "put", "patch", "delete"].includes(method)
    )
      continue;
    if (
      /^\/(accounts|payroll|reports)/.test(path) ||
      /\/accounts$|\/damage-payments$/.test(path) ||
      path === "/temp-expenses/summary"
    )
      operation["x-access-v3"] = "owner-only";
    else if (/^\/salary-advances/.test(path))
      operation["x-access-v3"] =
        "owner or effective salary_advances.manage; request records only, no payroll balances";
    else if (/^\/ledger/.test(path))
      operation["x-access-v3"] =
        "owner: full ledger; non-owner: own permitted expenses only; reject forged income/payroll writes and cross-user reads";
    else if (
      /^\/(bookings|calendar|rentals|staff|stock|vehicles|infrastructure|alerts|dashboard)/.test(
        path,
      )
    )
      operation["x-access-v3"] =
        "operational permission and record scope; redact unauthorized financial fields and salary-balance alerts";
  }
}
await save("openapi-employee-access-v3.proposed.json", spec);
