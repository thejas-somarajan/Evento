import { test, expect, type Page } from "@playwright/test";
async function captureDesign(page: Page, name: string) {
  if (process.env.DESIGN_REVIEW === "1")
    await page.screenshot({
      path: `/tmp/evento-restored-${name}-${test.info().project.name}.png`,
      fullPage: true,
    });
}

async function expectViewportFit(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
}
const API = "https://evento-backend-stage.evento-backend.workers.dev/api/v1";
import type { Schema } from "../src/lib/api/types";
import type { Shortage } from "../src/lib/api/client";
const owner: Schema<"SessionUser"> = {
  id: "owner",
  name: "Test Owner",
  phone: "+919000000001",
  role: "owner",
  workerType: null,
  status: "active",
  mustChangePassword: false,
};
const booking = {
  id: "b",
  type: "event",
  status: "confirmed",
  title: "Contract test event",
  slot: "lunch",
  startAt: "2026-11-20T05:30:00.000Z",
  endAt: "2026-11-20T10:30:00.000Z",
  venueName: "Test Hall",
  venueAddress: "Test Road",
  customerName: "Private Customer",
  customerPhone: "9000000099",
  headcount: 100,
  createdAt: "2026-11-19T00:00:00.000Z",
  createdBy: "owner",
};
const caps = {
  canEdit: true,
  canAllocate: true,
  canViewStock: true,
  canDispatch: true,
  canSubmitReturn: false,
  canUploadGallery: true,
  canManageGallery: false,
  canViewMyTasks: false,
  canViewTeamTasks: true,
  canManageTasks: true,
  canCompleteOwnTasks: false,
  canRequestTempExpense: false,
};
const detail = {
  booking,
  allocations: [],
  assignments: [
    {
      id: "a",
      bookingId: "b",
      userId: "worker",
      name: "Worker",
      assignmentRoleId: "r",
      roleName: "Crew",
      isLead: false,
    },
  ],
  capabilities: caps,
};
const headers = {
  "access-control-allow-origin": `http://localhost:${process.env.PLAYWRIGHT_PORT || "3000"}`,
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "Content-Type, Idempotency-Key",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};
async function mockApi(
  page: Page,
  options: {
    user?: typeof owner;
    session?: boolean;
    respond?: (path: string, method: string, body: any) => any;
  } = {},
) {
  let active = options.session !== false;
  await page.route(API + "/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const method = req.method();
    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    const body = req.headers()["content-type"]?.includes("application/json")
      ? req.postDataJSON()
      : undefined;
    let result: any;
    if (options.respond) result = options.respond(path, method, body);
    if (result === undefined) {
      if (path === "/auth/session")
        result = active
          ? {
              data: {
                user: options.user || owner,
                expiresAt: "2030-01-01T00:00:00Z",
              },
            }
          : {
              status: 401,
              error: {
                code: "UNAUTHORIZED",
                message: "Sign in.",
                requestId: "test",
              },
            };
      else if (path === "/auth/login") {
        active = true;
        result = {
          data: {
            user: options.user || owner,
            expiresAt: "2030-01-01T00:00:00Z",
          },
        };
      } else if (path === "/auth/logout") {
        active = false;
        result = { status: 204 };
      } else if (path === "/dashboard")
        result = {
          data: {
            date: "2026-11-20",
            bookings: [booking],
            checkedInCount: 2,
            stockOutLineCount: 0,
            stockOutUnitCount: 0,
            openAlertCount: 0,
          },
        };
      else if (path === "/calendar")
        result = { data: { bookings: [], approvedLeave: [] } };
      else if (path === "/bookings/b") result = { data: detail };
      else if (path === "/accounts/dashboard")
        result = {
          data: {
            month: "2026-11",
            ledgerScope: "company",
            bookingScope: "company_booking",
            payrollScope: "all_salaried",
            totals: { incomePaise: 0, expensePaise: 0, netPaise: 0 },
            events: { incomePaise: 0, expensePaise: 0, netPaise: 0 },
            rentals: { incomePaise: 0, expensePaise: 0, netPaise: 0 },
            salaries: {
              salaryPaise: 0,
              paidPaise: 0,
              advancesPaise: 0,
              outstandingPaise: 0,
              overpaidPaise: 0,
            },
            tempPayments: { wagesPaise: 0, advancesPaise: 0, balancePaise: 0 },
            tempExpenses: {
              scope: "all_months",
              pendingCount: 0,
              reviewCount: 0,
              awaitingSettlementPaise: 0,
            },
            trend: [],
            categories: [],
          },
        };
      else if (path === "/settings")
        result = {
          data: {
            timeZone: "Asia/Kolkata",
            slots: {
              breakfast: { start: "06:00", end: "11:00" },
              lunch: { start: "11:00", end: "16:00" },
              dinner: { start: "16:00", end: "23:00" },
            },
            notReturnedHours: 24,
          },
        };
      else result = { data: [], nextCursor: null };
    }
    const status = result.status || 200;
    delete result.status;
    await route.fulfill({
      status,
      headers,
      contentType: "application/json",
      ...(status === 204 ? {} : { body: JSON.stringify(result) }),
    });
  });
}
test("legacy backend account labels use Golden Leaf across greeting, profile and staff", async ({
  page,
}) => {
  const legacyOwner = { ...owner, name: "Evento Owner" };
  const legacyManager = {
    ...owner,
    id: "manager",
    name: "Evento Manager",
    role: "manager",
  };
  const writes: string[] = [];
  await mockApi(page, {
    user: legacyOwner,
    respond: (path, method) => {
      if (!["GET", "OPTIONS"].includes(method)) writes.push(path);
      if (path === "/staff") return { data: [legacyManager], nextCursor: null };
      if (path === "/alerts")
        return {
          data: [
            {
              id: "legacy-alert",
              severity: "info",
              type: "attendance",
              message: "Evento Owner still has an open check-in.",
              target: { type: "attendance", id: legacyOwner.id },
            },
          ],
          nextCursor: null,
        };
    },
  });
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Hello, Golden Leaf", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Golden Leaf Owner still has an open check-in.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Evento");
  if (test.info().project.name === "desktop") {
    await expect(
      page.getByRole("link", { name: "Golden Leaf Owner Owner", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("EO", { exact: true })).toHaveCount(0);
  }
  await captureDesign(page, "golden-leaf-account");
  await page.goto("/me");
  await expect(
    page.getByRole("heading", { name: "Golden Leaf Owner", exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Evento");
  await page.goto("/staff");
  await expect(
    page.getByRole("heading", { name: "Golden Leaf Manager", exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Evento");
  expect(writes).toEqual([]);
});

test("restores session and clears old prototype data", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("evento-demo-v2", "old-demo"),
  );
  await mockApi(page);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Hello, Test", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Contract test event/ }),
  ).toBeVisible();
  await captureDesign(page, "dashboard");
  expect(
    await page.evaluate(() => localStorage.getItem("evento-demo-v2")),
  ).toBeNull();
});
test("login uses password flow and displays validation errors", async ({
  page,
}) => {
  await mockApi(page, {
    session: false,
    respond: (p, m) =>
      p === "/auth/login"
        ? {
            status: 401,
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Invalid phone or password.",
              requestId: "login-test",
            },
          }
        : undefined,
  });
  await page.goto("/login");
  await page.getByLabel("Phone number").fill("9000000001");
  await page.getByLabel("Password", { exact: true }).fill("incorrect-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "The phone number or password doesn’t match. Check both and try again.",
  );
  await expect(page.locator("main").getByRole("alert")).not.toContainText(
    "login-test",
  );
  await expect(page.locator("main").getByRole("alert")).not.toContainText(
    "Reference:",
  );
  await expect(page.getByText("Or try the prototype as")).toHaveCount(0);
});
test("signup confirms pending status without inventing a session", async ({
  page,
}) => {
  let payload: any;
  await mockApi(page, {
    session: false,
    respond: (p, m, b) => {
      if (p === "/auth/temp-signups") {
        payload = b;
        return { status: 202, data: { status: "pending" } };
      }
    },
  });
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("New worker");
  await page.getByLabel("Phone number").fill("9888888888");
  await page
    .getByLabel("Choose a password", { exact: true })
    .fill("Long-enough-password");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(page.locator("main").getByRole("status").first()).toContainText(
    "request has been received",
  );
  expect(payload).toMatchObject({
    name: "New worker",
    password: "Long-enough-password",
  });
  await expect(page).toHaveURL(/\/signup$/);
});
test("password visibility and space guidance preserve the exact password", async ({
  page,
}) => {
  let submitted: { phone: string; password: string } | undefined;
  await mockApi(page, {
    session: false,
    respond: (path, method, body) => {
      if (path === "/auth/login") {
        submitted = body;
        return {
          status: 401,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Invalid credentials",
            requestId: "req-hidden",
          },
        };
      }
    },
  });
  await page.goto("/login");
  await page.getByLabel("Phone number").fill(" 90000 00001 ");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill(" example-password ");
  await expect(
    page.getByText("There’s a space at the start or end of your password.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue(" example-password ");
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Check both and try again.",
  );
  expect(submitted).toEqual({
    phone: "+919000000001",
    password: " example-password ",
  });
  await expect(page.locator("main").getByRole("alert")).not.toContainText(
    "req-hidden",
  );
});
test("an incomplete phone number gets helpful guidance before contacting the backend", async ({
  page,
}) => {
  let logins = 0;
  await mockApi(page, {
    session: false,
    respond: (path) => {
      if (path === "/auth/login") logins++;
    },
  });
  await page.goto("/login");
  await page.getByLabel("Phone number").fill("900000001");
  await page.getByLabel("Password", { exact: true }).fill("example-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Enter your 10-digit phone number",
  );
  expect(logins).toBe(0);
});
test("backend validation messages use form labels without schema jargon", async ({
  page,
}) => {
  await mockApi(page, {
    session: false,
    respond: (path) =>
      path === "/auth/temp-signups"
        ? {
            status: 422,
            error: {
              code: "VALIDATION_ERROR",
              message: "ZodError: schema mismatch",
              requestId: "req-schema",
              fields: {
                password: "Too small: expected string to have >=12 characters",
                phone: "Expected E.164",
              },
            },
          }
        : undefined,
  });
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("New worker");
  await page.getByLabel("Phone number").fill("9000000001");
  await page
    .getByLabel("Choose a password", { exact: true })
    .fill("example-password");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Password: Use a password between 12 and 128 characters.",
  );
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Phone number: Enter a 10-digit number",
  );
  await expect(page.locator("main").getByRole("alert")).not.toContainText(
    /Zod|schema|req-schema|E\.164|>=/,
  );
});
test("forced reset and pending accounts cannot reach operational pages", async ({
  page,
}) => {
  await mockApi(page, { user: { ...owner, mustChangePassword: true } });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(
    page.getByRole("heading", { name: "Change your password" }),
  ).toBeVisible();
});
test("booking creation strips blank fields, uses UTC, and sends idempotency", async ({
  page,
}) => {
  let saved: any;
  let key = "";
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/bookings" && m === "POST") {
        saved = b;
        return { status: 201, data: { ...booking, ...b } };
      }
    },
  });
  page.on("request", (req) => {
    if (req.url() === API + "/bookings" && req.method() === "POST")
      key = req.headers()["idempotency-key"];
  });
  await page.goto("/bookings/new");
  await page.getByLabel("Party name").fill("New integration booking");
  await page.getByRole("button", { name: "Save booking" }).click();
  await expect(page).toHaveURL(/\/bookings\/b$/);
  expect(saved.title).toBe("New integration booking");
  expect(saved.startAt).toMatch(/Z$/);
  expect(saved).not.toHaveProperty("customerName");
  expect(saved).not.toHaveProperty("mapUrl");
  expect(key).toBeTruthy();
});
test("tasks create, complete and reopen use server capabilities", async ({
  page,
}) => {
  let created = false;
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/bookings/b/tasks" && m === "GET")
        return {
          data: created
            ? [
                {
                  id: "task",
                  bookingId: "b",
                  workerId: "worker",
                  workerName: "Worker",
                  text: "Load chairs",
                  completedAt: null,
                },
              ]
            : [],
          nextCursor: null,
          progress: { completedCount: 0, totalCount: created ? 1 : 0 },
          readOnly: false,
        };
      if (p === "/bookings/b/tasks" && m === "POST") {
        expect(b).toEqual({ workerId: "worker", text: "Load chairs" });
        created = true;
        return { status: 201, data: { id: "task" } };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Team tasks", exact: true }).click();
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByRole("combobox", { name: "Worker", exact: true }).click();
  await page.getByRole("option", { name: "Worker", exact: true }).click();
  await page.getByLabel("Task instruction").fill("Load chairs");
  await captureDesign(page, "task-dialog");
  await page.getByRole("button", { name: "Assign task" }).click();
  await expect(page.getByText("Load chairs", { exact: true })).toBeVisible();
});
test("worker pages do not fetch staff, ledger, or full booking lists", async ({
  page,
}) => {
  const requested: string[] = [];
  await mockApi(page, {
    user: { ...owner, id: "worker", role: "worker", workerType: "temporary" },
    respond: (p, m) => {
      requested.push(p);
      if (p === "/me/today")
        return {
          data: {
            date: "2026-11-20",
            assignments: [
              {
                assignmentRoleName: "Crew",
                isLead: false,
                taskProgress: { completedCount: 0, totalCount: 0 },
                capabilities: caps,
                booking: {
                  ...booking,
                  title: "Event at Test Hall",
                  customerName: undefined,
                  customerPhone: undefined,
                },
              },
            ],
            openAttendance: null,
            checkInChoices: [],
            canCheckIn: true,
          },
        };
    },
  });
  await page.goto("/today");
  await expect(
    page.getByRole("link", { name: /Event at Test Hall/ }),
  ).toBeVisible();
  await expect(page.getByText("Private Customer")).toHaveCount(0);
  expect(requested).not.toContain("/staff");
  expect(requested).not.toContain("/bookings");
  expect(requested).not.toContain("/ledger/entries");
});
test("stock assets can be created and retired", async ({ page }) => {
  let asset: any = null;
  let retired = false;
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/infrastructure/assets" && m === "GET")
        return { data: asset && !retired ? [asset] : [], nextCursor: null };
      if (p === "/infrastructure/assets" && m === "POST") {
        asset = { id: "asset", ...b, active: true };
        return { status: 201, data: asset };
      }
      if (p === "/infrastructure/assets/asset" && m === "PATCH") {
        retired = !b.active;
        return { data: { ...asset, ...b } };
      }
    },
  });
  await page.goto("/stock");
  await page.getByRole("tab", { name: "Company assets" }).click();
  await page.getByRole("button", { name: "+ Add company asset" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Name", { exact: true }).fill("Sound system");
  await modal.getByLabel("Category", { exact: true }).fill("Audio");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sound system" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retire", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sound system" })).toHaveCount(
    0,
  );
});
test("expired session leaves protected content", async ({ page }) => {
  await mockApi(page, {
    respond: (p) =>
      p === "/stock/items"
        ? {
            status: 401,
            error: {
              code: "UNAUTHORIZED",
              message: "Session expired.",
              requestId: "expired",
            },
          }
        : undefined,
  });
  await page.goto("/stock");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Stock", exact: true }),
  ).toHaveCount(0);
});
test("guest gallery is usable without requesting staff identity", async ({
  page,
}) => {
  const requests: string[] = [];
  await mockApi(page, {
    session: false,
    respond: (p) => {
      requests.push(p);
      if (p === "/public/galleries/guest")
        return {
          data: { title: "Guest event", date: "2026-11-20", photos: [] },
        };
    },
  });
  await page.goto("/g/guest");
  await expect(
    page.getByRole("heading", { name: "Guest event" }),
  ).toBeVisible();
  expect(requests).not.toContain("/auth/session");
  await expect(page.getByText("Log out")).toHaveCount(0);
});
for (const legacy of [false, true]) {
  test(`booking shortages render ${legacy ? "previous staging quantities and holders" : "current contract quantities without holders"}`, async ({
    page,
  }) => {
    const current = {
      stockItemId: "chairs",
      name: "Chairs",
      requestedQuantity: 20,
      availableQuantity: 5,
      shortageQuantity: 15,
    } satisfies Shortage;
    const shortages = legacy
      ? [
          {
            stockItemId: "chairs",
            name: "Chairs",
            neededQty: 20,
            availableQty: 5,
            holders: [{ bookingId: "other", title: "Other event", qty: 15 }],
          },
        ]
      : [current];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await mockApi(page, {
      respond: (path) => {
        if (path === "/bookings/b")
          return {
            data: { ...detail, booking: { ...booking, status: "tentative" } },
          };
        if (path === "/bookings/b/confirm")
          return {
            status: 409,
            error: {
              code: "STOCK_CONFLICT",
              message: "Not enough stock.",
              requestId: "shortages",
              shortages,
            },
          };
      },
    });
    await page.goto("/bookings/b");
    await page
      .getByRole("button", { name: "Confirm booking", exact: true })
      .click();
    await expect(
      page.getByText("Chairs: need 20, 5 available · short 15", {
        exact: true,
      }),
    ).toBeVisible();
    if (legacy)
      await expect(
        page.getByText("Other event holds 15", { exact: true }),
      ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Confirm booking", exact: true }),
    ).toBeEnabled();
    expect(errors).toEqual([]);
  });
}
for (const outcome of ["success", "http failure", "network failure"] as const) {
  test(`private image ${outcome} uses a single credentialed fetch without a native fallback`, async ({
    page,
  }) => {
    await mockApi(page, {
      respond: (path) =>
        path === "/stock/items/item"
          ? {
              data: {
                id: "item",
                name: "Chairs",
                category: "Furniture",
                unit: "pcs",
                isSerialised: false,
                lowStockThreshold: 1,
                active: true,
                totalStock: 5,
                inRepair: 0,
                photos: [
                  { id: "photo", contentUrl: "/api/v1/photos/photo/content" },
                ],
              },
            }
          : undefined,
    });
    const requests: { url: string; type: string }[] = [];
    await page.route(API + "/photos/photo/content**", async (route) => {
      requests.push({
        url: route.request().url(),
        type: route.request().resourceType(),
      });
      if (outcome === "success")
        await route.fulfill({
          headers,
          contentType: "image/png",
          path: "public/golden-leaf-192.png",
        });
      else if (outcome === "http failure")
        await route.fulfill({
          status: 403,
          headers,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "FORBIDDEN",
              message: "Photo unavailable.",
              requestId: "photo",
            },
          }),
        });
      else await route.abort("failed");
    });
    await page.goto("/stock/item");
    if (outcome === "success") {
      const image = page.getByRole("img", { name: "Chairs", exact: true });
      await expect(image).toHaveAttribute("src", /^blob:/);
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBeGreaterThan(0);
    } else {
      await expect(
        page.getByText(
          "We couldn’t load this photo. Refresh the page to try again.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("img", { name: "Chairs", exact: true }),
      ).toHaveCount(0);
    }
    await captureDesign(page, `stock-photo-${outcome.replaceAll(" ", "-")}`);
    expect(requests).toEqual([
      { url: API + "/photos/photo/content", type: "fetch" },
    ]);
  });
}
test("network failures provide retry and empty results are clear", async ({
  page,
}) => {
  let failing = true;
  await mockApi(page, {
    respond: (p) =>
      p === "/stock/items"
        ? failing
          ? {
              status: 503,
              error: {
                code: "UNAVAILABLE",
                message: "Temporarily unavailable.",
                requestId: "retry",
              },
            }
          : { data: [], nextCursor: null }
        : undefined,
  });
  await page.goto("/stock");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Golden Leaf is having trouble right now. Please try again in a few minutes.",
  );
  await expect(page.locator("main").getByRole("alert")).not.toContainText(
    "Reference:",
  );
  await captureDesign(page, "network-error");
  failing = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("No stock items.")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("pending accounts see only the approval screen", async ({ page }) => {
  const paths: string[] = [];
  await mockApi(page, {
    user: {
      ...owner,
      role: "worker",
      workerType: "temporary",
      status: "pending",
    },
    respond: (p) => {
      paths.push(p);
    },
  });
  await page.goto("/today");
  await expect(page).toHaveURL(/\/pending$/);
  await expect(
    page.getByRole("heading", { name: "Approval pending" }),
  ).toBeVisible();
  expect(paths).not.toContain("/me/today");
});
test("return counts must balance before submission", async ({ page }) => {
  let posted = 0;
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/bookings/b")
        return {
          data: { ...detail, capabilities: { ...caps, canSubmitReturn: true } },
        };
      if (p === "/bookings/b/return-checklist" && m === "GET")
        return {
          data: {
            state: "open",
            allocations: [
              {
                id: "line",
                bookingId: "b",
                stockItemId: "item",
                itemName: "Chairs",
                qty: 2,
                unitIds: [],
                dispatchStatus: "dispatched",
              },
            ],
            checklist: null,
          },
        };
      if (p === "/bookings/b/return-checklist" && m === "POST") {
        posted++;
        expect(b.lines[0]).toMatchObject({
          allocationId: "line",
          returnedQty: 2,
          damagedQty: 0,
          missingQty: 0,
          evidencePhotoIds: [],
        });
        return {
          status: 201,
          data: { booking: { ...booking, status: "completed" } },
        };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Checklist" }).click();
  await page.getByLabel("Returned", { exact: true }).fill("1");
  await page
    .getByRole("checkbox", { name: "Confirm return of Chairs", exact: true })
    .check();
  await expect(
    page.getByRole("button", { name: "Submit return checklist", exact: true }),
  ).toBeDisabled();
  expect(posted).toBe(0);
  await page.getByLabel("Returned", { exact: true }).fill("2");
  await page
    .getByRole("checkbox", { name: "Confirm return of Chairs", exact: true })
    .check();
  await page.getByRole("button", { name: "Submit return checklist" }).click();
  await expect(
    page.getByRole("dialog", { name: "Submit checklist?" }),
  ).toBeVisible();
  expect(posted).toBe(0);
  await page
    .getByRole("button", { name: "Submit and release stock", exact: true })
    .click();
  await expect.poll(() => posted).toBe(1);
});
test("cash approval follows server capability and refreshes status", async ({
  page,
}) => {
  let approved = false;
  const cash = {
    id: "cash",
    bookingId: "b",
    bookingTitle: booking.title,
    workerId: "worker",
    workerName: "Worker",
    amountPaise: 10000,
    reason: "Supplies",
    status: "review",
    createdBy: "worker",
    createdAt: "2026-11-20T00:00:00Z",
    capabilities: {
      canPay: false,
      canReject: false,
      canSubmitSettlement: false,
      canApproveSettlement: true,
      canReopenSettlement: false,
    },
    settlement: {
      revision: 1,
      spentPaise: 7000,
      returnedPaise: 3000,
      receiptPhotoIds: [],
      receipts: [],
    },
  };
  await mockApi(page, {
    respond: (p, m) => {
      if (p === "/temp-expenses/summary")
        return {
          data: {
            scope: "all_months",
            pendingCount: 0,
            reviewCount: approved ? 0 : 1,
            awaitingSettlementPaise: 10000,
          },
        };
      if (p === "/temp-expenses")
        return {
          data: [{ ...cash, status: approved ? "settled" : "review" }],
          nextCursor: null,
        };
      if (p === "/temp-expenses/cash")
        return {
          data: {
            ...cash,
            status: approved ? "settled" : "review",
            capabilities: {
              ...cash.capabilities,
              canApproveSettlement: !approved,
              canReopenSettlement: approved,
            },
          },
        };
      if (p === "/temp-expenses/cash/settlement/approval") {
        approved = true;
        return {
          data: {
            cash: { ...cash, status: "settled" },
            entry: { id: "entry" },
          },
        };
      }
    },
  });
  await page.goto("/accounts");
  await page
    .getByRole("link", { name: "Open Temp expenses", exact: true })
    .click();
  await page.getByRole("button", { name: "Details & settlement" }).click();
  await page
    .getByRole("button", { name: "Approve settlement", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByText("Settled", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reopen settlement", exact: true }),
  ).toBeVisible();
});
test("private image upload follows intent, bytes, completion, then attachment", async ({
  page,
}) => {
  const sequence: string[] = [];
  let attached = false;
  const item = {
    id: "item",
    name: "Chairs",
    category: "Furniture",
    unit: "pcs",
    isSerialised: false,
    lowStockThreshold: 1,
    active: true,
    photos: [],
    totalStock: 5,
    inRepair: 0,
  };
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/stock/items/item") return { data: item };
      if (p === "/uploads") {
        sequence.push("intent");
        expect(b.purpose).toBe("stock");
        return {
          status: 201,
          data: {
            uploadId: "upload",
            method: "PUT",
            uploadUrl: "/api/v1/uploads/upload/binary",
            headers: { "Content-Type": "image/png" },
            expiresAt: "2099-01-01T00:00:00Z",
          },
        };
      }
      if (p === "/uploads/upload/binary") {
        sequence.push("binary");
        return { status: 204 };
      }
      if (p === "/uploads/upload/complete") {
        sequence.push("complete");
        return { data: { photoId: "photo", purpose: "stock", state: "ready" } };
      }
      if (p === "/stock/items/item/photos") {
        sequence.push("attach");
        expect(b.photoIds).toEqual(["photo"]);
        attached = true;
        return { data: { photos: [] } };
      }
    },
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await page.getByRole("tab", { name: "Photos", exact: true }).click();
  await page
    .getByLabel("Add image")
    .setInputFiles("public/golden-leaf-192.png");
  await page.getByRole("button", { name: "Add photos", exact: true }).click();
  await expect.poll(() => attached).toBe(true);
  expect(sequence).toEqual(["intent", "binary", "complete", "attach"]);
});
test("loading state is shown while screen data is pending", async ({
  page,
}) => {
  await mockApi(page);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => (release = resolve));
  await page.route(API + "/stock/items?**", async (route) => {
    await wait;
    await route.fulfill({
      headers,
      contentType: "application/json",
      body: JSON.stringify({ data: [], nextCursor: null }),
    });
  });
  await page.goto("/stock");
  await expect(page.locator("main").getByRole("status").first()).toContainText(
    "Loading",
  );
  release();
  await expect(page.getByText("No stock items.")).toBeVisible();
});
test("WhatsApp preview retains live material quantities and units", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          if (++attempts === 1)
            throw new Error("NotAllowedError: clipboard blocked");
        },
      },
    });
  });
  await mockApi(page, {
    respond: (p) => {
      if (p === "/bookings/b")
        return {
          data: {
            ...detail,
            allocations: [
              {
                id: "line",
                bookingId: "b",
                stockItemId: "chairs",
                itemName: "Chairs",
                qty: 73,
                unitIds: [],
                dispatchStatus: "pending",
              },
            ],
          },
        };
      if (p === "/stock/items/chairs")
        return {
          data: {
            id: "chairs",
            name: "Chairs",
            unit: "pcs",
            category: "Furniture",
            isSerialised: false,
            lowStockThreshold: 0,
            active: true,
            photos: [],
            totalStock: 100,
            inRepair: 0,
          },
        };
    },
  });
  await page.goto("/bookings/b");
  await page
    .getByRole("button", { name: "Share on WhatsApp", exact: true })
    .click();
  await expect(page.getByLabel("Message preview")).toHaveValue(
    /Chairs × 73 pcs/,
  );
  await expect(page.getByLabel("Message preview")).toHaveValue(
    /Status: Confirmed/,
  );
  await page.getByRole("button", { name: "Copy message", exact: true }).click();
  await expect(page.locator('[data-operation-feedback="error"]')).toContainText(
    "Copy the selected message instead.",
  );
  await expect(
    page.getByText("The message is selected. Copy it to paste into WhatsApp."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Copy message", exact: true }).click();
  await expect(
    page.locator('[data-operation-feedback="success"]'),
  ).toContainText("Message copied.");
});
test("attendance includes the final selected IST day", async ({ page }) => {
  let boundary = "";
  page.on("request", (req) => {
    if (
      req.url().startsWith(API + "/attendance?") &&
      !req.url().includes("openOnly")
    )
      boundary = new URL(req.url()).searchParams.get("to") || "";
  });
  await mockApi(page);
  await page.goto("/attendance");
  const lastDay = page
    .getByRole("group", { name: /Attendance dates/ })
    .getByRole("button")
    .last();
  const label = await lastDay.getAttribute("aria-label");
  const next = new Date(label!.split(",")[0] + " 00:00:00 GMT");
  next.setUTCDate(next.getUTCDate() + 1);
  await expect.poll(() => boundary).toBe(next.toISOString().slice(0, 10));
});
test("rental categorization uses its dedicated endpoint on completed rentals", async ({
  page,
}) => {
  let category = "audio";
  let updated = false;
  await mockApi(page, {
    respond: (p, m, b) => {
      if (p === "/bookings/b")
        return {
          data: {
            ...detail,
            booking: {
              ...booking,
              type: "rental",
              status: "completed",
              rentalCategory: category,
            },
          },
        };
      if (p === "/bookings/b/rental-category" && m === "PATCH") {
        category = b.rentalCategory;
        updated = true;
        return {
          data: { ...booking, type: "rental", rentalCategory: category },
        };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("combobox", { name: "Category", exact: true }).click();
  await page.getByRole("option", { name: "lighting", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => updated).toBe(true);
});
test("an unexpected page error gives recovery actions without a technical exception", async ({
  page,
}) => {
  await mockApi(page, {
    respond: (path) =>
      path === "/stock/items/item"
        ? {
            data: {
              id: "item",
              name: "Chairs",
              category: "Furniture",
              unit: "pcs",
              isSerialised: false,
              lowStockThreshold: 1,
              active: true,
              totalStock: 5,
              inRepair: 0,
              photos: null,
            },
          }
        : undefined,
  });
  await page.goto("/stock/item");
  await expect(
    page.getByRole("heading", {
      name: "We couldn’t open this page",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /TypeError|Cannot read|digest|stack trace/,
  );
  await page.getByRole("link", { name: "Go to home", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Hello, Test", exact: true }),
  ).toBeVisible();
});
test("an outdated page link offers a way back home", async ({ page }) => {
  await mockApi(page);
  await page.goto("/page-that-does-not-exist");
  await expect(
    page.getByRole("heading", {
      name: "We couldn’t find this page",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Go to home", exact: true }),
  ).toBeVisible();
});
test("new stock uses a clear starting quantity and never enables individual tracking", async ({
  page,
}) => {
  let saved: any;
  const item = {
    id: "simple-chairs",
    name: "Chairs",
    category: "Furniture",
    unit: "pcs",
    isSerialised: false,
    lowStockThreshold: 0,
    active: true,
    totalStock: 50,
    inRepair: 0,
    photos: [],
  };
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items" && method === "POST") {
        saved = body;
        return { status: 201, data: item };
      }
      if (path === "/stock/items" && method === "GET")
        return { data: saved ? [item] : [], nextCursor: null };
      if (path === "/stock/items/simple-chairs") return { data: item };
    },
  });
  await page.goto("/stock");
  await page.getByRole("button", { name: "+ Add item", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await expect(dialog.locator('input[name="unit"]')).toHaveValue("pcs");
  await expect(dialog.locator('input[name="unit"]')).toBeHidden();
  await dialog.getByLabel("Item name", { exact: true }).fill("Chairs");
  await dialog.getByLabel("Category", { exact: true }).fill("Furniture");
  await dialog.getByLabel("Starting quantity").fill("50");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(() => saved)
    .toMatchObject({ unit: "pcs", openingQty: 50, isSerialised: false });
  await page.getByRole("link", { name: /Chairs.*Furniture/ }).click();
  await expect(
    page.getByText("Total 50 · In repair 0", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Serialized units", { exact: true })).toHaveCount(
    0,
  );
});
test("existing individually tracked stock stays visible without unit management or unsafe quantity edits", async ({
  page,
}) => {
  const paths: string[] = [];
  await mockApi(page, {
    respond: (path) => {
      paths.push(path);
      if (path === "/stock/items/legacy")
        return {
          data: {
            id: "legacy",
            name: "Existing chairs",
            category: "Furniture",
            unit: "pcs",
            isSerialised: true,
            lowStockThreshold: 0,
            active: true,
            totalStock: 0,
            inRepair: 0,
            photos: [],
          },
        };
    },
  });
  await page.goto("/stock/legacy");
  await expect(
    page.getByRole("heading", { name: "Existing chairs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Quantity updates aren’t available for this existing item.",
      { exact: false },
    ),
  ).toBeVisible();
  await expect(page.getByText("Serialized units", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Add unit", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Quantity (signed for adjustment)")).toHaveCount(
    0,
  );
  expect(paths).not.toContain("/stock/items/legacy/units");
});

test("stock quantity changes from 3 to 6 through a single audited movement with lasting feedback", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 3 };
  const writes: any[] = [];
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") return { data: item };
      if (path === "/stock/items/item/movements" && method === "POST") {
        writes.push(body);
        item.totalStock += body.qtyDelta;
        return { status: 201, data: { id: "adjustment", ...body } };
      }
    },
  });
  await page.route(API + "/stock/items/item/movements", async (route) => {
    if (route.request().method() === "POST") await wait;
    await route.fallback();
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit stock" });
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("6");
  await dialog
    .getByLabel("Quantity change note (optional)")
    .fill("Physical stock count corrected");
  await captureDesign(page, "stock-quantity-form");
  const save = dialog.getByRole("button", {
    name: "Save stock",
    exact: true,
  });
  await save.click();
  await expect(save).toBeDisabled();
  await dialog
    .locator("form:visible")
    .evaluate((form) =>
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      ),
    );
  release();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([
    { reason: "adjust", qtyDelta: 3, note: "Physical stock count corrected" },
  ]);
  await expect(
    page.getByText("Total 6 · In repair 0", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Stock changes saved.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-operation-feedback="success"]')).toHaveCount(
    0,
    { timeout: 4000 },
  );
  await expect(
    page.getByText("Stock changes saved.", { exact: true }),
  ).toBeVisible();
  expect(item.unit).toBe("pcs");
  await page.reload();
  await expect(
    page.getByText("Total 6 · In repair 0", { exact: true }),
  ).toBeVisible();
  await captureDesign(page, "stock-quantity-saved");
});

test("stock repairs are managed inside Edit stock without detail-page edit controls", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 6, inRepair: 2 };
  const movements: any[] = [];
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") return { data: item };
      if (path === "/stock/items/item/movements" && method === "POST") {
        movements.push(body);
        item.inRepair -= body.qty;
        return { status: 201, data: { id: "repair", ...body } };
      }
    },
  });
  await page.goto("/stock/item");
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit stock" });
  await dialog.getByRole("tab", { name: "Repairs", exact: true }).click();
  await dialog.getByLabel("Repair quantity").fill("1");
  await dialog.getByLabel("Note", { exact: true }).fill("Repair completed");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(() => movements)
    .toEqual([{ reason: "repaired", qty: 1, note: "Repair completed" }]);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByText("Total 6 · In repair 1", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
});

test("one stock editor saves details, price and quantity and retries only unfinished changes", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 3 };
  let price = 10000;
  let rejectQuantity = true;
  const writes: { path: string; body: any }[] = [];
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/auth/session")
        return { data: { user: owner, features: { invoicingV1: true } } };
      if (path === "/stock/items/item") {
        if (method === "PATCH") {
          writes.push({ path, body });
          Object.assign(item, body);
        }
        return { data: item };
      }
      if (path === "/pricing/stock-items/item") {
        if (method === "PATCH") {
          writes.push({ path, body });
          price = body.unitPricePaise;
        }
        return {
          data: {
            stockItemId: "item",
            unitPricePaise: price,
            revision: "rate-1",
          },
        };
      }
      if (path === "/stock/items/item/movements" && method === "POST") {
        writes.push({ path, body });
        if (rejectQuantity)
          return {
            status: 503,
            error: { code: "UNAVAILABLE", message: "Try again" },
          };
        item.totalStock += body.qtyDelta;
        return { status: 201, data: { id: "adjustment", ...body } };
      }
    },
  });
  await page.goto("/stock/item");
  await expect(
    page.getByRole("button", { name: "Edit stock", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", {
      name: /Change quantity|stock price|Retire item|Add photos|Remove/,
    }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit stock" });
  await dialog.getByLabel("Item name", { exact: true }).fill("Waste stand");
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("6");
  await dialog.getByLabel("Price per piece (₹)").fill("125");
  await dialog.getByRole("tab", { name: "Photos", exact: true }).click();
  await dialog.getByRole("tab", { name: "Details", exact: true }).click();
  await expect(dialog.getByLabel("Item name", { exact: true })).toHaveValue(
    "Waste stand",
  );
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(
    dialog.getByText(/Price saved\. Any remaining changes/),
  ).toBeVisible();
  expect(item.name).toBe("Waste stand");
  expect(item.totalStock).toBe(3);
  expect(price).toBe(12500);
  rejectQuantity = false;
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes.filter((w) => w.path === "/stock/items/item")).toHaveLength(1);
  expect(
    writes.filter((w) => w.path === "/pricing/stock-items/item"),
  ).toHaveLength(1);
  expect(
    writes.filter((w) => w.path.endsWith("/movements")).map((w) => w.body),
  ).toEqual([
    {
      reason: "adjust",
      qtyDelta: 3,
      note: "Stock total corrected from 3 to 6.",
    },
    {
      reason: "adjust",
      qtyDelta: 3,
      note: "Stock total corrected from 3 to 6.",
    },
  ]);
  await expect(
    page.getByRole("heading", { name: "Waste stand", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Total 6 · In repair 0", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("₹125 per piece · once per booking", { exact: true }),
  ).toBeVisible();
});

test("stock quantity saves with the current unit and supports optional unit changes", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 3, unit: "6 pcs" };
  const writes: any[] = [];
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") {
        if (method === "PATCH") {
          writes.push(body);
          Object.assign(item, body);
        }
        return { data: item };
      }
      if (path === "/stock/items/item/movements" && method === "POST") {
        item.totalStock += body.qtyDelta;
        return { status: 201, data: { id: "adjustment", ...body } };
      }
    },
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit stock" });
  await expect(dialog.locator('input[name="unit"]')).toBeHidden();
  await expect(dialog.getByText("Unit: pcs", { exact: true })).toBeVisible();
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("6");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([{ unit: "pcs" }]);
  expect(item.totalStock).toBe(6);
  await expect(
    page.getByText("Total 6 · In repair 0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await dialog.getByText("Change unit (optional)", { exact: true }).click();
  await dialog.getByRole("textbox", { name: /^Unit / }).fill("sets");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(item.unit).toBe("sets");
  expect(item.totalStock).toBe(6);
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await dialog.getByText("Change unit (optional)", { exact: true }).click();
  await dialog.getByRole("textbox", { name: /^Unit / }).fill("");
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("8");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(item.unit).toBe("sets");
  expect(item.totalStock).toBe(8);
});

test("stock quantity failures preserve entered values and explain repair underflow", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 3, inRepair: 2 };
  let writes = 0;
  await mockApi(page, {
    respond: (path, method) => {
      if (path === "/stock/items/item") return { data: item };
      if (path === "/stock/items/item/movements" && method === "POST") {
        writes++;
        return {
          status: 409,
          error: {
            code: "STOCK_UNDERFLOW",
            message: "Not enough stock for this adjustment.",
            requestId: "stock-test",
          },
        };
      }
    },
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("1");
  await dialog
    .getByLabel("Quantity change note (optional)")
    .fill("Physical count");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "cannot be less than the quantity in repair",
  );
  expect(writes).toBe(0);
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("2");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText(
    "This can’t be changed right now",
  );
  await expect(
    dialog.getByRole("spinbutton", { name: /^Total quantity/ }),
  ).toHaveValue("2");
  await expect(
    dialog.getByRole("button", { name: "Save stock", exact: true }),
  ).toBeEnabled();
  expect(writes).toBe(1);
  await expect(
    page.getByText("Total 3 · In repair 2", { exact: true }),
  ).toBeVisible();
});

test("stock quantity refresh failure keeps the form and supports a successful retry", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 3 };
  let failRead = false;
  let writes = 0;
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item")
        return failRead
          ? {
              status: 503,
              error: {
                code: "UNAVAILABLE",
                message: "Temporarily unavailable",
              },
            }
          : { data: item };
      if (path === "/stock/items/item/movements" && method === "POST") {
        writes++;
        item.totalStock += body.qtyDelta;
        return { status: 201, data: { id: "adjustment", ...body } };
      }
    },
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("6");
  await dialog
    .getByLabel("Quantity change note (optional)")
    .fill("Physical count");
  failRead = true;
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Golden Leaf is having trouble",
  );
  await expect(
    dialog.getByRole("spinbutton", { name: /^Total quantity/ }),
  ).toHaveValue("6");
  await expect(
    dialog.getByLabel("Quantity change note (optional)"),
  ).toHaveValue("Physical count");
  expect(writes).toBe(0);
  failRead = false;
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Total 6 · In repair 0", { exact: true }),
  ).toBeVisible();
  expect(writes).toBe(1);
});

test("stock quantity reduction sends a signed delta and refuses a stale count", async ({
  page,
}) => {
  const item = { ...feedbackItem(), totalStock: 6 };
  const writes: any[] = [];
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") return { data: item };
      if (path === "/stock/items/item/movements" && method === "POST") {
        writes.push(body);
        item.totalStock += body.qtyDelta;
        return { status: 201, data: { id: "adjustment", ...body } };
      }
    },
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("3");
  await dialog
    .getByLabel("Quantity change note (optional)")
    .fill("Correct count");
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes[0].qtyDelta).toBe(-3);
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await dialog.getByRole("spinbutton", { name: /^Total quantity/ }).fill("6");
  await dialog
    .getByLabel("Quantity change note (optional)")
    .fill("Later count");
  item.totalStock = 4;
  await dialog.getByRole("button", { name: "Save stock", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Stock changed while you were editing",
  );
  expect(writes).toHaveLength(1);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByText("Total 4 · In repair 0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await expect(
    dialog.getByRole("spinbutton", { name: /^Total quantity/ }),
  ).toHaveValue("4");
});
test("booking allocation offers quantity stock and hides individual-unit choices", async ({
  page,
}) => {
  let saved: any;
  const quantity = {
    id: "quantity",
    name: "Simple chairs",
    category: "Furniture",
    unit: "pcs",
    isSerialised: false,
    lowStockThreshold: 0,
    active: true,
    totalStock: 50,
    inRepair: 0,
    photos: [],
  };
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items")
        return {
          data: [
            quantity,
            {
              ...quantity,
              id: "legacy",
              name: "Legacy individual item",
              isSerialised: true,
            },
          ],
          nextCursor: null,
        };
      if (path === "/stock/availability")
        return {
          data: [
            {
              stockItemId: "quantity",
              availableQty: 50,
              inRepair: 0,
              holders: [],
              freeUnits: [],
            },
          ],
          nextCursor: null,
        };
      if (path === "/bookings/b/items/quantity" && method === "PUT") {
        saved = body;
        return { data: {} };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Stock", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Add or update item", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "Stock item", exact: true })
    .click();
  await expect(
    page.getByRole("option", { name: "Legacy individual item", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("option", { name: "Simple chairs", exact: true })
    .click();
  await dialog.getByLabel("Quantity", { exact: true }).fill("3");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "Save allocation", exact: true })
    .click();
  await expect.poll(() => saved).toEqual({ qty: 3 });
});
test("existing individual stock can be returned in full without exposing item identifiers", async ({
  page,
}) => {
  let saved: any;
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/bookings/b")
        return {
          data: { ...detail, capabilities: { ...caps, canSubmitReturn: true } },
        };
      if (path === "/bookings/b/return-checklist" && method === "GET")
        return {
          data: {
            state: "open",
            checklist: null,
            allocations: [
              {
                id: "line",
                bookingId: "b",
                stockItemId: "legacy",
                itemName: "Existing chairs",
                qty: 2,
                unitIds: ["hidden-chair-1", "hidden-chair-2"],
                dispatchStatus: "dispatched",
              },
            ],
          },
        };
      if (path === "/bookings/b/return-checklist" && method === "POST") {
        saved = body;
        return {
          status: 201,
          data: { booking: { ...booking, status: "completed" } },
        };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Checklist", exact: true }).click();
  await expect(page.getByLabel("Returned", { exact: true })).toHaveValue("2");
  await expect(page.getByLabel("Returned", { exact: true })).not.toBeEditable();
  await expect(page.getByLabel("Damaged", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Missing", { exact: true })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("hidden-chair-");
  await page
    .getByRole("checkbox", {
      name: "Confirm return of Existing chairs",
      exact: true,
    })
    .check();
  await page
    .getByRole("button", { name: "Submit return checklist", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Submit and release stock", exact: true })
    .click();
  await expect
    .poll(() => saved?.lines[0])
    .toMatchObject({
      returnedQty: 2,
      damagedQty: 0,
      missingQty: 0,
      damagedUnitIds: [],
      missingUnitIds: [],
    });
});
const feedbackItem = () => ({
  id: "item",
  name: "Chairs",
  category: "Furniture",
  unit: "pcs",
  isSerialised: false,
  lowStockThreshold: 0,
  active: true,
  totalStock: 50,
  inRepair: 0,
  photos: [],
});

test("an action spins until acknowledged and shows one success banner for two seconds", async ({
  page,
}) => {
  const item = feedbackItem();
  let writes = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") {
        if (method === "PATCH") item.active = body.active;
        return { data: item };
      }
    },
  });
  await page.route(API + "/stock/items/item", async (route) => {
    if (route.request().method() === "PATCH") {
      writes++;
      await wait;
    }
    await route.fallback();
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await page.getByLabel("Stock status").click();
  await page.getByRole("option", { name: "Retired", exact: true }).click();
  const button = page.getByRole("button", { name: "Save stock", exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toBeDisabled();
  await expect(button.locator("[data-loading-indicator]")).toBeVisible();
  await expect(page.locator("[data-operation-feedback]")).toHaveCount(0);
  expect(writes).toBe(1);
  release();
  const banner = page.locator('[data-operation-feedback="success"]');
  await expect(banner).toHaveCount(1);
  await expect(banner).toHaveText("Changes saved.");
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  const shownAt = Date.now();
  await expect(banner).toHaveCount(0, { timeout: 3500 });
  expect(Date.now() - shownAt).toBeGreaterThan(1500);
});

test("a form blocks repeat submissions and its single banner survives closing the dialog", async ({
  page,
}) => {
  const item = feedbackItem();
  let saved: any;
  let writes = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items" && method === "POST") {
        saved = body;
        return { status: 201, data: item };
      }
      if (path === "/stock/items" && method === "GET")
        return { data: saved ? [item] : [], nextCursor: null };
    },
  });
  await page.route(API + "/stock/items", async (route) => {
    if (route.request().method() === "POST") {
      writes++;
      await wait;
    }
    await route.fallback();
  });
  await page.goto("/stock");
  await page.getByRole("button", { name: "+ Add item", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Item name", { exact: true }).fill("Chairs");
  await dialog.getByLabel("Category", { exact: true }).fill("Furniture");
  await dialog.getByLabel("Starting quantity").fill("50");
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(save).toHaveAttribute("aria-busy", "true");
  await expect(save.locator("[data-loading-indicator]")).toBeVisible();
  await expect(dialog.getByLabel("Item name", { exact: true })).toBeDisabled();
  await dialog.locator("form").evaluate((form) => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
  expect(writes).toBe(1);
  await expect(page.locator("[data-operation-feedback]")).toHaveCount(0);
  release();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-operation-feedback="success"]')).toHaveCount(
    1,
  );
  await expect(page.locator('[data-operation-feedback="success"]')).toHaveText(
    "Changes saved.",
  );
  expect(saved).toMatchObject({ name: "Chairs", openingQty: 50 });
});

test("failed actions show a temporary failure banner and keep helpful inline errors", async ({
  page,
}) => {
  await mockApi(page, {
    respond: (path, method) =>
      path === "/stock/items/item"
        ? method === "PATCH"
          ? {
              status: 500,
              error: {
                code: "D1_ERROR",
                message: "SQLITE_CONSTRAINT: internal",
                requestId: "req-private",
              },
            }
          : { data: feedbackItem() }
        : undefined,
  });
  await page.goto("/stock/item");
  await page.getByRole("button", { name: "Edit stock", exact: true }).click();
  await page.getByLabel("Stock status").click();
  await page.getByRole("option", { name: "Retired", exact: true }).click();
  const button = page.getByRole("button", { name: "Save stock", exact: true });
  await button.click();
  const banner = page.locator('[data-operation-feedback="error"]');
  await expect(banner).toHaveCount(1);
  await expect(banner).toContainText(
    "Golden Leaf is having trouble right now.",
  );
  await expect(banner).not.toContainText(/SQLITE|D1_ERROR|req-private/);
  await expect(page.locator('[data-operation-feedback="success"]')).toHaveCount(
    0,
  );
  await expect(button).toBeEnabled();
  await expect(banner).toHaveCount(0, { timeout: 3500 });
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Please try again in a few minutes.",
  );
});

test("a failed status refresh reports failure even when the query promise resolves", async ({
  page,
}) => {
  let fail = false;
  await mockApi(page, {
    user: { ...owner, status: "pending" },
    respond: (path) => {
      if (path === "/auth/session" && fail)
        return {
          status: 503,
          error: {
            code: "UNAVAILABLE",
            message: "Backend unavailable",
            requestId: "req-refresh",
          },
        };
    },
  });
  await page.goto("/pending");
  await expect(
    page.getByRole("heading", { name: "Approval pending", exact: true }),
  ).toBeVisible();
  fail = true;
  await page
    .getByRole("button", { name: "Check approval", exact: true })
    .click();
  await expect(page.locator('[data-operation-feedback="error"]')).toContainText(
    "Golden Leaf is having trouble right now.",
  );
  await expect(page.locator('[data-operation-feedback="success"]')).toHaveCount(
    0,
  );
});

test("native form validation creates one failure banner without sending a request", async ({
  page,
}) => {
  let logins = 0;
  await mockApi(page, {
    session: false,
    respond: (path) => {
      if (path === "/auth/login") logins++;
    },
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator('[data-operation-feedback="error"]')).toHaveCount(
    1,
  );
  await expect(page.locator('[data-operation-feedback="error"]')).toHaveText(
    "Please check the highlighted fields and try again.",
  );
  expect(logins).toBe(0);
});

test("login and logout result banners survive navigation and session cache resets", async ({
  page,
}) => {
  await mockApi(page, { session: false });
  await page.goto("/login");
  await page.getByLabel("Phone number").fill("9000000001");
  await page.getByLabel("Password", { exact: true }).fill("example-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page
      .locator('[data-operation-feedback="success"]')
      .filter({ hasText: "You’re logged in." }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page
      .locator('[data-operation-feedback="success"]')
      .filter({ hasText: "You’re logged out." }),
  ).toHaveCount(1);
});

test("themed dropdowns support pointer selection, keyboard cancellation and outside dismissal", async ({
  page,
}) => {
  const filters: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/v1/stock/items")
      filters.push(url.searchParams.get("active") || "");
  });
  await mockApi(page);
  await page.goto("/stock");
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toContainText("Active");
  await status.click();
  await expect(status).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("option", { name: "Active", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.getByRole("option", { name: "Inactive", exact: true }).click();
  await expect(status).toContainText("Inactive");
  await expect.poll(() => filters.includes("false")).toBe(true);
  await status.press("ArrowDown");
  await status.press("Home");
  await status.press("Escape");
  await expect(status).toContainText("Inactive");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await status.press("ArrowDown");
  await status.press("Home");
  await status.press("Enter");
  await expect(status).toContainText("Active");
  await status.click();
  await page.getByRole("heading", { name: "Stock", exact: true }).click();
  await expect(status).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("select:visible")).toHaveCount(0);
});

test("required custom dropdowns validate, type ahead, and submit their chosen value", async ({
  page,
}) => {
  let posted: any;
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/staff")
        return {
          data: [
            {
              ...owner,
              id: "worker",
              name: "Worker",
              role: "worker",
              workerType: "permanent",
            },
          ],
          nextCursor: null,
        };
      if (path === "/assignment-roles")
        return {
          data: [{ id: "r", name: "Crew", active: true }],
          nextCursor: null,
        };
      if (path === "/bookings/b/staff/worker" && method === "PUT") {
        posted = body;
        return { status: 201, data: { id: "task" } };
      }
    },
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Staff", exact: true }).click();
  await page.getByRole("button", { name: "+ Assign", exact: true }).click();
  await page
    .getByRole("button", { name: "Assign or update staff", exact: true })
    .click();
  const worker = page.getByRole("combobox", {
    name: "Staff member",
    exact: true,
  });
  await expect(worker).toHaveAttribute("aria-invalid", "true");
  await expect(worker).toBeFocused();
  await expect(
    page.getByText("Choose an option to continue.").first(),
  ).toBeVisible();
  expect(posted).toBeUndefined();
  await worker.press("ArrowDown");
  await expect(
    page.getByRole("option", { name: "Choose…", exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await worker.press("w");
  await worker.press("Tab");
  await expect(worker).toContainText("Worker");
  await expect(
    page.getByRole("combobox", { name: "Assignment role", exact: true }),
  ).toBeFocused();
  await expect(worker).not.toHaveAttribute("aria-invalid", "true");
  const role = page.getByRole("combobox", {
    name: "Assignment role",
    exact: true,
  });
  await role.press("ArrowDown");
  await role.press("c");
  await role.press("Tab");
  await page
    .getByRole("button", { name: "Assign or update staff", exact: true })
    .click();
  await expect
    .poll(() => posted)
    .toEqual({ assignmentRoleId: "r", isLead: false });
  expect(errors.filter((error) => error.includes("not focusable"))).toEqual([]);
});

test("uncontrolled dropdowns reset, preserve form data and disable with their form", async ({
  page,
}) => {
  let posted: any;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    respond: (path, method, body) => {
      if (path === "/stock/items/item") return { data: feedbackItem() };
      if (path === "/stock/items/item/movements" && method === "POST") {
        posted = body;
        return { status: 201, data: {} };
      }
    },
  });
  await page.route(API + "/stock/items/item/movements", async (route) => {
    if (route.request().method() === "POST") await wait;
    await route.fallback();
  });
  await page.goto("/stock/item");
  const action = page.getByRole("combobox", { name: "Action", exact: true });
  await expect(action).toContainText("Adjust stock");
  await action.click();
  await page
    .getByRole("option", { name: "Mark repaired", exact: true })
    .click();
  await expect(action).toContainText("Mark repaired");
  await page
    .locator("form")
    .filter({ has: action })
    .evaluate((form: HTMLFormElement) => form.reset());
  await expect(action).toContainText("Adjust stock");
  await action.click();
  await page
    .getByRole("option", { name: "Mark repaired", exact: true })
    .click();
  await page.getByLabel("Quantity (signed for adjustment)").fill("2");
  await page.getByLabel("Note", { exact: true }).fill("Repaired two chairs");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(action).toBeDisabled();
  release();
  await expect
    .poll(() => posted)
    .toEqual({ reason: "repaired", qty: 2, note: "Repaired two chairs" });
  await expect(action).toBeEnabled();
});

test("dropdown menus fit inside the viewport and Escape closes the menu before its dialog", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/staff");
  await page.getByRole("button", { name: "+ Add user", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add user", exact: true });
  const account = dialog.getByRole("combobox", {
    name: "Account type",
    exact: true,
  });
  await account.click();
  const menu = page.getByRole("listbox");
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
  await captureDesign(page, "dropdown-dialog");
  await account.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(account).toBeFocused();
  await account.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("a dropdown updates when options arrive and scrolls long lists to the active choice", async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    respond: (path) => {
      if (path === "/stock/items")
        return {
          data: Array.from({ length: 60 }, (_, index) => ({
            ...feedbackItem(),
            id: `stock-${index}`,
            name: `Chair group ${String(index + 1).padStart(2, "0")}`,
          })),
          nextCursor: null,
        };
      if (path === "/stock/availability")
        return {
          data: [{ availableQty: 50, inRepair: 0, holders: [], freeUnits: [] }],
          nextCursor: null,
        };
    },
  });
  await page.route(API + "/stock/items?**", async (route) => {
    await wait;
    await route.fallback();
  });
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Stock", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Add or update item", exact: true })
    .click();
  const picker = page.getByRole("combobox", {
    name: "Stock item",
    exact: true,
  });
  await picker.click();
  release();
  await expect(
    page.getByRole("option", { name: "Chair group 60", exact: true }),
  ).toBeAttached();
  await picker.press("End");
  const last = page.getByRole("option", {
    name: "Chair group 60",
    exact: true,
  });
  await expect(last).toBeInViewport();
  await picker.press("Enter");
  await expect(picker).toContainText("Chair group 60");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("restored navigation exposes every company tool without a scrolling mobile bar", async ({
  page,
  isMobile,
}) => {
  await mockApi(page);
  await page.goto("/more");
  await expect(
    page.getByRole("heading", { name: "More", exact: true }),
  ).toBeVisible();
  const sections = page.getByRole("navigation", { name: "More sections" });
  for (const name of [
    "Staff",
    "Stock",
    "Attendance",
    "Infrastructure",
    "Galleries",
    "Reports",
    "Settings",
  ]) {
    await expect(
      sections.getByRole("link", { name: new RegExp(name) }),
    ).toBeVisible();
  }
  if (isMobile) {
    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(nav.getByRole("link")).toHaveCount(5);
    await expect(
      nav.getByRole("link", { name: "More", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      await nav.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  await sections.getByRole("link", { name: /Infrastructure/ }).click();
  await expect(
    page.getByRole("heading", { name: "Infrastructure", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Vehicles", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Company assets", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add vehicle", exact: true }),
  ).toBeVisible();
});

test("accounts redesign keeps chart, categories, summaries and month-aware drill-downs", async ({
  page,
}) => {
  const queries: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/accounts/")) queries.push(r.url());
  });
  await mockApi(page, {
    respond: (path) => {
      if (path === "/accounts/bookings")
        return {
          data: [
            {
              booking,
              incomePaise: 250000,
              expensePaise: 50000,
              netPaise: 200000,
              eventAdvancePaise: 10000,
              damagePaymentPaise: 0,
            },
          ],
          nextCursor: null,
        };
    },
  });
  await page.goto("/accounts?month=2026-10");
  await expect(
    page.getByRole("combobox", { name: "Dashboard month" }),
  ).toContainText("Oct 2026");
  for (const title of [
    "Income and expenses by month",
    "Ledger categories",
    "Event totals",
    "Rental totals",
    "Salary totals",
    "Temporary worker payouts",
    "Open Temp expenses",
    "Ledger",
  ])
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  await captureDesign(page, "accounts");
  await page.getByRole("button", { name: "Show table", exact: true }).click();
  await expect(
    page.getByRole("columnheader", { name: "Net", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open Events", exact: true }).click();
  await expect(page).toHaveURL(/\/accounts\/events\?month=2026-10$/);
  await expect(
    page.getByRole("heading", { name: "Event accounts", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: booking.title, exact: true }),
  ).toBeVisible();
  expect(queries.some((url) => url.includes("month=2026-10"))).toBe(true);
  await page
    .locator("main")
    .getByRole("link", { name: "Accounts", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Dashboard month" }),
  ).toContainText("Oct 2026");
});

test("booking calendar counts every selected-day booking across IST boundaries", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-25T06:00:00Z") });
  const bookings = [
    {
      ...booking,
      id: "lunch",
      title: "Wedding lunch",
      startAt: "2026-11-25T06:00:00Z",
      endAt: "2026-11-25T12:00:00Z",
    },
    {
      ...booking,
      id: "rental",
      type: "rental",
      title: "Chair rental",
      startAt: "2026-11-25T12:00:00Z",
      endAt: "2026-11-26T12:00:00Z",
    },
    {
      ...booking,
      id: "overnight",
      title: "Overnight setup",
      startAt: "2026-11-24T18:00:00Z",
      endAt: "2026-11-25T18:30:00Z",
    },
    {
      ...booking,
      id: "cancelled",
      status: "cancelled",
      title: "Cancelled party",
      startAt: "2026-11-25T06:00:00Z",
      endAt: "2026-11-25T12:00:00Z",
    },
  ];
  await mockApi(page, {
    respond: (path) =>
      path === "/calendar"
        ? {
            data: {
              bookings,
              approvedLeave: [
                {
                  userId: "crew",
                  name: "Crew leave",
                  fromDate: "2026-11-25",
                  toDate: "2026-11-26",
                },
              ],
            },
          }
        : undefined,
  });
  await page.goto("/calendar");
  const dates = page.getByRole("group", { name: "Booking dates for Nov 2026" });
  await expect(dates.getByRole("button")).toHaveCount(35);
  const selected = dates.getByRole("button", {
    name: "Wed 25 Nov 2026, 3 bookings, approved leave",
    exact: true,
  });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toContainText("3");
  const list = page.getByRole("list", { name: "Bookings on selected date" });
  await expect(list.getByRole("link")).toHaveCount(3);
  await expect(list.getByRole("link").first()).toContainText("Overnight setup");
  await expect(page.getByText("Cancelled party")).toHaveCount(0);
  await expect(page.getByText("Crew leave", { exact: true })).toBeVisible();
  await captureDesign(page, "calendar");
  // The midnight end belongs only to the preceding IST day, even without milliseconds.
  await dates
    .getByRole("button", {
      name: "Thu 26 Nov 2026, 1 booking, approved leave",
      exact: true,
    })
    .press("Enter");
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list.getByRole("link")).toHaveAttribute(
    "href",
    "/bookings/rental?calendarDate=2026-11-26",
  );
  await expect(
    page.getByRole("link", { name: "Add booking", exact: true }),
  ).toHaveAttribute("href", "/bookings/new?date=2026-11-26");
  await dates
    .getByRole("button", { name: "Fri 27 Nov 2026, 0 bookings", exact: true })
    .click();
  await expect(list).toHaveCount(0);
  await expect(
    page.getByText("No bookings or approved leave.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Crew leave", { exact: true })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("booking month navigation requests the entire visible grid and selects dates without creating", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-25T06:00:00Z") });
  const ranges: URLSearchParams[] = [];
  page.on("request", (req) => {
    if (req.url().startsWith(API + "/calendar?"))
      ranges.push(new URL(req.url()).searchParams);
  });
  await mockApi(page);
  await page.goto("/calendar");
  await expect(
    page.getByRole("group", { name: "Booking dates for Nov 2026" }),
  ).toBeVisible();
  expect(
    ranges.some(
      (r) => r.get("from") === "2026-11-01" && r.get("to") === "2026-12-05",
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Next month", exact: true }).click();
  await expect(
    page.getByRole("group", { name: "Booking dates for Dec 2026" }),
  ).toBeVisible();
  expect(
    ranges.some(
      (r) => r.get("from") === "2026-11-29" && r.get("to") === "2027-01-02",
    ),
  ).toBe(true);
  await expect(
    page.getByRole("button", {
      name: "Tue 1 Dec 2026, 0 bookings",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Sat 2 Jan 2027, 0 bookings", exact: true })
    .click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(
    page.getByRole("group", { name: "Booking dates for Jan 2027" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "+ New booking", exact: true }),
  ).toHaveAttribute("href", "/bookings/new?date=2027-01-02");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Wed 25 Nov 2026, 0 bookings",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Jump to date", { exact: true }).fill("2028-02-29");
  const leapDates = page.getByRole("group", {
    name: "Booking dates for Feb 2028",
  });
  await expect(leapDates.getByRole("button")).toHaveCount(35);
  await expect(
    leapDates.getByRole("button", {
      name: "Tue 29 Feb 2028, 0 bookings",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("attendance redesign preserves overnight shifts, date navigation and correction actions", async ({
  page,
}) => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const previous = new Date(`${today}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  const row = {
    id: "overnight",
    userId: "night-worker",
    name: "Night crew",
    checkInAt: `${previous.toISOString().slice(0, 10)}T18:00:00Z`,
    checkOutAt: null,
  };
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/attendance?")) requests.push(r.url());
  });
  await mockApi(page, {
    respond: (path) =>
      path === "/attendance" ? { data: [row], nextCursor: null } : undefined,
  });
  await page.goto("/attendance");
  await expect(page.getByRole("heading", { name: "Active now" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Attendance history", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Continued from an earlier date", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /staff with attendance/ }),
  ).toHaveCount(
    await page
      .getByRole("group", { name: /Attendance dates/ })
      .getByRole("button")
      .count(),
  );
  await page
    .getByRole("button", { name: "Correct", exact: true })
    .first()
    .click();
  const modal = page.getByRole("dialog", { name: "Correct attendance" });
  await expect(modal.getByLabel("Reason for correction")).toBeVisible();
  await modal.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await page
    .getByRole("button", { name: "Previous month", exact: true })
    .click();
  expect(requests.some((url) => url.includes("openOnly=true"))).toBe(true);
  await page.getByRole("tab", { name: "Leave requests", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Leave requests", exact: true }),
  ).toBeVisible();
});

test("restored public gallery mosaic opens an accessible full-screen photo viewer", async ({
  page,
}) => {
  await mockApi(page, {
    session: false,
    respond: (path) =>
      path === "/public/galleries/design"
        ? {
            data: {
              title: "Design collection",
              date: "2026-11-21",
              photos: [1, 2, 3].map((n) => ({
                id: `photo${n}`,
                url: `${API}/public/galleries/design/photos/photo${n}`,
              })),
            },
          }
        : undefined,
  });
  await page.route("**/public/galleries/design/photos/*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#4338ca"/></svg>',
    }),
  );
  await page.goto("/g/design");
  await expect(
    page.getByRole("heading", { name: "Photo Gallery", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /View photo/ })).toHaveCount(3);
  await captureDesign(page, "gallery");
  await page
    .getByRole("button", { name: "View photo 1 of 3", exact: true })
    .click();
  const viewer = page.getByRole("dialog", {
    name: "Photo viewer",
    exact: true,
  });
  await expect(viewer).toBeVisible();
  await page.getByRole("button", { name: "Next photo", exact: true }).click();
  await expect(viewer.getByRole("img")).toHaveAttribute(
    "alt",
    "Photo 2 from Design collection",
  );
  await captureDesign(page, "photo-viewer");
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByRole("img")).toHaveAttribute(
    "alt",
    "Photo 1 from Design collection",
  );
  await page.keyboard.press("Escape");
  await expect(viewer).not.toBeVisible();
});

test("restored reports overview displays every report family together", async ({
  page,
}) => {
  await mockApi(page, {
    respond: (path) =>
      path === "/reports/finance"
        ? {
            data: {
              totals: {
                incomePaise: 10000,
                expensePaise: 2000,
                netPaise: 8000,
              },
              trend: [],
              categories: [],
            },
          }
        : undefined,
  });
  await page.goto("/reports");
  for (const title of [
    "Income and expenses by month",
    "Ledger categories",
    "Profit per booking (income minus linked expenses)",
    "Stock utilisation",
    "Damage and missing history",
    "In repair now",
    "Staff attendance",
    "Staff payroll",
    "Worker payouts",
    "Petrol per vehicle",
  ])
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

test("a draft gallery previews selected private photos with the restored viewer", async ({
  page,
}) => {
  await mockApi(page, {
    respond: (path) => {
      if (path === "/bookings/b")
        return {
          data: { ...detail, booking: { ...booking, status: "completed" } },
        };
      if (path === "/bookings/b/gallery")
        return {
          data: {
            bookingId: "b",
            title: "Draft collection",
            date: "2026-11-20",
            publication: null,
            photos: [
              {
                id: "selected",
                selected: true,
                contentUrl: `${API}/photos/selected/content`,
              },
              {
                id: "unselected",
                selected: false,
                contentUrl: `${API}/photos/unselected/content`,
              },
            ],
          },
        };
    },
  });
  await page.route("**/photos/*/content", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      headers,
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#4338ca"/></svg>',
    }),
  );
  await page.goto("/galleries/b");
  await expect(
    page.getByRole("link", { name: "View booking", exact: true }),
  ).toBeVisible();
  await captureDesign(page, "gallery-actions");
  await page
    .getByRole("button", { name: "Preview selected photos", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Photo Gallery", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /View photo/ })).toHaveCount(1);
  await expect(
    page
      .getByRole("button", { name: "View photo 1 of 1", exact: true })
      .locator("img"),
  ).toHaveAttribute("src", /^blob:/);
  await page
    .getByRole("button", { name: "Back to gallery", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: booking.title, exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View booking", exact: true }).click();
  await expect(page).toHaveURL(/\/bookings\/b$/);
  await expect(
    page.getByRole("heading", { name: booking.title, exact: true }),
  ).toBeVisible();
});

for (const fails of [false, true]) {
  test(`temporary worker task completion ${fails ? "recovers from a failed save" : "saves from the simple assignment view"}`, async ({
    page,
  }) => {
    let completed = false;
    const worker = {
      ...owner,
      id: "worker",
      role: "worker" as const,
      workerType: "temporary" as const,
    };
    await mockApi(page, {
      user: worker,
      respond: (path, method, body) => {
        if (path === "/bookings/b")
          return {
            data: {
              ...detail,
              booking: {
                ...booking,
                customerName: undefined,
                customerPhone: undefined,
              },
              capabilities: {
                ...caps,
                canEdit: false,
                canAllocate: false,
                canViewStock: false,
                canDispatch: false,
                canUploadGallery: false,
                canViewMyTasks: true,
                canViewTeamTasks: false,
                canManageTasks: false,
                canCompleteOwnTasks: true,
              },
            },
          };
        if (path === "/bookings/b/tasks" && method === "GET")
          return {
            data: [
              {
                id: "own",
                workerId: "worker",
                workerName: "Worker",
                text: "Pack the linen",
                completedAt: completed ? "2026-11-21T12:00:00Z" : null,
                removedAt: null,
              },
            ],
            nextCursor: null,
            readOnly: false,
            progress: { completedCount: completed ? 1 : 0, totalCount: 1 },
          };
        if (path === "/bookings/b/tasks/own/completion" && method === "PUT") {
          expect(body).toEqual({ completed: true });
          if (fails)
            return {
              status: 500,
              error: {
                code: "INTERNAL_ERROR",
                message: "Internal database exception",
                requestId: "hidden-task-error",
              },
            };
          completed = true;
          return { data: { id: "own" } };
        }
      },
    });
    await page.goto("/assignment/b");
    await expect(
      page.getByRole("heading", { name: "My tasks", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(
      page.getByText("Private Customer", { exact: true }),
    ).toHaveCount(0);
    const task = page.getByRole("checkbox", {
      name: "Complete task: Pack the linen",
      exact: true,
    });
    await task.check();
    if (fails) {
      await expect(
        page.locator('[data-operation-feedback="error"]'),
      ).toBeVisible();
      await expect(task).not.toBeChecked();
      await expect(task).toBeEnabled();
      await expect(
        page.locator('[data-operation-feedback="success"]'),
      ).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText(
        "Internal database exception",
      );
    } else {
      await expect(task).toBeChecked();
      await expect(task).toBeDisabled();
      await expect(
        page.locator('[data-operation-feedback="success"]'),
      ).toContainText("Task marked complete.");
    }
  });
}

for (const type of ["event", "rental"] as const) {
  test(`${type} booking uses one start date for creation, slots and multi-day edits`, async ({
    page,
  }) => {
    let record: any = { ...booking, type };
    let created: any;
    let patched: any;
    await mockApi(page, {
      respond: (path, method, body) => {
        if (path === "/bookings" && method === "POST") {
          created = body;
          record = { ...record, ...body };
          return { status: 201, data: record };
        }
        if (path === "/bookings/b" && method === "GET")
          return { data: { ...detail, booking: record } };
        if (path === "/bookings/b" && method === "PATCH") {
          patched = body;
          record = { ...record, ...body };
          return { data: record };
        }
      },
    });
    await page.goto(`/bookings/new?type=${type}&date=2026-12-04`);
    await expect(page.getByLabel("Date", { exact: true })).toHaveCount(0);
    const start = page.getByLabel("Start date and time", { exact: true });
    const end = page.getByLabel(/^End date and time/);
    await expect(start).toHaveValue("2026-12-04T11:00");
    await expect(end).toHaveValue("2026-12-04T16:00");
    await start.fill("2026-12-10T11:30");
    await expect(end).toHaveValue("2026-12-10T16:00");
    await page.getByRole("combobox", { name: "Slot", exact: true }).click();
    await page.getByRole("option", { name: /Dinner/ }).click();
    await expect(start).toHaveValue("2026-12-10T16:00");
    await expect(end).toHaveValue("2026-12-10T23:00");
    await end.fill("2026-12-12T23:00");
    await page.getByRole("combobox", { name: "Slot", exact: true }).click();
    await page.getByRole("option", { name: /Breakfast/ }).click();
    await expect(start).toHaveValue("2026-12-10T06:00");
    await expect(end).toHaveValue("2026-12-12T11:00");
    await page
      .getByLabel("Party name", { exact: true })
      .fill(`One date ${type}`);
    await captureDesign(page, `single-date-${type}`);
    await page
      .getByRole("button", { name: "Save booking", exact: true })
      .click();
    await expect(page).toHaveURL(/\/bookings\/b$/);
    expect(created).toMatchObject({
      type,
      slot: "breakfast",
      startAt: "2026-12-10T00:30:00.000Z",
      endAt: "2026-12-12T05:30:00.000Z",
    });
    expect(created).not.toHaveProperty("date");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Edit booking",
      exact: true,
    });
    await expect(dialog.getByLabel("Date", { exact: true })).toHaveCount(0);
    await expect(
      dialog.getByLabel("Start date and time", { exact: true }),
    ).toHaveValue("2026-12-10T06:00");
    await dialog
      .getByLabel("Start date and time", { exact: true })
      .fill("2026-12-15T06:00");
    await expect(dialog.getByLabel(/^End date and time/)).toHaveValue(
      "2026-12-17T11:00",
    );
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    expect(patched).toMatchObject({
      startAt: "2026-12-15T00:30:00.000Z",
      endAt: "2026-12-17T05:30:00.000Z",
    });
    expect(patched).not.toHaveProperty("date");
    expect(patched).not.toHaveProperty("status");
  });
}

test("pastel navigation fits narrow mobile, tablet and desktop and clears the last card", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/calendar");
  await expect(
    page.getByRole("heading", { name: "Calendar", exact: true }),
  ).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page
        .locator('[data-ui="app-shell"]')
        .evaluate(
          (element) => element.getBoundingClientRect().top + window.scrollY,
        ),
    ).toBe(0);
    await expectViewportFit(page);
    const dock = page.getByRole("navigation", { name: "Mobile navigation" });
    const sidebar = page.getByRole("navigation", { name: "Main", exact: true });
    if (width < 1024) {
      await expect(sidebar).toBeHidden();
      await expect(dock).toBeVisible();
      await expect(dock.getByRole("link")).toHaveCount(5);
      const links = await dock.getByRole("link").all();
      for (const link of links) {
        const box = await link.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect
        .poll(async () => {
          const main = await page.locator("main").boundingBox();
          const navigation = await dock.boundingBox();
          return main!.y + main!.height <= navigation!.y - 8;
        })
        .toBe(true);
    } else {
      await expect(dock).toBeHidden();
      await expect(sidebar).toBeVisible();
      await sidebar.getByRole("link", { name: "Stock", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/stock$/);
      await expect(
        page.getByRole("heading", { name: "Stock", exact: true }),
      ).toBeVisible();
    }
    await captureDesign(page, `responsive-${width}`);
  }
});

test("pastel module review covers compact screens, long forms and financial sections", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await mockApi(page, {
    respond: (path) =>
      path === "/reports/finance"
        ? {
            data: {
              totals: {
                incomePaise: 10000,
                expensePaise: 2000,
                netPaise: 8000,
              },
              trend: [],
              categories: [],
            },
          }
        : undefined,
  });
  const screens = [
    ["/stock", "Stock"],
    ["/stock/new", "Add stock item"],
    ["/rentals", "Rentals"],
    ["/staff", "Staff"],
    ["/attendance", "Attendance and leave"],
    ["/infrastructure", "Infrastructure"],
    ["/settings", "Settings"],
    ["/more", "More"],
    ["/me", "Test Owner"],
    ["/accounts", "Accounts"],
    ["/accounts/events", "Event accounts"],
    ["/accounts/rentals", "Rental accounts"],
    ["/accounts/salaries", "Salaries"],
    ["/accounts/temp-payments", "Temp payments"],
    ["/accounts/temp-expenses", "Temp expenses"],
    ["/accounts/vehicles", "Vehicles"],
    ["/reports", "Reports"],
    ["/galleries", "Galleries"],
    ["/bookings/new", "New booking"],
    ["/bookings/b", "Contract test event"],
  ];
  for (const [path, title] of screens) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
    await expect(page.locator(".page-hero")).toHaveCount(0);
    await expectViewportFit(page);
    await captureDesign(page, `module-${path.slice(1).replaceAll("/", "-")}`);
  }
  expect(errors).toEqual([]);
});

for (const account of [
  { role: "manager", workerType: null },
  { role: "worker", workerType: "permanent" },
  { role: "worker", workerType: "temporary" },
] as const) {
  test(`pastel ${account.workerType || account.role} experience keeps its destinations and readable content`, async ({
    page,
    isMobile,
  }) => {
    await mockApi(page, {
      user: { ...owner, ...account, id: "worker", name: "Alex Team" },
      respond: (path) =>
        path === "/me/today"
          ? {
              data: {
                date: "2026-11-20",
                assignments: [],
                openAttendance: null,
                checkInChoices: [],
                canCheckIn: true,
              },
            }
          : undefined,
    });
    for (const path of [
      "/today",
      "/schedule",
      "/me",
      ...(account.workerType === "permanent" ? ["/expenses"] : []),
    ]) {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      await expectViewportFit(page);
      await captureDesign(
        page,
        `${account.workerType || account.role}-${path.slice(1)}`,
      );
    }
    const nav = page.getByRole("navigation", {
      name: isMobile ? "Mobile navigation" : "Main",
      exact: true,
    });
    if (account.role === "worker") {
      await expect(
        nav.getByRole("link", { name: "Schedule", exact: true }),
      ).toBeVisible();
      await expect(
        nav.getByRole("link", { name: "Me", exact: true }),
      ).toBeVisible();
      await expect(
        nav.getByRole("link", { name: "Reports", exact: true }),
      ).toHaveCount(0);
    }
  });
}

for (const [path, title] of [
  ["/login", "Welcome to Golden Leaf"],
  ["/signup", "Sign up as a temporary worker"],
  ["/pending", "Approval pending"],
  ["/change-password", "Change your password"],
]) {
  test(`pastel authentication review ${path}`, async ({ page }) => {
    await mockApi(page, {
      session: path === "/pending" || path === "/change-password",
      user: {
        ...owner,
        status: path === "/pending" ? "pending" : "active",
        mustChangePassword: path === "/change-password",
      },
    });
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expectViewportFit(page);
    await captureDesign(page, `auth-${path.slice(1)}`);
  });
}
