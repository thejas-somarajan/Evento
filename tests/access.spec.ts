import { test, expect, type Page } from "@playwright/test";
import {
  permissionRegistry,
  type AccessControl,
  type PermissionDocument,
} from "../src/lib/permissions";
import type { Schema } from "../src/lib/api/types";

const API = "https://evento-backend-stage.evento-backend.workers.dev/api/v1";
const owner: Schema<"SessionUser"> = {
  id: "owner",
  name: "Owner",
  phone: "+919000000001",
  role: "owner",
  workerType: null,
  status: "active",
  mustChangePassword: false,
};
const employee: Schema<"Staff"> = {
  id: "employee",
  name: "Anil",
  phone: "+919000000002",
  role: "worker",
  workerType: "temporary",
  status: "active",
  createdAt: "2026-11-20T00:00:00Z",
};
const stockItem = {
  id: "chair",
  name: "Chairs",
  category: "Furniture",
  unit: "pcs",
  isSerialised: false,
  active: true,
  totalStock: 10,
  inRepair: 0,
  lowStockThreshold: 0,
  photos: [],
  createdAt: "2026-11-20T00:00:00Z",
};
const assignedJob = (
  id: string,
  type: "event" | "rental",
  status: "confirmed" | "completed" = "confirmed",
): Schema<"WorkerAssignmentView"> => ({
  booking: {
    id,
    type,
    status,
    slot: "lunch",
    title: id,
    startAt: "2026-11-25T06:00:00Z",
    endAt: "2026-11-25T12:00:00Z",
    venueName: "Assigned venue",
    venueAddress: "Assigned address",
    mapUrl: "",
  },
  assignmentRoleName: "Team member",
  isLead: false,
  taskProgress: { completedCount: 0, totalCount: 0 },
  capabilities: {
    canEdit: false,
    canAllocate: false,
    canViewStock: false,
    canDispatch: false,
    canSubmitReturn: false,
    canUploadGallery: false,
    canManageGallery: false,
    canViewMyTasks: true,
    canViewTeamTasks: false,
    canManageTasks: false,
    canCompleteOwnTasks: true,
    canRequestTempExpense: false,
  },
});
const permissions = (
  effective: Record<string, boolean>,
  nextChangeAt: string | null = null,
): AccessControl => ({
  version: 1,
  enforced: true,
  revision: "1",
  effective,
  serverTime: new Date().toISOString(),
  nextChangeAt,
});

async function mockAccess(
  page: Page,
  options: {
    user?: Schema<"SessionUser">;
    access?: AccessControl;
    saveError?: number;
    catalogUnavailable?: boolean;
    expireOnRefresh?: boolean;
    denyStockRead?: boolean;
    assignmentPages?: Schema<"WorkerAssignmentView">[][];
    serverTime?: string;
  } = {},
) {
  const state = {
    document: {
      userId: employee.id,
      revision: "1",
      baseline: Object.fromEntries(
        permissionRegistry.map((p) => [p.key, false]),
      ),
      effective: {},
      overrides: [],
      serverTime: options.serverTime || new Date().toISOString(),
    } as PermissionDocument,
    saves: [] as unknown[],
    paths: [] as string[],
    sessionReads: 0,
    stockCreates: [] as Record<string, unknown>[],
    assignmentReads: [] as URLSearchParams[],
  };
  await page.route(API + "/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const method = req.method();
    const headers = {
      "access-control-allow-origin": new URL(page.url()).origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "Content-Type, Idempotency-Key",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    state.paths.push(`${method} ${path}`);
    const body = req.headers()["content-type"]?.includes("application/json")
      ? req.postDataJSON()
      : undefined;
    let data: unknown = [];
    let status = 200;
    let paginated = false;
    let nextCursor: string | null = null;
    if (path === "/auth/session") {
      state.sessionReads++;
      const access = options.access
        ? {
            ...options.access,
            serverTime: options.serverTime || new Date().toISOString(),
            ...(options.expireOnRefresh && state.sessionReads > 1
              ? { revision: "2", effective: {}, nextChangeAt: null }
              : {}),
          }
        : undefined;
      data = {
        user: options.user || owner,
        expiresAt: "2030-01-01T00:00:00Z",
        ...(access ? { accessControl: access } : {}),
      };
    } else if (path === "/staff") {
      data =
        new URL(req.url()).searchParams.get("status") === "pending"
          ? []
          : [employee];
      paginated = true;
    } else if (path === "/permissions/catalog") {
      data = { version: 1, permissions: permissionRegistry };
      status = options.catalogUnavailable ? 404 : 200;
    } else if (path === `/staff/${employee.id}/permissions`) {
      if (method === "PUT") {
        state.saves.push(body);
        status = options.saveError || 200;
        if (status === 200)
          state.document = { ...state.document, ...body, revision: "2" };
      }
      data = state.document;
    } else if (path === "/stock/items" && method === "POST") {
      state.stockCreates.push(body);
      data = { ...stockItem, ...body };
      status = 201;
    } else if (path === "/stock/items") {
      data = [stockItem];
      paginated = true;
    } else if (path === "/stock/availability") {
      data = [{ stockItemId: stockItem.id, availableQty: 10, heldQty: 0 }];
      paginated = true;
    } else if (path === "/stock/items/chair") {
      data = stockItem;
      if (options.denyStockRead) status = 403;
    } else if (path === "/uploads" && method === "POST") {
      data = {
        uploadId: "upload",
        uploadUrl: "/api/v1/uploads/upload/binary",
        method: "PUT",
        headers: {},
        expiresAt: "2030-01-01T00:00:00Z",
      };
      status = 201;
    } else if (path === "/uploads/upload/binary") {
      await route.fulfill({ status: 204, headers });
      return;
    } else if (path === "/uploads/upload/complete") {
      data = { photoId: "photo", purpose: "stock", state: "ready" };
    } else if (path === "/me/today") {
      data = {
        date: "2026-11-24",
        assignments: [],
        checkInChoices: [],
        openAttendance: null,
        canCheckIn: false,
      };
    } else if (path === "/me/assignments") {
      const params = new URL(req.url()).searchParams;
      state.assignmentReads.push(params);
      const index = Number(params.get("cursor") || 0);
      const pages = options.assignmentPages || [[]];
      data = pages[index] || [];
      nextCursor = index + 1 < pages.length ? String(index + 1) : null;
      paginated = true;
    } else if (
      (path === "/calendar" || path === "/rentals") &&
      options.user?.role === "worker"
    ) {
      status = 403;
    } else if (path === "/calendar") {
      data = { bookings: [], approvedLeave: [] };
    } else if (path === "/dashboard") {
      data = {
        bookings: [],
        checkedInCount: 0,
        stockOutUnitCount: 0,
        stockOutLineCount: 0,
        openAlertCount: 0,
      };
    } else {
      data = [];
      paginated = true;
    }
    await route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(
        status >= 400
          ? {
              error: {
                code:
                  status === 409
                    ? "PERMISSION_REVISION_CONFLICT"
                    : status === 403
                      ? "PERMISSION_DENIED"
                      : "UNAVAILABLE",
                message: "Access could not be saved.",
                requestId: "test",
              },
            }
          : { data, ...(paginated ? { nextCursor } : {}) },
      ),
    });
  });
  return state;
}

async function openEditor(page: Page) {
  await page.goto("/staff");
  await page
    .getByRole("button", { name: "Manage access", exact: true })
    .click();
}

test("legacy backend shows unavailable access management without changing staff access", async ({
  page,
}) => {
  const state = await mockAccess(page);
  await openEditor(page);
  await expect(
    page.getByText("Access management is unavailable", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
  expect(state.paths).not.toContain("GET /permissions/catalog");
});

test("owner grants stock viewing and timed item upload together", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  await openEditor(page);
  await page
    .getByRole("switch", { name: "View stock catalog", exact: true })
    .click();
  await page
    .getByRole("switch", { name: "Add stock items and photos", exact: true })
    .click();
  await page
    .getByRole("combobox", {
      name: "Access duration: Add stock items and photos",
      exact: true,
    })
    .click();
  await page
    .getByRole("option", { name: "Until an expiry", exact: true })
    .click();
  await page
    .getByLabel("Ends (IST): Add stock items and photos", { exact: true })
    .fill("2026-11-27T18:00");
  if (process.env.DESIGN_REVIEW === "1") {
    await page
      .getByRole("switch", { name: "View stock catalog", exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `/tmp/evento-access-${test.info().project.name}.png`,
      fullPage: false,
    });
  }
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  expect(state.saves).toEqual([
    {
      revision: "1",
      overrides: [
        { key: "stock.view", mode: "on", startsAt: null, endsAt: null },
        {
          key: "stock.create",
          mode: "on",
          startsAt: null,
          endsAt: "2026-11-27T12:30:00.000Z",
        },
      ],
    },
  ]);
  await expect(
    page.getByRole("switch", { name: "Create bookings", exact: true }),
  ).toBeDisabled();
});

for (const status of [500, 409])
  test(`save failure ${status} retains choices${status === 409 ? " and requires conflict review" : ""}`, async ({
    page,
  }) => {
    const state = await mockAccess(page, {
      access: permissions({}),
      saveError: status,
    });
    await openEditor(page);
    const toggle = page.getByRole("switch", {
      name: "View stock catalog",
      exact: true,
    });
    await toggle.click();
    await page
      .getByRole("button", { name: "Save access", exact: true })
      .click();
    await expect(
      page.getByText("Unsaved changes", { exact: true }),
    ).toBeVisible();
    await expect(toggle).toBeChecked();
    if (status === 409) {
      await expect(
        page.getByRole("button", { name: "Reload latest access" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Save access", exact: true }),
      ).toBeDisabled();
    } else
      await expect(
        page.getByRole("button", { name: "Save access", exact: true }),
      ).toBeEnabled();
    expect(state.saves).toHaveLength(1);
  });

test("stock section master enables all stock functions and saves through the existing API", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  await openEditor(page);
  const master = page.getByRole("switch", {
    name: "All Stock functions",
    exact: true,
  });
  await expect(master).not.toBeChecked();
  await master.click();
  await expect(master).toBeChecked();
  const keys = permissionRegistry.filter((p) => p.group === "Stock");
  for (const p of keys)
    await expect(
      page.getByRole("switch", { name: p.label, exact: true }),
    ).toBeChecked();
  if (process.env.DESIGN_REVIEW === "1") {
    await master.evaluate((element) =>
      element.scrollIntoView({ block: "center" }),
    );
    await page.screenshot({
      path: `/tmp/evento-access-sections-${test.info().project.name}.png`,
      animations: "disabled",
    });
  }
  expect(state.saves).toHaveLength(0);
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  expect(state.saves).toEqual([
    {
      revision: "1",
      overrides: keys.map((p) => ({
        key: p.key,
        mode: "on",
        startsAt: null,
        endsAt: null,
      })),
    },
  ]);
});

test("stock section off clears scheduled grants and preserves another section", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  const keys = permissionRegistry.filter((p) => p.group === "Stock");
  for (const p of keys) state.document.baseline[p.key] = true;
  const other = {
    key: "bookings.view",
    mode: "on" as const,
    startsAt: null,
    endsAt: null,
  };
  state.document.overrides = [
    other,
    {
      key: "stock.create",
      mode: "on",
      startsAt: "2030-01-01T00:00:00Z",
      endsAt: "2030-01-02T00:00:00Z",
    },
  ];
  await openEditor(page);
  const master = page.getByRole("switch", {
    name: "All Stock functions",
    exact: true,
  });
  await expect(master).not.toBeChecked();
  // First click makes the partial/scheduled section fully available now.
  await master.click();
  await expect(master).toBeChecked();
  await master.click();
  await expect(master).not.toBeChecked();
  for (const p of keys)
    await expect(
      page.getByRole("switch", { name: p.label, exact: true }),
    ).not.toBeChecked();
  await expect(
    page.getByRole("switch", {
      name: "View bookings and rentals",
      exact: true,
    }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  expect(state.saves).toEqual([
    {
      revision: "1",
      overrides: [
        other,
        ...keys.map((p) => ({
          key: p.key,
          mode: "off",
          startsAt: null,
          endsAt: null,
        })),
      ],
    },
  ]);
});

test("section master respects account eligibility and includes required access", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  await openEditor(page);
  await expect(
    page.getByRole("switch", {
      name: "All Cash and Expenses functions",
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole("switch", {
      name: "All Bookings and Rentals functions",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("switch", { name: "Create bookings", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("switch", { name: "View stock catalog", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  const save = state.saves[0] as { overrides: { key: string; mode: string }[] };
  expect(save.overrides.some((o) => o.key === "bookings.create")).toBe(false);
  expect(save.overrides).toContainEqual({
    key: "stock.view",
    mode: "on",
    startsAt: null,
    endsAt: null,
  });
});

test("enabling an action includes its required viewing access", async ({
  page,
}) => {
  await mockAccess(page, { access: permissions({}) });
  await openEditor(page);
  await page
    .getByRole("switch", { name: "Add stock items and photos", exact: true })
    .click();
  await expect(
    page.getByRole("switch", { name: "View stock catalog", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Save access", exact: true }),
  ).toBeEnabled();
});

test("stock metadata editing does not grant quantity adjustment", async ({
  page,
}) => {
  await mockAccess(page, {
    user: {
      ...employee,
      role: "worker",
      workerType: "permanent",
      mustChangePassword: false,
    },
    access: permissions({
      "stock.view": true,
      "stock.edit": true,
      "stock.adjust": false,
    }),
  });
  await page.goto("/stock/chair");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Edit stock" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change quantity", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("spinbutton", { name: /^Total quantity/ }),
  ).toHaveCount(0);
});

test("worker creates stock with photos but cannot edit, adjust, or replace photos", async ({
  page,
}) => {
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({ "stock.view": true, "stock.create": true }),
  });
  await page.goto("/stock");
  await page.getByRole("button", { name: "+ Add item", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Item name", { exact: true }).fill("Tables");
  await dialog.getByLabel("Category", { exact: true }).fill("Furniture");
  await dialog.locator('input[name="openingQty"]').fill("5");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "table.png",
    mimeType: "image/png",
    buffer: Buffer.from("test image"),
  });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.stockCreates[0]).toMatchObject({
    name: "Tables",
    openingQty: 5,
    photoIds: ["photo"],
  });
  await page.goto("/stock/chair");
  await expect(
    page.getByRole("heading", { name: "Chairs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Edit stock", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add photos", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Retire item", exact: true }),
  ).toHaveCount(0);
});

test("denied direct routes do not fetch protected records", async ({
  page,
}) => {
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({}),
  });
  await page.goto("/stock/chair");
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.paths).not.toContain("GET /stock/items/chair");
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.paths).not.toContain("GET /settings");
});

test("scheduled boundary removes an open stock screen and its cached records", async ({
  page,
}) => {
  const next = new Date(Date.now() + 5000).toISOString();
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({ "stock.view": true }, next),
    expireOnRefresh: true,
  });
  await page.goto("/stock/chair");
  await expect(
    page.getByRole("heading", { name: "Chairs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible({ timeout: 15000 });
  await expect(
    page.getByRole("heading", { name: "Chairs", exact: true }),
  ).toHaveCount(0);
  expect(state.sessionReads).toBeGreaterThan(1);
});

test("missing catalog keeps live switches unavailable", async ({ page }) => {
  await mockAccess(page, { access: permissions({}), catalogUnavailable: true });
  await openEditor(page);
  await expect(
    page.getByText("Access management is unavailable", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
});

test("owner configures a future start and end in IST", async ({ page }) => {
  const serverTime = "2026-11-25T06:00:00.000Z";
  await page.clock.install({ time: new Date(serverTime) });
  const state = await mockAccess(page, { access: permissions({}), serverTime });
  await openEditor(page);
  await page
    .getByRole("switch", { name: "View stock catalog", exact: true })
    .click();
  await page
    .getByRole("combobox", {
      name: "Access duration: View stock catalog",
      exact: true,
    })
    .click();
  await page
    .getByRole("option", { name: "Scheduled start and end", exact: true })
    .click();
  await page
    .getByLabel("Starts (IST): View stock catalog", { exact: true })
    .fill("2026-11-26T09:00");
  await page
    .getByLabel("Ends (IST): View stock catalog", { exact: true })
    .fill("2026-11-27T18:00");
  await expect(page.getByText("Scheduled", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  expect(state.saves[0]).toEqual({
    revision: "1",
    overrides: [
      {
        key: "stock.view",
        mode: "on",
        startsAt: "2026-11-26T03:30:00.000Z",
        endsAt: "2026-11-27T12:30:00.000Z",
      },
    ],
  });
});

test("expired override stays off despite enabled role default", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  state.document.baseline["stock.view"] = true;
  state.document.overrides = [
    {
      key: "stock.view",
      mode: "on",
      startsAt: null,
      endsAt: "2026-11-01T00:00:00.000Z",
    },
  ];
  await openEditor(page);
  await expect(
    page.getByRole("switch", { name: "View stock catalog", exact: true }),
  ).not.toBeChecked();
  await expect(page.getByText("Expired", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save access", exact: true }),
  ).toBeDisabled();
});

test("permission 403 refreshes session and removes denied screen", async ({
  page,
}) => {
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({ "stock.view": true }),
    expireOnRefresh: true,
    denyStockRead: true,
  });
  await page.goto("/stock/chair");
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.sessionReads).toBeGreaterThan(1);
});

test("visible app polls and removes revoked permissions within 30 seconds", async ({
  page,
}) => {
  await page.clock.install();
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({ "stock.view": true }),
    expireOnRefresh: true,
  });
  await page.goto("/stock/chair");
  await expect(
    page.getByRole("heading", { name: "Chairs", exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(30_001);
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.sessionReads).toBeGreaterThan(1);
});

for (const workerType of ["permanent", "temporary"] as const) {
  test(`${workerType} worker calendar uses paginated assignments without office requests`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-11-25T06:00:00Z") });
    const state = await mockAccess(page, {
      user: { ...employee, workerType, mustChangePassword: false },
      access: permissions({ "bookings.view": true }),
      assignmentPages: [
        [assignedJob("Assigned event", "event")],
        [assignedJob("Assigned rental", "rental")],
      ],
    });
    await page.goto("/more");
    const more = page.getByRole("navigation", { name: "More sections" });
    await expect(more.getByRole("link", { name: /Rentals/ })).toBeVisible();
    await more.getByRole("link", { name: /Calendar/ }).click();
    await expect(
      page.getByRole("heading", { name: "My calendar" }),
    ).toBeVisible();
    await expect(page.getByText(/Assigned event/).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Add booking|New booking/ }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Load more", exact: true }).click();
    await expect(page.getByText(/Assigned rental/).first()).toBeVisible();
    expect(state.assignmentReads.some((p) => p.get("cursor") === "1")).toBe(
      true,
    );
    expect(
      state.assignmentReads.every((p) => p.get("from") && p.get("to")),
    ).toBe(true);
    expect(state.paths).not.toContain("GET /calendar");
    expect(state.paths).not.toContain("GET /rentals");
    await page
      .getByRole("navigation", {
        name:
          test.info().project.name === "mobile" ? "Mobile navigation" : "Main",
        exact: true,
      })
      .getByRole("link", { name: "Today", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Hello, Anil" }),
    ).toBeVisible();
    expect(state.paths).not.toContain("GET /calendar");
    expect(state.paths).not.toContain("GET /rentals");
  });
}

test("worker rentals show only assigned rentals and preserve pagination and history", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-25T06:00:00Z") });
  const state = await mockAccess(page, {
    user: { ...employee, workerType: "permanent", mustChangePassword: false },
    access: permissions({ "bookings.view": true }),
    assignmentPages: [
      [
        assignedJob("Assigned event", "event"),
        assignedJob("Current rental", "rental"),
      ],
      [assignedJob("Completed rental", "rental", "completed")],
    ],
  });
  await page.goto("/rentals");
  await expect(page.getByRole("heading", { name: "My rentals" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Current rental" }),
  ).toBeVisible();
  await expect(page.getByText("Assigned event", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: /New rental/ })).toHaveCount(0);
  await expect(page.locator('main a[href^="/assignment/"]')).toBeVisible();
  await page.getByRole("button", { name: "Load more", exact: true }).click();
  await page.getByRole("tab", { name: "Earlier", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Completed rental" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Current rental" }),
  ).toHaveCount(0);
  expect(state.assignmentReads.some((p) => p.get("cursor") === "1")).toBe(true);
  expect(state.paths).not.toContain("GET /calendar");
  expect(state.paths).not.toContain("GET /rentals");
});

test("revoked booking access blocks worker calendar and rental assignment reads", async ({
  page,
}) => {
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({}),
  });
  for (const path of ["/calendar", "/rentals"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", {
        name: "You don't have access to this page",
        exact: true,
      }),
    ).toBeVisible();
  }
  expect(state.assignmentReads).toHaveLength(0);
  expect(state.paths).not.toContain("GET /calendar");
  expect(state.paths).not.toContain("GET /rentals");
});

for (const workerType of ["permanent", "temporary"] as const) {
  test(`${workerType} worker discovers Add stock item on Today and creates stock with photos`, async ({
    page,
  }) => {
    const state = await mockAccess(page, {
      user: { ...employee, workerType, mustChangePassword: false },
      access: permissions({ "stock.view": true, "stock.create": true }),
    });
    await page.goto("/today");
    if (process.env.DESIGN_REVIEW === "1") {
      await expect(
        page
          .locator("main")
          .getByRole("link", { name: "Add stock item", exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: `/tmp/evento-stock-home-${workerType}-${test.info().project.name}.png`,
        fullPage: true,
      });
    }
    await page
      .locator("main")
      .getByRole("link", { name: "Add stock item", exact: true })
      .click();
    await expect(page).toHaveURL(/\/stock\/new$/);
    await expect(
      page.getByRole("heading", { name: "Add stock item", exact: true }),
    ).toBeVisible();
    expect(state.paths).not.toContain("GET /stock/items/new");
    await page.getByLabel("Item name", { exact: true }).fill("Tables");
    await page.getByLabel("Category", { exact: true }).fill("Furniture");
    await page
      .getByRole("spinbutton", { name: /^Starting quantity/ })
      .fill("5");
    await page
      .locator('input[type="file"]')
      .setInputFiles("public/golden-leaf-192.png");
    if (process.env.DESIGN_REVIEW === "1")
      await page.screenshot({
        path: `/tmp/evento-stock-add-${workerType}-${test.info().project.name}.png`,
        fullPage: true,
      });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/\/stock$/);
    expect(state.stockCreates).toEqual([
      expect.objectContaining({
        name: "Tables",
        openingQty: 5,
        photoIds: ["photo"],
        isSerialised: false,
      }),
    ]);
    await page.goto("/more");
    await page
      .getByRole("navigation", { name: "More sections" })
      .getByRole("link", { name: /^Add stock item/ })
      .click();
    await expect(
      page.getByRole("heading", { name: "Add stock item", exact: true }),
    ).toBeVisible();
  });
}

test("view-only stock access exposes browsing but no creation entry points", async ({
  page,
}) => {
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access: permissions({ "stock.view": true }),
  });
  await page.goto("/today");
  await expect(
    page.locator("main").getByRole("link", { name: "View stock", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add stock item", exact: true }),
  ).toHaveCount(0);
  await page.goto("/more");
  await expect(
    page
      .getByRole("navigation", { name: "More sections" })
      .getByRole("link", { name: /^Add stock item/ }),
  ).toHaveCount(0);
  await page.goto("/stock/new");
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.stockCreates).toHaveLength(0);
  expect(state.paths).not.toContain("GET /stock/items/new");
});

test("stock shortcuts appear after a live grant refresh and disappear with an open form after revocation", async ({
  page,
}) => {
  await page.clock.install();
  const access = permissions({});
  const state = await mockAccess(page, {
    user: { ...employee, mustChangePassword: false },
    access,
  });
  await page.goto("/today");
  await expect(
    page.getByRole("heading", { name: "Hello, Anil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add stock item", exact: true }),
  ).toHaveCount(0);
  access.revision = "2";
  access.effective = { "stock.view": true, "stock.create": true };
  await page.clock.fastForward(30_001);
  await page
    .locator("main")
    .getByRole("link", { name: "Add stock item", exact: true })
    .click();
  await page.getByLabel("Item name", { exact: true }).fill("Unsaved item");
  access.revision = "3";
  access.effective = {};
  await page.clock.fastForward(30_001);
  await expect(
    page.getByRole("heading", {
      name: "You don't have access to this page",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
  expect(state.stockCreates).toHaveLength(0);
  await page.goto("/today");
  await expect(
    page.getByRole("heading", { name: "Hello, Anil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add stock item", exact: true }),
  ).toHaveCount(0);
});

test("stock creation blocked by an off viewing prerequisite is labelled clearly for the owner", async ({
  page,
}) => {
  const state = await mockAccess(page, { access: permissions({}) });
  state.document.overrides = [
    { key: "stock.view", mode: "off", startsAt: null, endsAt: null },
    { key: "stock.create", mode: "on", startsAt: null, endsAt: null },
  ];
  await openEditor(page);
  const stockCreate = page.locator('[id="label-stock.create"]').locator("..");
  await expect(stockCreate.getByText("Blocked", { exact: true })).toBeVisible();
  await expect(
    stockCreate.getByText(
      /Also enable View stock catalog for the entire access period/,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("switch", {
      name: "Add stock items and photos",
      exact: true,
    }),
  ).toBeChecked();
  expect(state.saves).toHaveLength(0);
});
