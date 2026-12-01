import type { Schema } from "./api/types";

type Audience = "office" | "staff" | "permanent";
const define = <K extends string>(
  key: K,
  label: string,
  group: string,
  audience: Audience,
  dependencies: string[] = [],
  officeOnly = false,
) => ({ key, label, group, audience, dependencies, officeOnly });
/** Keys are part of access-control contract v1. Endpoint mapping lives below. */
export const permissionRegistry = [
  define("stock.view", "View stock catalog", "Stock", "office"),
  define("stock.create", "Add stock items and photos", "Stock", "office", [
    "stock.view",
  ]),
  define("stock.edit", "Edit and retire stock items", "Stock", "office", [
    "stock.view",
  ]),
  define("stock.photos", "Replace existing stock photos", "Stock", "office", [
    "stock.view",
  ]),
  define("stock.adjust", "Adjust quantities and repairs", "Stock", "office", [
    "stock.view",
  ]),
  define(
    "bookings.view",
    "View bookings and rentals",
    "Bookings and Rentals",
    "staff",
  ),
  define(
    "bookings.create",
    "Create bookings",
    "Bookings and Rentals",
    "office",
    ["bookings.view"],
    true,
  ),
  define(
    "bookings.edit",
    "Edit booking details",
    "Bookings and Rentals",
    "office",
    ["bookings.view"],
  ),
  define(
    "bookings.status",
    "Confirm and cancel bookings",
    "Bookings and Rentals",
    "office",
    ["bookings.view"],
  ),
  define(
    "bookings.items",
    "View assigned booking stock",
    "Bookings and Rentals",
    "staff",
    ["bookings.view"],
  ),
  define(
    "bookings.allocate",
    "Allocate stock",
    "Bookings and Rentals",
    "office",
    ["bookings.items", "stock.view"],
  ),
  define(
    "bookings.dispatch",
    "Dispatch stock",
    "Bookings and Rentals",
    "office",
    ["bookings.items"],
  ),
  define(
    "bookings.return",
    "Submit returns and damage evidence",
    "Bookings and Rentals",
    "office",
    ["bookings.items"],
  ),
  define(
    "galleries.view",
    "View event photos and galleries",
    "Galleries",
    "office",
    ["bookings.view"],
  ),
  define("galleries.upload", "Upload gallery photos", "Galleries", "office", [
    "galleries.view",
  ]),
  define("galleries.work", "Upload work photos", "Galleries", "office", [
    "galleries.view",
  ]),
  define(
    "galleries.publish",
    "Select, publish and revoke galleries",
    "Galleries",
    "office",
    ["galleries.view"],
  ),
  define("tasks.view", "View tasks", "Tasks", "staff", ["bookings.view"]),
  define("tasks.manage", "Assign, edit and reopen tasks", "Tasks", "office", [
    "tasks.view",
  ]),
  define("tasks.complete", "Complete own tasks", "Tasks", "staff", [
    "tasks.view",
  ]),
  define("attendance.view", "View attendance", "Attendance and Leave", "staff"),
  define(
    "attendance.clock",
    "Check in and out",
    "Attendance and Leave",
    "staff",
    ["attendance.view"],
  ),
  define(
    "attendance.edit",
    "Correct attendance",
    "Attendance and Leave",
    "office",
    ["attendance.view"],
    true,
  ),
  define(
    "leave.view",
    "View leave requests",
    "Attendance and Leave",
    "permanent",
  ),
  define(
    "leave.request",
    "Request leave",
    "Attendance and Leave",
    "permanent",
    ["leave.view"],
  ),
  define(
    "leave.decide",
    "Approve and reject leave",
    "Attendance and Leave",
    "office",
    ["leave.view"],
    true,
  ),
  define(
    "finance.view",
    "View permitted accounts and expenses",
    "Cash and Expenses",
    "permanent",
  ),
  define(
    "finance.create",
    "Record income and expenses",
    "Cash and Expenses",
    "permanent",
    ["finance.view"],
  ),
  define(
    "finance.edit",
    "Edit and delete eligible own entries",
    "Cash and Expenses",
    "permanent",
    ["finance.view"],
  ),
  define(
    "finance.payroll",
    "View and pay eligible worker payroll",
    "Cash and Expenses",
    "office",
    ["finance.view"],
    true,
  ),
  define("cash.view", "View event cash", "Cash and Expenses", "permanent"),
  define(
    "cash.request",
    "Request event cash",
    "Cash and Expenses",
    "permanent",
    ["cash.view"],
  ),
  define(
    "cash.issue",
    "Issue, pay and reject event cash",
    "Cash and Expenses",
    "office",
    ["cash.view"],
    true,
  ),
  define(
    "cash.settle",
    "Submit cash settlements",
    "Cash and Expenses",
    "permanent",
    ["cash.view"],
  ),
  define(
    "cash.approve",
    "Approve and reopen settlements",
    "Cash and Expenses",
    "office",
    ["cash.view"],
    true,
  ),
  define(
    "staff.view",
    "View staff directory",
    "Staff Operations",
    "office",
    [],
    true,
  ),
  define(
    "staff.status",
    "Approve and activate staff",
    "Staff Operations",
    "office",
    ["staff.view"],
    true,
  ),
  define(
    "staff.assign",
    "Manage event staff assignments",
    "Staff Operations",
    "office",
    ["bookings.view", "staff.view"],
    true,
  ),
  define(
    "vehicles.view",
    "View eligible vehicles",
    "Vehicles and Assets",
    "permanent",
  ),
  define(
    "vehicles.manage",
    "Add, edit and retire vehicles",
    "Vehicles and Assets",
    "office",
    ["vehicles.view"],
  ),
  define("assets.view", "View company assets", "Vehicles and Assets", "office"),
  define(
    "assets.manage",
    "Add, edit and retire assets",
    "Vehicles and Assets",
    "office",
    ["assets.view"],
  ),
] as const;
export type PermissionKey =
  | (typeof permissionRegistry)[number]["key"]
  | "bookings.company.view"
  | "salary_advances.manage";
export type GrantAudience = "manager" | "permanent_worker" | "temporary_worker";
export type PermissionDefinition = {
  key: string;
  label: string;
  group: string;
  audience: Audience;
  dependencies: readonly string[];
  officeOnly: boolean;
  grantableTo?: readonly GrantAudience[];
};
export const permissionRegistryV2: readonly PermissionDefinition[] = [
  ...permissionRegistry.map((p): PermissionDefinition => ({
    ...p,
    dependencies:
      p.key === "bookings.create" ? ["bookings.company.view"] : p.dependencies,
    grantableTo: [
      ...(p.key === "leave.request" ? [] : ["manager" as const]),
      "permanent_worker",
      ...(!p.officeOnly && !/^(finance|cash|leave)\./.test(p.key)
        ? ["temporary_worker" as const]
        : []),
    ],
  })),
  {
    key: "bookings.company.view",
    label: "View all company bookings and rentals",
    group: "Bookings and Rentals",
    audience: "office",
    dependencies: ["bookings.view"],
    officeOnly: false,
    grantableTo: ["manager", "permanent_worker"],
  },
];
export const permanentOperations = new Set([
  "bookings.view",
  "bookings.company.view",
  "bookings.create",
  "bookings.edit",
  "bookings.status",
  "bookings.items",
  "bookings.allocate",
  "bookings.dispatch",
  "bookings.return",
  "stock.view",
  "staff.view",
  "staff.assign",
  "tasks.view",
  "tasks.manage",
  "tasks.complete",
  "galleries.view",
  "galleries.upload",
  "galleries.work",
]);
export const permissionRegistryV3: readonly PermissionDefinition[] = [
  ...permissionRegistryV2.map((p) => ({
    ...p,
    audience:
      permanentOperations.has(p.key) && p.audience === "office"
        ? ("permanent" as const)
        : p.audience,
    ...(p.key === "finance.payroll" ? { grantableTo: [] } : {}),
    ...(["cash.issue", "cash.approve"].includes(p.key)
      ? { grantableTo: ["manager" as const] }
      : {}),
    ...(p.key === "finance.view" ? { label: "View own expense records" } : {}),
    ...(p.key === "finance.create" ? { label: "Submit expenses" } : {}),
  })),
  {
    key: "salary_advances.manage",
    label: "Approve and pay salary advances",
    group: "Cash and Expenses",
    audience: "office",
    officeOnly: true,
    dependencies: [],
    grantableTo: ["manager"],
  },
];
export const permissionsFor = (
  version: boolean | number = false,
): readonly PermissionDefinition[] =>
  version === 3
    ? permissionRegistryV3
    : version === true || version === 2
      ? permissionRegistryV2
      : permissionRegistry;
export const supportsWorkerPolicy = (user?: { employeeAccessV3?: boolean }) =>
  user?.employeeAccessV3 === true;
export const permissionVersion = (user?: PermissionEmployee): 1 | 2 | 3 =>
  supportsWorkerPolicy(user) ? 3 : supportsDelegation(user) ? 2 : 1;
export const registryFor = (user?: PermissionEmployee) =>
  permissionsFor(permissionVersion(user));
export const companyFinance = (user?: AccessUser) =>
  !!user &&
  user.status === "active" &&
  !user.mustChangePassword &&
  (user.role === "owner" ||
    (!supportsWorkerPolicy(user) && canOperate(user, "finance.view")));
export const advancePermission = (user?: AccessUser) =>
  supportsWorkerPolicy(user) ? "salary_advances.manage" : "finance.payroll";
export const canReviewPayments = (user?: AccessUser) =>
  !!user &&
  (user.role === "owner" || user.role === "manager") &&
  (canOperate(user, advancePermission(user)) ||
    canOperate(user, "cash.issue") ||
    canOperate(user, "cash.approve"));
export type PermissionEmployee = Pick<AccessUser, "role" | "workerType"> & {
  employeeAccessV2?: boolean;
  employeeAccessV3?: boolean;
};
export const supportsDelegation = (user?: {
  employeeAccessV2?: boolean;
  employeeAccessV3?: boolean;
}) => user?.employeeAccessV2 === true || supportsWorkerPolicy(user);
/** Office destinations require an explicit effective grant for delegated workers. */
export const canOperate = (user: AccessUser | undefined, key: string) =>
  !!user &&
  (user.role !== "worker" ||
    (supportsAccess(user) && supportsDelegation(user))) &&
  can(user, key, user.role !== "worker");
export const companyBookings = (user?: AccessUser) =>
  !!user &&
  (user.role !== "worker" ||
    (supportsAccess(user) &&
      supportsDelegation(user) &&
      can(user, "bookings.company.view")));

export type PermissionMap = Record<string, boolean>;
export type PermissionOverride = {
  key: string;
  mode: "on" | "off";
  startsAt: string | null;
  endsAt: string | null;
};
export type AccessControl = {
  version: 1;
  enforced: true;
  revision: string;
  serverTime: string;
  nextChangeAt: string | null;
  effective: PermissionMap;
};
export type AccessUser = Schema<"SessionUser"> & {
  accessControl?: AccessControl;
  employeeAccessV2?: boolean;
  employeeAccessV3?: boolean;
  invoicingV1?: boolean;
};
export type PermissionDocument = {
  userId: string;
  revision: string;
  baseline: PermissionMap;
  effective: PermissionMap;
  overrides: PermissionOverride[];
  serverTime: string;
};
export type PermissionCatalog = {
  version: 1 | 2 | 3;
  permissions: PermissionDefinition[];
};
let serverOffset = 0;
let activeUser: AccessUser | undefined;
export const currentAccessUser = () => activeUser;
export function setAccessUser(user: AccessUser | undefined) {
  activeUser = user;
  serverOffset = user?.accessControl
    ? Date.parse(user.accessControl.serverTime) - Date.now()
    : 0;
}
export const accessNow = () => Date.now() + serverOffset;
export function supportsAccess(user?: AccessUser) {
  return (
    user?.accessControl?.version === 1 && user.accessControl.enforced === true
  );
}
export function baselinePermission(user: PermissionEmployee, key: string) {
  if (user.role === "owner") return true;
  if (supportsWorkerPolicy(user)) {
    if (!eligible(user, key)) return false;
    if (
      user.role === "worker" &&
      user.workerType === "permanent" &&
      permanentOperations.has(key)
    )
      return true;
  }
  const p = registryFor(user).find((p) => p.key === key);
  return (
    !!p &&
    (p.audience === "staff" ||
      user.role === "manager" ||
      (p.audience === "permanent" && user.workerType === "permanent"))
  );
}
export function eligible(user: PermissionEmployee, key: string) {
  const p = registryFor(user).find((p) => p.key === key);
  if (!p || user.role === "owner") return false;
  if (supportsDelegation(user)) {
    const target =
      user.role === "manager"
        ? "manager"
        : user.workerType === "permanent"
          ? "permanent_worker"
          : "temporary_worker";
    return p.grantableTo?.includes(target) === true;
  }
  if (p.officeOnly && user.role !== "manager") return false;
  if (key === "leave.request")
    return user.role === "worker" && user.workerType === "permanent";
  if (
    (key.startsWith("finance.") ||
      key.startsWith("cash.") ||
      key.startsWith("leave.")) &&
    user.workerType === "temporary"
  )
    return false;
  return true;
}
export function can(
  user: AccessUser | undefined,
  key: string,
  legacy?: boolean,
  now = accessNow(),
  seen = new Set<string>(),
): boolean {
  if (!user || user.status !== "active" || user.mustChangePassword)
    return false;
  if (user.role === "owner") return true;
  if (supportsWorkerPolicy(user) && !supportsAccess(user)) return false;
  if (!supportsAccess(user)) return legacy ?? baselinePermission(user, key);
  if (supportsWorkerPolicy(user) && key === "finance.payroll") return false;
  const access = user.accessControl!;
  if (
    !Number.isFinite(Date.parse(access.serverTime)) ||
    (access.nextChangeAt !== null &&
      (!Number.isFinite(Date.parse(access.nextChangeAt)) ||
        now >= Date.parse(access.nextChangeAt)))
  )
    return false;
  if (seen.has(key) || access.effective[key] !== true || !eligible(user, key))
    return false;
  seen.add(key);
  return (
    registryFor(user).find((p) => p.key === key)?.dependencies || []
  ).every((dep) => can(user, dep, false, now, new Set(seen)));
}
export function overrideStatus(
  override: PermissionOverride | undefined,
  baseline: boolean,
  now: number,
): "On" | "Off" | "Scheduled" | "Expired" {
  if (!override) return baseline ? "On" : "Off";
  if (override.mode === "off") return "Off";
  if (override.endsAt && now >= Date.parse(override.endsAt)) return "Expired";
  if (override.startsAt && now < Date.parse(override.startsAt))
    return "Scheduled";
  return "On";
}
export function validateOverrides(
  overrides: PermissionOverride[],
  baseline: PermissionMap,
  user: PermissionEmployee,
): string[] {
  const errors: string[] = [];
  const keys = new Set<string>();
  const byKey = new Map(overrides.map((o) => [o.key, o]));
  const registry = registryFor(user);
  for (const o of overrides) {
    const p = registry.find((p) => p.key === o.key);
    if (!p || keys.has(o.key) || !eligible(user, o.key)) {
      errors.push(`Invalid or ineligible permission: ${o.key}.`);
      continue;
    }
    keys.add(o.key);
    if (o.mode === "off") {
      if (o.startsAt !== null || o.endsAt !== null)
        errors.push(`${p.label}: off permissions cannot have dates.`);
      continue;
    }
    if (
      o.mode !== "on" ||
      (o.startsAt !== null && !Number.isFinite(Date.parse(o.startsAt))) ||
      (o.endsAt !== null && !Number.isFinite(Date.parse(o.endsAt))) ||
      (o.startsAt &&
        o.endsAt &&
        Date.parse(o.endsAt) <= Date.parse(o.startsAt)) ||
      (o.startsAt && !o.endsAt)
    ) {
      errors.push(`${p.label}: choose a valid start and end time.`);
      continue;
    }
    for (const dep of p.dependencies) {
      const d = byKey.get(dep);
      // Explicitly disabling a prerequisite blocks existing action grants without deleting them.
      if (d?.mode === "off") continue;
      const available = d ? d.mode === "on" : baseline[dep] === true;
      const start = o.startsAt ? Date.parse(o.startsAt) : -Infinity;
      const end = o.endsAt ? Date.parse(o.endsAt) : Infinity;
      if (
        !available ||
        (d?.startsAt && Date.parse(d.startsAt) > start) ||
        (d?.endsAt && Date.parse(d.endsAt) < end)
      )
        errors.push(
          `${p.label}: enable ${registry.find((p) => p.key === dep)?.label || dep} for the entire access window.`,
        );
    }
  }
  return errors;
}
/** One mapping for queries, forms, transport checks, and the backend handoff. null = owner-only. */
export function requestPermission(
  method: string,
  path: string,
  body?: unknown,
  version: 1 | 2 | 3 = 1,
): string | null | undefined {
  const pathname = /^https?:\/\//.test(path)
    ? new URL(path).pathname
    : path.split("?")[0];
  const url = pathname.replace(/^\/api\/v1/, "");
  const read = method === "GET";
  if (version === 3) {
    if (
      /^\/(accounts|payroll|reports)(?:\/|$)/.test(url) ||
      /\/accounts$|\/damage-payments$/.test(url) ||
      url === "/temp-expenses/summary"
    )
      return null;
    if (/^\/salary-advances(?:\/|$)/.test(url)) return "salary_advances.manage";
  }
  if (url.startsWith("/auth/") || url.startsWith("/public/")) return undefined;
  if (
    url === "/permissions/catalog" ||
    /\/staff\/[^/]+\/(permissions|password\/reset|salary)$/.test(url) ||
    url === "/settings" ||
    url.startsWith("/reports/") ||
    (url.startsWith("/assignment-roles") && !read) ||
    (url === "/staff" && !read) ||
    /\/ledger\/entries\/[^/]+\/void$/.test(url) ||
    (/^\/bookings\/[^/]+$/.test(url) && method === "DELETE")
  )
    return null;
  if (url === "/uploads") {
    const b = body as
      | { purpose?: string; stockItemId?: string; tempExpenseId?: string }
      | undefined;
    return b?.purpose === "stock"
      ? b.stockItemId
        ? "stock.photos"
        : "stock.create"
      : b?.purpose === "gallery"
        ? "galleries.upload"
        : b?.purpose === "work"
          ? "galleries.work"
          : b?.purpose === "damage"
            ? "bookings.return"
            : b?.purpose === "bill"
              ? b.tempExpenseId
                ? "cash.settle"
                : "finance.create"
              : undefined;
  }
  if (url.startsWith("/stock/"))
    return read
      ? "stock.view"
      : /\/photos$/.test(url)
        ? "stock.photos"
        : /\/(movements|units|actions)(\/|$)/.test(url)
          ? "stock.adjust"
          : url === "/stock/items"
            ? "stock.create"
            : "stock.edit";
  if (url === "/me/assignments") return "bookings.view";
  if (url === "/calendar" || url === "/rentals") return "bookings.view";
  if (url === "/staff") return "staff.view";
  if (/^\/staff\/[^/]+\/status$/.test(url)) return "staff.status";
  if (url.startsWith("/infrastructure/assets"))
    return read ? "assets.view" : "assets.manage";
  if (url.startsWith("/vehicles"))
    return read ? "vehicles.view" : "vehicles.manage";
  if (url.startsWith("/payroll") || url.startsWith("/salary-advances"))
    return "finance.payroll";
  if (url.startsWith("/accounts") || url.startsWith("/ledger")) {
    const b = body as { category?: string } | undefined;
    return read
      ? "finance.view"
      : b?.category &&
          ["salary", "temp_wage", "staff_advance"].includes(b.category)
        ? "finance.payroll"
        : method === "PATCH" || method === "DELETE"
          ? "finance.edit"
          : "finance.create";
  }
  if (url.startsWith("/temp-expenses"))
    return read
      ? "cash.view"
      : url.endsWith("/requests")
        ? "cash.request"
        : /\/settlement\/(approval|reopen)$/.test(url)
          ? "cash.approve"
          : url.endsWith("/settlement")
            ? "cash.settle"
            : "cash.issue";
  if (url.startsWith("/attendance"))
    return read
      ? "attendance.view"
      : method === "PATCH"
        ? "attendance.edit"
        : "attendance.clock";
  if (url.startsWith("/leave-requests"))
    return read
      ? "leave.view"
      : url.endsWith("/decision")
        ? "leave.decide"
        : "leave.request";
  if (url === "/galleries") return "galleries.view";
  if (url.startsWith("/bookings")) {
    if (/\/tasks(\/|$)/.test(url))
      return read
        ? "tasks.view"
        : url.endsWith("/completion")
          ? (body as { completed?: boolean } | undefined)?.completed === false
            ? "tasks.manage"
            : "tasks.complete"
          : "tasks.manage";
    if (/\/staff\//.test(url)) return read ? "staff.view" : "staff.assign";
    if (/\/return-checklist$/.test(url))
      return read ? "bookings.items" : "bookings.return";
    if (/\/gallery(\/|$)/.test(url))
      return read ? "galleries.view" : "galleries.publish";
    if (/\/photos(\/|$)/.test(url))
      return read
        ? "galleries.view"
        : (body as { kind?: string } | undefined)?.kind === "work"
          ? "galleries.work"
          : "galleries.upload";
    if (/\/accounts$|\/damage-payments$/.test(url))
      return read ? "finance.view" : "finance.create";
    if (/\/items(\/|$)/.test(url))
      return read
        ? "bookings.items"
        : url.endsWith("/dispatch")
          ? "bookings.dispatch"
          : "bookings.allocate";
    return read
      ? "bookings.view"
      : /\/(confirm|cancel)$/.test(url)
        ? "bookings.status"
        : url === "/bookings"
          ? "bookings.create"
          : "bookings.edit";
  }
  return undefined;
}
export function canRequest(
  user: AccessUser | undefined,
  method: string,
  path: string,
  body?: unknown,
) {
  const url = (
    /^https?:\/\//.test(path) ? new URL(path).pathname : path.split("?")[0]
  ).replace(/^\/api\/v1/, "");
  // Client invoices are a role-bound exception, never delegated company finance access.
  if (/^\/pricing\/stock-items\/[^/]+$/.test(url))
    return (
      canMaintainStockPrices(user) && (method === "GET" || method === "PATCH")
    );
  if (/^\/(pricing|invoices)(?:\/|$)/.test(url)) {
    if (!canInvoice(user)) return false;
    if (url.startsWith("/pricing/"))
      return (
        user?.role === "owner" ||
        (method === "GET" && !url.startsWith("/pricing/billing-profile"))
      );
    return true;
  }
  if (
    method !== "GET" &&
    /^\/stock\/items(?:\/[^/]+)?$/.test(url) &&
    body &&
    typeof body === "object" &&
    "unitPricePaise" in body &&
    !canMaintainStockPrices(user)
  )
    return false;
  // Own salary is a permanent-worker benefit, independent of office finance access.
  if (url === "/me/payroll" || /^\/me\/salary-advances(?:\/|$)/.test(url))
    return (
      !!user &&
      user.role === "worker" &&
      user.workerType === "permanent" &&
      user.status === "active" &&
      !user.mustChangePassword
    );
  if (supportsWorkerPolicy(user) && user?.role !== "owner") {
    if (
      /^\/(accounts|payroll|reports)(?:\/|$)/.test(url) ||
      /\/accounts$|\/damage-payments$/.test(url) ||
      url === "/temp-expenses/summary"
    )
      return false;
    if (/^\/salary-advances(?:\/|$)/.test(url))
      return can(user, "salary_advances.manage");
    if (url.startsWith("/ledger")) {
      const query = new URL(path, "https://local.invalid").searchParams;
      if (
        method === "GET" &&
        (["createdBy", "userId", "staffUserId"].some(
          (key) => query.has(key) && query.get(key) !== user?.id,
        ) ||
          (query.has("type") && query.get("type") !== "expense") ||
          (query.has("category") &&
            !["petrol", "event_expense", "other"].includes(
              query.get("category")!,
            )))
      )
        return false;
      const b = body as
        | {
            type?: string;
            category?: string;
            staffUserId?: string;
            userId?: string;
            createdBy?: string;
          }
        | undefined;
      if (
        method !== "GET" &&
        ((method === "POST" &&
          url === "/ledger/entries" &&
          b?.type !== "expense") ||
          (b?.type && b.type !== "expense") ||
          b?.staffUserId ||
          b?.userId ||
          b?.createdBy ||
          (b?.category &&
            !["petrol", "event_expense", "other"].includes(b.category)))
      )
        return false;
    }
  }
  if (!supportsAccess(user))
    return (
      !supportsWorkerPolicy(user) ||
      url.startsWith("/auth/") ||
      url.startsWith("/public/")
    );
  if (url === "/bookings/form-options")
    return (
      supportsDelegation(user) &&
      (can(user, "bookings.create") || can(user, "bookings.edit"))
    );
  const key = requestPermission(method, path, body, permissionVersion(user));
  return (
    key === undefined ||
    (key === null
      ? user?.role === "owner" &&
        user.status === "active" &&
        !user.mustChangePassword
      : can(user, key))
  );
}
export const canActiveRequest = (
  method: string,
  path: string,
  body?: unknown,
) => canRequest(activeUser, method, path, body);
export function canInvoice(user: AccessUser | undefined) {
  return (
    !!user &&
    user.invoicingV1 === true &&
    user.status === "active" &&
    !user.mustChangePassword &&
    (user.role === "owner" || user.role === "manager")
  );
}
/** Stock client rates are operational data; this does not grant invoice or catalog access. */
export function canMaintainStockPrices(user: AccessUser | undefined) {
  return (
    !!user &&
    user.invoicingV1 === true &&
    user.status === "active" &&
    !user.mustChangePassword &&
    (user.role === "owner" ||
      user.role === "manager" ||
      (user.role === "worker" && user.workerType === "permanent"))
  );
}
export function routeAllowed(user: AccessUser, path: string) {
  path = path.split("?")[0];
  if (supportsWorkerPolicy(user)) {
    if (/^\/accounts(?:\/|$)/.test(path)) return user.role === "owner";
    if (path === "/approvals") return canReviewPayments(user);
  }
  if (!supportsAccess(user)) return true;
  if (/^\/(reports|settings)(\/|$)/.test(path)) return user.role === "owner";
  if (/^\/(me|today|schedule|dashboard|more)$/.test(path)) return true;
  if (path === "/infrastructure")
    return can(user, "vehicles.view") || can(user, "assets.view");
  if (path === "/attendance")
    return can(user, "attendance.view") || can(user, "leave.view");
  if (path === "/expenses")
    return can(user, "finance.view") || can(user, "cash.view");
  if (path === "/bookings/new") return can(user, "bookings.create");
  if (path === "/stock/new") return can(user, "stock.create");
  if (/^\/galleries\//.test(path)) return can(user, "galleries.view");
  const mapped = path
    .replace(/^\/assignment\//, "/bookings/")
    .replace(/^\/stock(\/|$)/, "/stock/items$1");
  return canRequest(user, "GET", mapped);
}
