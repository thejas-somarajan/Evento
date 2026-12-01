import { test, expect, type Page } from "@playwright/test";
import {
  permissionRegistryV2,
  permissionRegistryV3,
  baselinePermission,
  type AccessUser,
  type PermissionOverride,
} from "../src/lib/permissions";
const API = "https://evento-backend-stage.evento-backend.workers.dev/api/v1";
const owner = {
  id: "owner",
  name: "Owner",
  phone: "+919000000001",
  role: "owner",
  workerType: null,
  status: "active",
  mustChangePassword: false,
};
const employee = {
  ...owner,
  id: "ansil",
  name: "Ansil",
  role: "worker",
  workerType: "permanent",
  createdAt: "2026-11-20T00:00:00Z",
};
const map = (keys: string[] = []) =>
  Object.fromEntries(
    permissionRegistryV2.map((p) => [p.key, keys.includes(p.key)]),
  );
const all = permissionRegistryV2.map((p) => p.key);
async function setup(
  page: Page,
  options: {
    worker?: boolean;
    manager?: boolean;
    v3?: boolean;
    denied?: string[];
    keys?: string[];
    failure?: number | "malformed" | "malformed-refresh" | "html" | "network";
    badCatalog?: boolean;
  } = {},
) {
  const viewer = options.worker
    ? employee
    : options.manager
      ? { ...owner, role: "manager" }
      : owner;
  const registry = options.v3 ? permissionRegistryV3 : permissionRegistryV2;
  const baseline = Object.fromEntries(
    registry.map((p) => [
      p.key,
      options.v3
        ? baselinePermission(
            { ...employee, employeeAccessV3: true } as AccessUser,
            p.key,
          )
        : p.key === "bookings.view",
    ]),
  );
  const effective = Object.fromEntries(
    registry.map((p) => [
      p.key,
      options.keys
        ? options.keys.includes(p.key)
        : options.v3
          ? baselinePermission(
              { ...viewer, employeeAccessV3: true } as AccessUser,
              p.key,
            )
          : false,
    ]),
  );
  for (const key of options.denied || []) effective[key] = false;
  let salaryAdvance = {
    id: "advance",
    revision: "1",
    userId: employee.id,
    workerName: employee.name,
    payrollMonth: "2026-12",
    amountPaise: 50000,
    reason: "School fees",
    status: "pending",
    decisionNote: null,
    paidAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    capabilities: {
      canApprove: true,
      canReject: true,
      canPay: false,
      canCancel: false,
    },
  };
  const state = {
    paths: [] as string[],
    writes: [] as { path: string; body: any }[],
    effective,
    revision: "1",
    document: {
      userId: employee.id,
      revision: "1",
      baseline,
      effective: { ...baseline },
      overrides: [] as PermissionOverride[],
      serverTime: new Date().toISOString(),
    },
    booking: {
      id: "b",
      title: "Company event",
      type: "event",
      status: "confirmed",
      slot: "lunch",
      startAt: "2026-12-01T05:30:00Z",
      endAt: "2026-12-01T10:30:00Z",
      venueName: "Company hall",
      venueAddress: "Hall road",
      customerName: "Customer",
      customerPhone: "9000000003",
      headcount: 50,
      createdAt: "2026-11-20T00:00:00Z",
      createdBy: "other",
    },
    vehicles: [] as any[],
    assets: [] as any[],
  };
  await page.route(API + "/**", async (route) => {
    const req = route.request(),
      method = req.method(),
      path = new URL(req.url()).pathname.replace("/api/v1", "");
    const headers = {
      "access-control-allow-origin": `http://localhost:${process.env.PLAYWRIGHT_PORT || "3000"}`,
      "access-control-allow-credentials": "true",
      "access-control-expose-headers": "X-Request-Id",
      "X-Request-Id": "access-transport-reference",
      "access-control-allow-headers": "Content-Type, Idempotency-Key",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    state.paths.push(`${method} ${path}`);
    const body = req.headers()["content-type"]?.includes("application/json")
      ? req.postDataJSON()
      : undefined;
    if (method !== "GET") state.writes.push({ path, body });
    let data: any = [],
      status = 200,
      paginated = false;
    if (path === "/auth/session")
      data = {
        user: viewer,
        features: {
          employeeAccessV2: true,
          salaryAdvancesV1: true,
          ...(options.v3 ? { employeeAccessV3: true } : {}),
        },
        accessControl: {
          version: 1,
          enforced: true,
          revision: state.revision,
          effective: state.effective,
          serverTime: new Date().toISOString(),
          nextChangeAt: null,
        },
        expiresAt: "2030-01-01T00:00:00Z",
      };
    else if (path === "/permissions/catalog")
      data = {
        version: options.v3 ? 3 : 2,
        permissions: options.badCatalog ? [null] : registry,
      };
    else if (path === "/staff/ansil/permissions") {
      if (method === "PUT") {
        if (options.failure === "network") return route.abort("failed");
        if (options.failure === "html")
          return route.fulfill({
            status: 502,
            headers,
            contentType: "text/html",
            body: "<html><h1>Worker exception</h1><p>Upstream service failed.</p></html>",
          });
        if (typeof options.failure === "number")
          return route.fulfill({
            status: options.failure,
            headers,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code:
                  options.failure === 422
                    ? "VALIDATION_FAILED"
                    : "INTERNAL_ERROR",
                message:
                  options.failure === 422
                    ? "Access period is invalid."
                    : "SQLITE_ERROR: no such column: permission_overrides.ends_at",
                requestId: "ansil-access-reference",
                fields:
                  options.failure === 422
                    ? { "overrides[0].endsAt": "Invalid access period" }
                    : {},
              },
            }),
          });
        if (
          options.failure === "malformed" ||
          options.failure === "malformed-refresh"
        ) {
          data = { userId: employee.id, overrides: [] };
          if (options.failure === "malformed-refresh")
            state.document = {} as typeof state.document;
        } else {
          state.document = { ...state.document, ...body, revision: "2" };
          data = state.document;
        }
      } else data = state.document;
    } else if (path === "/staff") {
      data = [
        {
          ...employee,
          ...(options.v3 ? { monthlySalaryPaise: 987654321 } : {}),
        },
      ];
      paginated = true;
    } else if (path === "/me/today")
      data = {
        date: "2026-12-01",
        assignments: [],
        openAttendance: null,
        checkInChoices: [],
        canCheckIn: false,
      };
    else if (path === "/me/payroll")
      data = {
        summary: {
          userId: employee.id,
          name: employee.name,
          month: "2026-11",
          salaryPaise: 100000,
          paidPaise: 0,
          advancesPaise: 0,
          balancePaise: 100000,
          overpaidPaise: 0,
        },
        dueDate: "2026-11-30",
        reminderDate: "2026-11-27",
        canRequestAdvance: false,
        ...(options.v3
          ? {
              payments: [
                {
                  id: "personal-payment",
                  entryDate: "2026-11-30",
                  category: "salary",
                  amountPaise: 10000,
                  paymentMethod: "cash",
                },
              ],
            }
          : {}),
      };
    else if (path === "/calendar")
      data = { bookings: [state.booking], approvedLeave: [] };
    else if (path === "/rentals") {
      data = [
        {
          booking: { ...state.booking, type: "rental" },
          dueAt: state.booking.endAt,
          overdue: false,
          lines: [],
        },
      ];
      paginated = true;
    } else if (path === "/bookings/form-options")
      data = {
        timeZone: "Asia/Kolkata",
        slots: {
          breakfast: { start: "06:00", end: "11:00" },
          lunch: { start: "11:00", end: "16:00" },
          dinner: { start: "16:00", end: "23:00" },
        },
      };
    else if (path === "/bookings" && method === "POST") {
      state.booking = { ...state.booking, ...body, createdBy: employee.id };
      data = state.booking;
      status = 201;
    } else if (path === "/bookings") {
      data = [state.booking];
      paginated = true;
    } else if (path === "/bookings/b")
      data = {
        booking: state.booking,
        allocations: [],
        assignments: [
          {
            id: "a",
            bookingId: "b",
            userId: "crew",
            name: "Crew member",
            assignmentRoleId: "r",
            roleName: "Crew",
            isLead: false,
          },
        ],
        capabilities: {
          canEdit: !!state.effective["bookings.edit"],
          canAllocate: false,
          canViewStock: false,
          canDispatch: false,
          canSubmitReturn: false,
          canUploadGallery: false,
          canManageGallery: false,
          canViewMyTasks: false,
          canViewTeamTasks: false,
          canManageTasks: false,
          canCompleteOwnTasks: false,
          canRequestTempExpense: false,
          canManageStaff: !!state.effective["staff.assign"],
        },
      };
    else if (path === "/vehicles") {
      if (method === "POST") {
        state.vehicles.push({ id: "v", ...body, active: true });
        status = 201;
        data = state.vehicles[0];
      } else {
        data = state.vehicles;
        paginated = true;
      }
    } else if (path === "/infrastructure/assets") {
      if (method === "POST") {
        state.assets.push({ id: "asset", ...body, active: true });
        status = 201;
        data = state.assets[0];
      } else {
        data = state.assets;
        paginated = true;
      }
    } else if (options.v3 && path === "/salary-advances") {
      data = [salaryAdvance];
      paginated = true;
    } else if (options.v3 && path.startsWith("/salary-advances/advance/")) {
      salaryAdvance = {
        ...salaryAdvance,
        revision: String(Number(salaryAdvance.revision) + 1),
        status: path.endsWith("/payment")
          ? "paid"
          : body.action === "approve"
            ? "approved"
            : "rejected",
        capabilities: {
          ...salaryAdvance.capabilities,
          canApprove: false,
          canReject: false,
          canPay: !path.endsWith("/payment"),
        },
      };
      data = salaryAdvance;
    } else if (options.v3 && path === "/ledger/entries") {
      const row = {
        id: "mine",
        type: "expense",
        category: "event_expense",
        amountPaise: 12345,
        entryDate: "2026-12-01",
        createdAt: new Date().toISOString(),
        createdBy: employee.id,
        note: "My receipt",
      };
      data = [
        row,
        {
          ...row,
          id: "foreign",
          createdBy: "other",
          amountPaise: 987654321,
          note: "Hidden colleague receipt",
        },
      ];
      paginated = true;
    } else if (path === "/temp-expenses/summary")
      data = { pendingCount: 0, reviewCount: 0, awaitingSettlementPaise: 0 };
    else if (path === "/leave-requests") {
      data = [
        {
          id: "leave",
          userId: "other",
          name: "Other worker",
          fromDate: "2026-12-01",
          toDate: "2026-12-02",
          reason: "Family",
          status: "pending",
        },
      ];
      paginated = true;
    } else paginated = true;
    await route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify({
        data,
        ...(paginated ? { nextCursor: null } : {}),
      }),
    });
  });
  return state;
}
async function editor(page: Page) {
  await page.goto("/staff");
  await page
    .getByRole("button", { name: "Manage access", exact: true })
    .click();
  await expect(
    page.getByRole("switch", { name: "Create bookings", exact: true }),
  ).toBeEnabled();
}
const confirm = (page: Page) =>
  page.getByRole("dialog", { name: "Confirm expanded access", exact: true });

test("v3 defaults expose operations while private expenses and staff omit company finances", async ({
  page,
}) => {
  const state = await setup(page, { worker: true, v3: true });
  await page.goto("/today");
  await expect(
    page.getByRole("link", { name: "New booking", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "New rental", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "My salary payment history",
      exact: true,
    }),
  ).toContainText("Salary payment");
  await page.goto("/staff");
  await expect(
    page.getByRole("heading", { name: "Ansil", exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("98,76,543.21");
  await expect(
    page.getByRole("button", { name: "Salary and payments", exact: true }),
  ).toHaveCount(0);
  await page.goto("/expenses");
  await expect(page.getByText(/₹123\.45$/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log event expense", exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    "Hidden colleague receipt",
  );
  await expect(
    page.getByRole("button", { name: "Income", exact: true }),
  ).toHaveCount(0);
  await page.goto("/accounts");
  await expect(
    page.getByRole("heading", { name: "Accounts", exact: true }),
  ).toHaveCount(0);
  expect(state.paths).not.toContain("GET /accounts/dashboard");
  expect(state.paths).not.toContain("GET /payroll");
  expect(state.paths).not.toContain("GET /temp-expenses/summary");
  if (process.env.DESIGN_REVIEW === "1") {
    await page.goto("/today");
    await page.screenshot({
      path: `/tmp/golden-leaf-v3-worker-${test.info().project.name}.png`,
      fullPage: true,
    });
  }
});

test("v3 effective Off blocks default creation until the server grants it again", async ({
  page,
}) => {
  const state = await setup(page, {
    worker: true,
    v3: true,
    denied: ["bookings.create"],
  });
  await page.goto("/today");
  await expect(
    page.getByRole("heading", { name: "Hello, Ansil", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "New booking", exact: true }),
  ).toHaveCount(0);
  await page.goto("/bookings/new");
  await expect(
    page.getByRole("button", { name: "Save booking", exact: true }),
  ).toHaveCount(0);
  expect(state.paths).not.toContain("GET /bookings/form-options");
});

test("v3 manager approvals keep decisions separate from money handover without full payroll", async ({
  page,
}) => {
  const state = await setup(page, { manager: true, v3: true });
  await page.goto("/approvals");
  await expect(
    page.getByRole("heading", { name: "Approvals", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Approve advance", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve request", exact: true })
    .click();
  await expect(
    page
      .getByRole("article", { name: "Salary advance advance", exact: true })
      .getByText("Approved · awaiting payment", { exact: true }),
  ).toBeVisible();
  expect(state.writes.some((w) => w.path.endsWith("/payment"))).toBe(false);
  await page
    .getByRole("button", { name: "Record money handover", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "I have given this money to the worker." })
    .check();
  await page
    .getByRole("button", { name: "Confirm money handed over", exact: true })
    .click();
  await expect(
    page
      .getByRole("article", { name: "Salary advance advance", exact: true })
      .getByText("Paid", { exact: true }),
  ).toBeVisible();
  expect(state.writes.filter((w) => w.path.endsWith("/payment"))).toHaveLength(
    1,
  );
  expect(state.paths).not.toContain("GET /payroll");
  expect(state.paths).not.toContain("GET /accounts/dashboard");
  expect(state.paths).not.toContain("GET /temp-expenses/summary");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (test.info().project.name === "mobile") {
    const dock = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(dock.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(
      dock.getByRole("link", { name: "Approvals", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
  if (process.env.DESIGN_REVIEW === "1")
    await page.screenshot({
      path: `/tmp/golden-leaf-v3-approvals-${test.info().project.name}.png`,
      fullPage: true,
    });
});

test("v3 owner editor accepts catalog 3 and restores permanent-worker baseline defaults", async ({
  page,
}) => {
  const state = await setup(page, { v3: true });
  await editor(page);
  const create = page.getByRole("switch", {
    name: "Create bookings",
    exact: true,
  });
  await expect(create).toBeChecked();
  await create.click();
  await expect(create).not.toBeChecked();
  await page
    .getByRole("button", { name: "Reset all to role defaults", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Restore role defaults?", exact: true })
    .getByRole("button", { name: "Restore defaults", exact: true })
    .click();
  await expect(create).toBeChecked();
  await expect(
    page.getByText("All changes saved", { exact: true }),
  ).toBeVisible();
  expect(state.document.baseline["bookings.create"]).toBe(true);
});

test("v2 owner confirms booking grants and dependencies, cancels safely, and restores role defaults", async ({
  page,
}) => {
  const state = await setup(page);
  await editor(page);
  const create = page.getByRole("switch", {
    name: "Create bookings",
    exact: true,
  });
  await create.click();
  await expect(confirm(page)).toContainText("Ansil");
  await expect(confirm(page)).toContainText(
    "View all company bookings and rentals",
  );
  await page.keyboard.press("Escape");
  await expect(confirm(page)).toHaveCount(0);
  await expect(create).not.toBeChecked();
  await expect(
    page.getByRole("dialog", { name: "Manage access · Ansil" }),
  ).toBeVisible();
  await create.click();
  await confirm(page).getByRole("button", { name: "Enable access" }).click();
  await expect(create).toBeChecked();
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  expect(
    state.writes.find((w) => w.path.endsWith("/permissions"))?.body.overrides,
  ).toEqual(
    expect.arrayContaining([
      {
        key: "bookings.company.view",
        mode: "on",
        startsAt: null,
        endsAt: null,
      },
      { key: "bookings.create", mode: "on", startsAt: null, endsAt: null },
    ]),
  );
  await page
    .getByRole("button", { name: "Reset all to role defaults" })
    .click();
  await page
    .getByRole("dialog", { name: "Restore role defaults?" })
    .getByRole("button", { name: "Restore defaults" })
    .click();
  await page.getByRole("button", { name: "Save access", exact: true }).click();
  expect(state.writes.at(-1)?.body.overrides).toEqual([]);
});

test("v2 section grants confirm every sensitive function and enable view prerequisites", async ({
  page,
}) => {
  await setup(page);
  await editor(page);
  await page
    .getByRole("switch", {
      name: "All Vehicles and Assets functions",
      exact: true,
    })
    .click();
  await expect(confirm(page)).toContainText("Add, edit and retire vehicles");
  await expect(confirm(page)).toContainText("View company assets");
  await confirm(page).getByRole("button", { name: "Enable access" }).click();
  await expect(
    page.getByRole("switch", {
      name: "All Vehicles and Assets functions",
      exact: true,
    }),
  ).toBeChecked();
  if (process.env.DESIGN_REVIEW === "1")
    await page.screenshot({
      path: `/tmp/evento-v2-access-${test.info().project.name}.png`,
    });
});

for (const failure of [
  500,
  422,
  "malformed",
  "malformed-refresh",
  "html",
  "network",
] as const)
  test(`v2 access failure ${failure} preserves Ansil's draft and shows a useful error`, async ({
    page,
  }) => {
    await setup(page, { failure });
    await editor(page);
    const toggle = page.getByRole("switch", {
      name: "Add, edit and retire vehicles",
      exact: true,
    });
    await toggle.click();
    await confirm(page).getByRole("button", { name: "Enable access" }).click();
    await page
      .getByRole("button", { name: "Save access", exact: true })
      .click();
    await expect(toggle).toBeChecked();
    await expect(
      page.getByText("Unsaved changes", { exact: true }),
    ).toBeVisible();
    const reference =
      failure === "network"
        ? "Reference: NETWORK_ERROR (HTTP 0)"
        : typeof failure === "string"
          ? "Reference: access-transport-reference"
          : "Reference: ansil-access-reference";
    await expect(
      page.getByText(reference, { exact: true }).first(),
    ).toBeVisible();
    const detailsButton = page.getByRole("button", {
      name: "View error details",
      exact: true,
    });
    const accessDialog = page.getByRole("dialog", {
      name: "Manage access · Ansil",
      exact: true,
    });
    await accessDialog
      .locator("div.overflow-y-auto")
      .first()
      .evaluate((el) => {
        el.scrollTop = el.scrollHeight / 2;
      });
    await expect(detailsButton).toBeInViewport();
    await detailsButton.click();
    const details = page.getByRole("dialog", {
      name: "Access error details",
      exact: true,
    });
    const report = JSON.parse(
      await details
        .getByLabel("Diagnostic report", { exact: true })
        .inputValue(),
    );
    expect(report.method).toBe("PUT");
    expect(report.endpoint).toMatch(/\/staff\/ansil\/permissions$/);
    expect(report.employeeId).toBe("ansil");
    expect(report.submittedRevision).toBe("1");
    expect(report.submittedOverrides).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "vehicles.manage", mode: "on" }),
      ]),
    );
    if (failure === 500) {
      await expect(
        details.getByText(
          "SQLITE_ERROR: no such column: permission_overrides.ends_at",
          { exact: true },
        ),
      ).toBeVisible();
      expect(report.httpStatus).toBe(500);
      expect(report.code).toBe("INTERNAL_ERROR");
    } else if (failure === 422) {
      expect(report.fields).toEqual({
        "overrides[0].endsAt": "Invalid access period",
      });
      await expect(
        details.getByText("Access period is invalid.", { exact: true }),
      ).toBeVisible();
    } else if (failure === "network") {
      expect(report.httpStatus).toBeNull();
      expect(report.source).toBe("network");
    } else if (failure === "html") {
      expect(report.httpStatus).toBe(502);
      expect(report.responsePreview).toContain("Worker exception");
      await expect(
        details.getByRole("heading", {
          name: "Response preview (text only)",
          exact: true,
        }),
      ).toBeVisible();
    } else {
      expect(report.httpStatus).toBe(200);
      expect(report.source).toBe("validation");
      expect(report.validationIssues).toContain(
        "data.baseline must be a permission map.",
      );
    }
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as any).__copiedDiagnostics = text;
          },
        },
      }),
    );
    await details
      .getByRole("button", { name: "Copy diagnostics", exact: true })
      .click();
    await expect(details.getByRole("status")).toHaveText("Diagnostics copied.");
    expect(
      JSON.parse(
        await page.evaluate(() => (window as any).__copiedDiagnostics),
      ),
    ).toEqual(report);
    if (failure === "html") {
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async () => {
              throw new Error("Blocked");
            },
          },
        }),
      );
      await details
        .getByRole("button", { name: "Copy diagnostics", exact: true })
        .click();
      await expect(details.getByRole("status")).toContainText(
        "copy it manually",
      );
      await expect(
        details.getByLabel("Diagnostic report", { exact: true }),
      ).toBeFocused();
    }
    if (process.env.DESIGN_REVIEW === "1" && failure === 500)
      await page.screenshot({
        path: `/tmp/evento-access-error-details-${test.info().project.name}.png`,
        animations: "disabled",
      });
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
    await expect(accessDialog).toBeVisible();
    await expect(detailsButton).toBeVisible();
  });

for (const v3 of [false, true])
  for (const type of ["event", "rental"])
    test(`v${v3 ? 3 : 2} permanent worker discovers and creates a company ${type} without reading settings`, async ({
      page,
    }) => {
      const state = await setup(page, {
        worker: true,
        v3,
        keys: v3
          ? undefined
          : ["bookings.view", "bookings.company.view", "bookings.create"],
      });
      await page.goto("/today");
      await page
        .getByRole("link", {
          name: type === "event" ? "New booking" : "New rental",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("heading", { name: "New booking", exact: true }),
      ).toBeVisible();
      await page
        .getByLabel("Party name", { exact: true })
        .fill(`Created ${type}`);
      await page
        .getByRole("button", { name: "Save booking", exact: true })
        .click();
      await expect(page).toHaveURL(/\/bookings\/b$/);
      await expect(
        page.getByRole("heading", { name: `Created ${type}`, exact: true }),
      ).toBeVisible();
      expect(state.writes.find((w) => w.path === "/bookings")?.body.type).toBe(
        type,
      );
      expect(state.paths).toContain("GET /bookings/form-options");
      expect(state.paths).not.toContain("GET /settings");
      await page.goto("/more");
      await expect(
        page
          .getByRole("navigation", { name: "More sections" })
          .getByRole("link", { name: /New rental/ }),
      ).toBeVisible();
    });

test("v2 permanent worker adds a vehicle and company asset through infrastructure", async ({
  page,
}) => {
  const state = await setup(page, {
    worker: true,
    keys: ["vehicles.view", "vehicles.manage", "assets.view", "assets.manage"],
  });
  await page.goto("/more");
  await page
    .getByRole("navigation", { name: "More sections" })
    .getByRole("link", { name: /Infrastructure/ })
    .click();
  await page.getByLabel("Vehicle name", { exact: true }).fill("Crew van");
  await page
    .getByLabel("Registration number", { exact: true })
    .fill("KL01AB1234");
  await page.getByRole("button", { name: "Add vehicle", exact: true }).click();
  await expect.poll(() => state.vehicles.length).toBe(1);
  await page
    .getByRole("button", { name: "+ Add company asset", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Add company asset",
    exact: true,
  });
  await modal.getByLabel("Name", { exact: true }).fill("Office printer");
  await modal.getByLabel("Category", { exact: true }).fill("Office");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => state.assets.length).toBe(1);
});

test("v2 company booking scope can be granted and revoked without changing personal destinations", async ({
  page,
}) => {
  const state = await setup(page, {
    worker: true,
    keys: ["bookings.view", "bookings.company.view"],
  });
  await page.goto("/calendar");
  await page.getByLabel("Jump to date", { exact: true }).fill("2026-12-01");
  await expect(
    page.getByRole("link", { name: /Company event/ }),
  ).toHaveAttribute("href", /^\/bookings\/b(?:\?|$)/);
  expect(state.paths).toContain("GET /calendar");
  await page.goto("/rentals");
  await expect(
    page.getByRole("heading", { name: "Rentals", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Company event", exact: true }),
  ).toBeVisible();
  expect(state.paths).toContain("GET /rentals");
  await page.goto("/calendar");
  state.effective = map(["bookings.view"]);
  state.revision = "2";
  await page.evaluate(() =>
    window.dispatchEvent(new Event("evento:permissions-changed")),
  );
  await expect(
    page.getByRole("heading", { name: "My calendar", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Company event/ })).toHaveCount(
    0,
  );
  expect(state.paths).toContain("GET /me/assignments");
});

test("v2 sensitive worker grants expose staff, leave decisions, payroll review and cash issuance", async ({
  page,
}) => {
  const state = await setup(page, { worker: true, keys: all });
  await page.goto("/staff");
  await expect(
    page.getByRole("button", { name: "Deactivate", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Manage access", exact: true }),
  ).toHaveCount(0);
  await page.goto("/attendance?tab=leave");
  await expect(
    page.getByRole("button", { name: "Approve", exact: true }),
  ).toBeVisible();
  await page.goto("/accounts/salaries");
  await expect(
    page.getByRole("heading", { name: "Salary advance requests", exact: true }),
  ).toBeVisible();
  await page.goto("/accounts/temp-expenses");
  await page.getByRole("button", { name: "+ Issue cash", exact: true }).click();
  const issue = page.getByRole("dialog", {
    name: "Issue event cash",
    exact: true,
  });
  await issue.getByRole("combobox", { name: "Booking", exact: true }).click();
  await page
    .getByRole("option", { name: "Company event", exact: true })
    .click();
  await issue
    .getByRole("combobox", { name: "Assigned worker", exact: true })
    .click();
  await page.getByRole("option", { name: "Crew member", exact: true }).click();
  await issue.getByLabel("Amount (₹)", { exact: true }).fill("100");
  await issue.getByLabel("Reason", { exact: true }).fill("Event supplies");
  await issue.getByRole("button", { name: "Issue cash", exact: true }).click();
  await expect
    .poll(() => state.writes.some((w) => w.path === "/temp-expenses/issues"))
    .toBe(true);
  expect(state.paths).not.toContain("GET /settings");
});

test("v2 malformed catalogs show an access error without crashing the page", async ({
  page,
}) => {
  await setup(page, { badCatalog: true });
  await page.goto("/staff");
  await page
    .getByRole("button", { name: "Manage access", exact: true })
    .click();
  await expect(
    page.getByText(
      "The server permission catalog does not match this app. Access changes are unavailable until both are updated.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("switch", { name: "Create bookings", exact: true }),
  ).toHaveCount(0);
});
