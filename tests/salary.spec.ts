import { test, expect, type Page } from "@playwright/test";
import type { SalaryAdvance } from "../src/lib/salary";
import type { Schema } from "../src/lib/api/types";

const API = "https://evento-backend-stage.evento-backend.workers.dev/api/v1";
async function mockSalary(
  page: Page,
  options: {
    role?: "owner" | "manager" | "worker";
    workerType?: "permanent" | "temporary";
    feature?: boolean;
    status?: SalaryAdvance["status"];
    failPayment?: boolean;
    conflictDecision?: boolean;
    salaryAlert?: boolean;
    payrollAccess?: boolean;
  } = {},
) {
  const role = options.role || "worker";
  const state = {
    request: {
      id: "advance-1",
      revision: "1",
      userId: "worker",
      workerName: "Anil",
      payrollMonth: "2026-11",
      amountPaise: 500000,
      reason: "School fees",
      status: options.status || "pending",
      createdAt: "2026-11-25T06:00:00Z",
      decisionNote: null,
      paidAt: null,
      ledgerEntryId: null,
      capabilities: {
        canApprove: role !== "worker",
        canReject: role !== "worker",
        canPay: role !== "worker",
        canCancel: role === "worker",
      },
    } as SalaryAdvance,
    reads: [] as string[],
    writes: [] as {
      path: string;
      body: Record<string, unknown>;
      key?: string;
    }[],
  };
  const user: Schema<"SessionUser"> = {
    id: role === "worker" ? "worker" : role,
    name: role === "worker" ? "Anil" : "Office",
    phone: "+919000000001",
    role,
    workerType: role === "worker" ? options.workerType || "permanent" : null,
    status: "active",
    mustChangePassword: false,
  };
  const summary = () => ({
    userId: "worker",
    name: "Anil",
    month: "2026-11",
    salaryPaise: 3000000,
    paidPaise: 0,
    advancesPaise: state.request.status === "paid" ? 500000 : 0,
    balancePaise: state.request.status === "paid" ? 2500000 : 3000000,
    overpaidPaise: 0,
  });
  await page.route(API + "/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const headers = {
      "access-control-allow-origin": `http://localhost:${process.env.PLAYWRIGHT_PORT || "3000"}`,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "Content-Type, Idempotency-Key",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    let result: unknown = { data: [], nextCursor: null };
    let status = 200;
    if (req.method() === "GET") {
      state.reads.push(req.url());
      if (path === "/auth/session")
        result = {
          data: {
            user,
            expiresAt: "2030-01-01T00:00:00Z",
            features:
              options.feature === false
                ? undefined
                : { salaryAdvancesV1: true },
            ...(options.payrollAccess === false
              ? {
                  accessControl: {
                    version: 1,
                    enforced: true,
                    revision: "1",
                    serverTime: new Date().toISOString(),
                    nextChangeAt: null,
                    effective: {},
                  },
                }
              : {}),
          },
        };
      else if (path === "/me/today")
        result = {
          data: {
            date: "2026-11-25",
            assignments: [],
            openAttendance: null,
            checkInChoices: [],
            canCheckIn: false,
          },
        };
      else if (path === "/me/payroll")
        result = {
          data: {
            summary: summary(),
            dueDate: "2026-11-30",
            reminderDate: "2026-11-27",
            canRequestAdvance: true,
          },
        };
      else if (path === "/salary-advances" || path === "/me/salary-advances") {
        const filter = url.searchParams.get("status");
        result = {
          data:
            !filter ||
            filter === state.request.status ||
            (filter === "outstanding" &&
              ["pending", "approved"].includes(state.request.status))
              ? [state.request]
              : [],
          nextCursor: null,
        };
      } else if (path === "/payroll/permanent")
        result = { data: [summary()], nextCursor: null };
      else if (path === "/payroll/staff/worker")
        result = {
          data: {
            staff: {
              ...user,
              id: "worker",
              name: "Anil",
              role: "worker",
              workerType: "permanent",
            },
            summary: summary(),
            canPaySalary: true,
            canPayWages: false,
            canPayAdvance: true,
            canSetRate: false,
          },
        };
      else if (path === "/dashboard")
        result = {
          data: {
            date: "2026-11-25",
            bookings: [],
            checkedInCount: 0,
            stockOutLineCount: 0,
            stockOutUnitCount: 0,
            openAlertCount: 1,
          },
        };
      else if (path === "/calendar")
        result = { data: { bookings: [], approvedLeave: [] } };
      else if (path === "/alerts" && options.salaryAlert)
        result = {
          data: [
            {
              id: "salary-due:worker:2026-11",
              kind: "salary_due",
              level: "warn",
              message: "Anil has ₹25,000 salary remaining for November",
              target: { type: "payroll", id: "worker", month: "2026-11" },
              dismissible: false,
              createdAt: "2026-11-27T00:00:00Z",
            },
          ],
          nextCursor: null,
        };
    } else {
      const body = req.postDataJSON();
      state.writes.push({ path, body, key: req.headers()["idempotency-key"] });
      if (
        path.endsWith("/payment") &&
        options.failPayment &&
        state.writes.filter((w) => w.path.endsWith("/payment")).length === 1
      ) {
        status = 503;
        result = {
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "Try again",
            requestId: "test",
          },
        };
      } else if (path.endsWith("/decision") && options.conflictDecision) {
        state.request = { ...state.request, revision: "2", status: "approved" };
        status = 409;
        result = {
          error: {
            code: "REVISION_CONFLICT",
            message: "Another manager approved this",
            requestId: "test",
          },
        };
      } else {
        if (path === "/me/salary-advances")
          state.request = { ...state.request, ...body, status: "pending" };
        else if (path.endsWith("/decision"))
          state.request = {
            ...state.request,
            status: body.action === "approve" ? "approved" : "rejected",
            revision: "2",
            decisionNote: body.note || null,
          };
        else if (path.endsWith("/payment"))
          state.request = {
            ...state.request,
            status: "paid",
            revision: "3",
            paidAt: "2026-11-25T06:00:00Z",
            ledgerEntryId: "ledger-1",
          };
        else if (path.endsWith("/cancellation"))
          state.request = {
            ...state.request,
            status: "cancelled",
            revision: "2",
          };
        result = { data: state.request };
      }
    }
    await route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(result),
    });
  });
  return state;
}

test("permanent worker requests an advance from Today and sees own remaining salary", async ({
  page,
}) => {
  const state = await mockSalary(page);
  await page.goto("/today");
  await expect(
    page.getByText("Remaining salary", { exact: true }).locator(".."),
  ).toContainText("₹30,000");
  if (process.env.DESIGN_REVIEW === "1")
    await page.screenshot({
      path: `/tmp/evento-salary-worker-${test.info().project.name}.png`,
      fullPage: true,
    });
  await page
    .getByRole("button", { name: "Request salary advance", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Request salary advance",
    exact: true,
  });
  await modal.getByLabel("Salary month", { exact: true }).fill("2026-12");
  await modal.getByLabel("Advance amount (₹)").fill("1250.25");
  await modal.getByLabel("Reason", { exact: true }).fill(" Family expenses ");
  await modal
    .getByRole("button", { name: "Send advance request", exact: true })
    .click();
  await expect(modal).toHaveCount(0);
  expect(state.writes[0].path).toBe("/me/salary-advances");
  expect(state.writes[0].body).toEqual({
    payrollMonth: "2026-12",
    amountPaise: 125025,
    reason: "Family expenses",
  });
  expect(state.writes[0].key).toBeTruthy();
  await expect(
    page.getByRole("article").getByText("Awaiting approval", { exact: true }),
  ).toBeVisible();
  expect(
    state.reads.some(
      (r) => new URL(r).pathname === "/api/v1/payroll/permanent",
    ),
  ).toBe(false);
  await page.goto("/me");
  await expect(
    page.getByRole("button", { name: "Request salary advance", exact: true }),
  ).toBeVisible();
});

test("worker can cancel an unpaid request without marking it paid", async ({
  page,
}) => {
  const state = await mockSalary(page);
  await page.goto("/today");
  await page
    .getByRole("button", { name: "Cancel request", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm cancellation", exact: true })
    .click();
  await expect(
    page.getByRole("article").getByText("Cancelled", { exact: true }),
  ).toBeVisible();
  expect(state.writes[0]).toMatchObject({
    path: "/me/salary-advances/advance-1/cancellation",
    body: { revision: "1" },
  });
  expect(state.request.ledgerEntryId).toBeNull();
});

for (const role of ["owner", "manager"] as const)
  test(`${role} approval leaves salary unchanged until a confirmed handover`, async ({
    page,
  }) => {
    const state = await mockSalary(page, { role });
    await page.goto("/accounts/salaries");
    await page
      .getByRole("button", { name: "Approve advance", exact: true })
      .click();
    const approval = page.getByRole("dialog", {
      name: "Approve salary advance",
      exact: true,
    });
    await approval
      .getByRole("button", { name: "Approve request", exact: true })
      .click();
    await expect(approval).toHaveCount(0);
    expect(state.request.status).toBe("approved");
    expect(state.request.ledgerEntryId).toBeNull();
    await expect(
      page.getByText("Balance ₹30,000", { exact: true }),
    ).toBeVisible();
    if (process.env.DESIGN_REVIEW === "1")
      await page.screenshot({
        path: `/tmp/evento-salary-${role}-${test.info().project.name}.png`,
        fullPage: true,
      });
    await page
      .getByRole("button", { name: "Record money handover", exact: true })
      .click();
    const payment = page.getByRole("dialog", {
      name: "Record money handover",
      exact: true,
    });
    await payment
      .getByRole("button", { name: "Confirm money handed over", exact: true })
      .click();
    expect(
      state.writes.filter((w) => w.path.endsWith("/payment")),
    ).toHaveLength(0);
    await payment
      .getByLabel("I have given this money to the worker.", { exact: true })
      .check();
    await payment.getByLabel("Date money was given").fill("2026-11-25");
    await payment
      .getByRole("button", { name: "Confirm money handed over", exact: true })
      .click();
    await expect(payment).toHaveCount(0);
    expect(state.writes[1].body).toEqual({
      revision: "2",
      entryDate: "2026-11-25",
      paymentMethod: "cash",
    });
    await expect(
      page.getByText("Balance ₹25,000", { exact: true }),
    ).toBeVisible();
    expect(state.writes.some((w) => w.path === "/ledger/entries")).toBe(false);
  });

test("rejected requests retain a visible reason and create no payment", async ({
  page,
}) => {
  const state = await mockSalary(page, { role: "owner" });
  await page.goto("/accounts/salaries");
  await page
    .getByRole("button", { name: "Reject request", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Reject salary advance",
    exact: true,
  });
  await modal
    .getByLabel("Reason for rejection")
    .fill("Discuss the salary month with me first");
  await modal
    .getByRole("button", { name: "Reject request", exact: true })
    .click();
  await expect(modal).toHaveCount(0);
  expect(state.request.status).toBe("rejected");
  expect(state.request.ledgerEntryId).toBeNull();
  expect(state.writes[0].body).toEqual({
    revision: "1",
    action: "reject",
    note: "Discuss the salary month with me first",
  });
});

test("failed payment stays open and a retry retains its idempotency key", async ({
  page,
}) => {
  const state = await mockSalary(page, {
    role: "owner",
    status: "approved",
    failPayment: true,
  });
  await page.goto("/accounts/salaries");
  await page
    .getByRole("button", { name: "Record money handover", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Record money handover",
    exact: true,
  });
  await modal
    .getByLabel("I have given this money to the worker.", { exact: true })
    .check();
  await modal
    .getByRole("button", { name: "Confirm money handed over", exact: true })
    .click();
  await expect(modal.getByRole("alert")).toBeVisible();
  expect(state.request.status).toBe("approved");
  await modal
    .getByRole("button", { name: "Confirm money handed over", exact: true })
    .click();
  await expect(modal).toHaveCount(0);
  expect(state.writes).toHaveLength(2);
  expect(state.writes[0].key).toBe(state.writes[1].key);
});

test("a concurrent approval requires reviewing the refreshed request", async ({
  page,
}) => {
  const state = await mockSalary(page, {
    role: "owner",
    conflictDecision: true,
  });
  await page.goto("/accounts/salaries");
  await page
    .getByRole("button", { name: "Approve advance", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Approve salary advance",
    exact: true,
  });
  await modal
    .getByRole("button", { name: "Approve request", exact: true })
    .click();
  await expect(
    modal.getByRole("button", { name: "Approve request", exact: true }),
  ).toBeDisabled();
  await modal
    .getByRole("button", { name: "Review updated request", exact: true })
    .click();
  await expect(modal).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Record money handover", exact: true }),
  ).toBeVisible();
  expect(state.writes).toHaveLength(1);
  expect(state.request.ledgerEntryId).toBeNull();
});

test("unsupported backend and temporary workers make no salary feature reads", async ({
  page,
}) => {
  const unsupported = await mockSalary(page, { feature: false });
  await page.goto("/today");
  await expect(
    page.getByRole("heading", { name: "Hello, Anil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Request salary advance", exact: true }),
  ).toHaveCount(0);
  expect(
    unsupported.reads.some((r) => /\/me\/(payroll|salary-advances)/.test(r)),
  ).toBe(false);
  await page.unroute(API + "/**");
  const temporary = await mockSalary(page, { workerType: "temporary" });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Request salary advance", exact: true }),
  ).toHaveCount(0);
  expect(
    temporary.reads.some((r) => /\/me\/(payroll|salary-advances)/.test(r)),
  ).toBe(false);
});

test("manager without payroll access does not fetch advance requests", async ({
  page,
}) => {
  const state = await mockSalary(page, {
    role: "manager",
    payrollAccess: false,
  });
  await page.goto("/accounts/salaries");
  await expect(
    page.getByRole("heading", { name: "Salary advance requests", exact: true }),
  ).toHaveCount(0);
  expect(
    state.reads.some((r) => new URL(r).pathname === "/api/v1/salary-advances"),
  ).toBe(false);
});

test("salary reminder opens that worker's payroll month and payment details", async ({
  page,
}) => {
  await mockSalary(page, { role: "owner", salaryAlert: true });
  await page.goto("/dashboard");
  const alert = page
    .getByRole("link", { name: /Anil has ₹25,000 salary remaining/ })
    .first();
  await expect(alert).toHaveAttribute(
    "href",
    "/accounts/salaries?month=2026-11&staff=worker",
  );
  await alert.click();
  await expect(
    page.getByRole("dialog", { name: "Staff payroll", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Payment month", exact: true }),
  ).toContainText("Nov 2026");
});

test("salary reminder updates an already-open Salaries page and can be reopened after closing", async ({
  page,
}) => {
  await mockSalary(page, { role: "owner", salaryAlert: true });
  await page.goto("/accounts/salaries?month=2026-10");
  await expect(
    page.getByRole("combobox", { name: "Payroll month", exact: true }),
  ).toContainText("Oct 2026");
  const openReminder = async () => {
    await page.getByRole("button", { name: "Alerts: 1", exact: true }).click();
    await page
      .getByRole("link", { name: /Anil has ₹25,000 salary remaining/ })
      .click();
  };
  await openReminder();
  const modal = page.getByRole("dialog", {
    name: "Staff payroll",
    exact: true,
  });
  await expect(modal).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Payroll month", exact: true }),
  ).toContainText("Nov 2026");
  await expect(
    modal.getByRole("combobox", { name: "Payment month", exact: true }),
  ).toContainText("Nov 2026");
  await modal.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL(/\/accounts\/salaries\?month=2026-11$/);
  await openReminder();
  await expect(modal).toBeVisible();
});
