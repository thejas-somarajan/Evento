import { test, expect, type Page } from "@playwright/test";
import { invoiceFixture } from "./fixtures/invoice";
import {
  permissionRegistryV3,
  baselinePermission,
  type AccessUser,
} from "../src/lib/permissions";
import type {
  BookingInvoices,
  InvoiceDraft,
  PriceType,
} from "../src/lib/invoices";

const API = "https://evento-backend-stage.evento-backend.workers.dev/api/v1";
async function setup(
  page: Page,
  options: {
    role?: "owner" | "manager" | "worker";
    enabled?: boolean;
    unpriced?: boolean;
    rental?: boolean;
    stale?: boolean;
    temporary?: boolean;
    stockAccess?: boolean;
  } = {},
) {
  const viewer: AccessUser = {
    id: "viewer",
    name: "Viewer",
    phone: "+919000000001",
    role: options.role || "owner",
    workerType:
      options.role === "worker"
        ? options.temporary
          ? "temporary"
          : "permanent"
        : null,
    status: "active",
    mustChangePassword: false,
    employeeAccessV3: true,
  };
  const rates: PriceType[] = [
    {
      id: "labour",
      name: "Labour",
      unitLabel: "job",
      unitPricePaise: 100000,
      active: true,
      revision: "1",
    },
  ];
  const state = {
    enabled: options.enabled !== false,
    writes: [] as { path: string; body: any; key?: string }[],
    requests: [] as string[],
    invoices: {
      draft: null,
      current: null,
      history: [],
      allocationChanged: false,
    } as BookingInvoices,
    export: structuredClone(invoiceFixture),
    price: options.unpriced ? null : 5000,
    stale: !!options.stale,
    billing: { ...invoiceFixture.seller },
  };
  if (options.rental) state.export.booking.type = "rental";
  const stock = {
    id: "chairs",
    name: "Banquet chairs",
    category: "Furniture",
    unit: "pcs",
    isSerialised: false,
    totalStock: 100,
    inRepair: 0,
    lowStockThreshold: 5,
    active: true,
    photos: [],
  };
  await page.route(API + "/**", async (route) => {
    const req = route.request(),
      method = req.method(),
      path = new URL(req.url()).pathname.replace("/api/v1", "");
    const headers = {
      "access-control-allow-origin": `http://localhost:${process.env.PLAYWRIGHT_PORT || "3000"}`,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,idempotency-key",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    };
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    state.requests.push(path);
    const body = req.postDataJSON();
    if (method !== "GET")
      state.writes.push({ path, body, key: req.headers()["idempotency-key"] });
    let data: any = [],
      paginated = false;
    const fail = (
      status: number,
      message: string,
      code = "REVISION_CONFLICT",
    ) =>
      route.fulfill({
        status,
        headers,
        contentType: "application/json",
        body: JSON.stringify({ error: { code, message } }),
      });
    if (path === "/auth/session")
      data = {
        user: viewer,
        features: { employeeAccessV3: true, invoicingV1: state.enabled },
        accessControl: {
          version: 1,
          enforced: true,
          revision: "1",
          serverTime: new Date().toISOString(),
          nextChangeAt: null,
          effective: Object.fromEntries(
            permissionRegistryV3.map((p) => [
              p.key,
              (options.stockAccess &&
                ["stock.view", "stock.create", "stock.edit"].includes(p.key)) ||
                baselinePermission(viewer, p.key),
            ]),
          ),
        },
      };
    else if (path === "/bookings/b")
      data = {
        booking: {
          id: "b",
          type: options.rental ? "rental" : "event",
          title: "Garden celebration",
          status: "confirmed",
          slot: "lunch",
          startAt: invoiceFixture.booking.startAt,
          endAt: invoiceFixture.booking.endAt,
          venueName: "Garden Hall",
          venueAddress: "Garden Road",
          mapUrl: "",
          customerName: "Sample Client",
          customerPhone: "+919000000003",
          headcount: 50,
          createdAt: "2026-11-30T00:00:00Z",
          createdBy: "viewer",
        },
        allocations: [
          {
            id: "allocation",
            bookingId: "b",
            stockItemId: "chairs",
            itemName: "Banquet chairs",
            qty: 50,
            unitIds: [],
            dispatchStatus: "returned",
            dispatchedAt: "2026-11-29T10:00:00Z",
            releasedAt: "2026-11-30T00:00:00Z",
          },
        ],
        assignments: [],
        capabilities: {
          canEdit: true,
          canAllocate: true,
          canViewStock: true,
          canDispatch: true,
          canSubmitReturn: false,
          canUploadGallery: true,
          canManageGallery: false,
          canViewMyTasks: false,
          canViewTeamTasks: false,
          canManageTasks: false,
          canCompleteOwnTasks: false,
          canRequestTempExpense: false,
          canManageStaff: false,
        },
      };
    else if (path === "/invoices") data = state.invoices;
    else if (path === "/invoices/draft") {
      const additional = body.additionalCharges.map(
        (c: { priceTypeId: string; quantity: number }) => {
          const rate = rates.find((r) => r.id === c.priceTypeId)!;
          return {
            kind: "additional",
            sourceId: rate.id,
            description: rate.name,
            quantity: c.quantity,
            unitLabel: rate.unitLabel,
            unitPricePaise: rate.unitPricePaise,
            amountPaise: rate.unitPricePaise * c.quantity,
          };
        },
      );
      const lines = [
        {
          ...invoiceFixture.lines[0],
          unitPricePaise: state.price,
          amountPaise: state.price === null ? null : 50 * state.price,
        },
        ...additional,
      ];
      data = state.invoices.draft = {
        revision: "preview-1",
        bookingId: "b",
        replacesInvoiceId: body.replacesInvoiceId,
        additionalCharges: body.additionalCharges,
        lines,
        totalPaise:
          state.price === null
            ? null
            : lines.reduce((n: number, l: any) => n + l.amountPaise, 0),
        issues:
          state.price === null
            ? [
                "Banquet chairs is not priced. Ask the owner to set its client price.",
              ]
            : [],
      } as InvoiceDraft;
      state.stale = false;
    } else if (path === "/invoices/draft/issue") {
      if (state.stale)
        return fail(
          409,
          "Rates changed. Refresh and review the draft before issuing.",
        );
      const draft = state.invoices.draft!;
      if (draft.totalPaise === null)
        return fail(422, "Stock has not been priced.", "VALIDATION_ERROR");
      if (state.invoices.current)
        state.invoices.history = state.invoices.history.map((h) => ({
          ...h,
          status: "superseded",
        }));
      const id = `invoice-${state.invoices.history.length + 1}`;
      data = {
        ...invoiceFixture.invoice,
        id,
        number: `GL-2026-00000${state.invoices.history.length + 1}`,
        totalPaise: draft.totalPaise,
        replacesInvoiceId: draft.replacesInvoiceId,
      };
      state.invoices.current = data;
      state.invoices.history.push(data);
      state.export.invoice = data;
      state.export.lines = draft.lines as typeof state.export.lines;
      state.export.payments.balancePaise =
        draft.totalPaise - state.export.payments.paidPaise;
      state.invoices.draft = null;
      state.invoices.allocationChanged = false;
    } else if (/^\/invoices\/[^/]+\/exports$/.test(path))
      data = {
        ...state.export,
        companyTotals: { totalPaise: 987654321 },
        internalCosts: 987654321,
      };
    else if (path === "/pricing/price-types") {
      if (method === "POST") {
        const rate = { ...body, id: "transport", active: true, revision: "1" };
        rates.push(rate);
        data = rate;
      } else {
        data = rates;
        paginated = true;
      }
    } else if (path === "/pricing/billing-profile") {
      if (method === "PUT") state.billing = { ...body, revision: "2" };
      data = state.billing;
    } else if (path === "/pricing/stock-items/chairs") {
      if (method === "PATCH") state.price = body.unitPricePaise;
      data = {
        stockItemId: "chairs",
        unitPricePaise: state.price,
        revision: "price-1",
      };
    } else if (path === "/stock/items/chairs") {
      if (method === "PATCH" && "unitPricePaise" in body)
        state.price = body.unitPricePaise;
      data = stock;
    } else if (path === "/stock/items") {
      if (method === "POST") data = { ...stock, ...body };
      else {
        data = [stock];
        paginated = true;
      }
    } else if (
      path === "/staff" ||
      path === "/alerts" ||
      path === "/assignment-roles" ||
      /\/movements$/.test(path)
    ) {
      data = [];
      paginated = true;
    } else if (path === "/me/today")
      data = {
        date: "2026-11-30",
        assignments: [],
        openAttendance: null,
        checkInChoices: [],
        canCheckIn: false,
      };
    else if (path === "/calendar") data = { bookings: [], approvedLeave: [] };
    return route.fulfill({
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
async function openInvoices(page: Page) {
  await page.goto("/bookings/b");
  await page.getByRole("tab", { name: "Invoice", exact: true }).click();
}
async function draft(page: Page, extra = true) {
  await page
    .getByRole("button", {
      name: /Prepare invoice|Prepare replacement|Edit \/ refresh draft/,
    })
    .click();
  const dialog = page.getByRole("dialog");
  if (extra) {
    await dialog.getByRole("button", { name: "+ Additional charge" }).click();
    await dialog
      .getByRole("combobox", { name: "Additional charge 1", exact: true })
      .click();
    await page
      .getByRole("option", { name: "Labour · ₹1,000 / job", exact: true })
      .click();
  }
  await dialog.getByRole("button", { name: "Save & preview draft" }).click();
  await expect(dialog).not.toBeVisible();
}
async function issue(page: Page, replacement = false) {
  const label = replacement ? "Issue replacement" : "Issue invoice";
  await page.getByRole("button", { name: label, exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Issue invoice", exact: true })
    .click();
}

test("manager invoices returned stock and fixed extras, downloads real PDF and refreshes payment balance", async ({
  page,
}, info) => {
  const state = await setup(page, { role: "manager", rental: true });
  await openInvoices(page);
  await draft(page);
  await issue(page);
  await page.getByRole("button", { name: "Preview & share invoice" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Paid ₹1,000 · Balance ₹2,500", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByLabel("WhatsApp invoice text")).toContainText(
    "Rental: Garden celebration",
  );
  await expect(
    dialog.getByRole("link", { name: "Open WhatsApp text" }),
  ).toHaveAttribute("href", /^https:\/\/wa.me\/919000000003\?text=/);
  await expect(dialog).not.toContainText("987654321");
  await dialog
    .getByRole("button", { name: "Prepare PDF", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await dialog
    .getByRole("button", { name: "Download PDF", exact: true })
    .click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Golden-Leaf-GL-2026-000001.pdf");
  await file.saveAs(info.outputPath("invoice.pdf"));
  await dialog.getByRole("button", { name: "Close" }).click();
  state.export.payments.paidPaise = 200000;
  state.export.payments.balancePaise = 150000;
  await page.getByRole("button", { name: "Preview & share invoice" }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByText("Paid ₹2,000 · Balance ₹1,500", { exact: true }),
  ).toBeVisible();
  expect(state.writes.find((w) => w.path === "/invoices/draft")?.body).toEqual({
    bookingId: "b",
    revision: null,
    replacesInvoiceId: null,
    additionalCharges: [{ priceTypeId: "labour", quantity: 1 }],
  });
  expect(
    state.writes.find((w) => w.path === "/invoices/draft/issue")?.key,
  ).toBeTruthy();
  expect(state.requests).not.toContain("/accounts");
  expect(state.requests).not.toContain("/payroll");
  await page.screenshot({
    path: info.outputPath("invoice-share.png"),
    fullPage: true,
  });
});

test("unpriced stock blocks issuing while an explicit free rate permits it", async ({
  page,
}) => {
  const state = await setup(page, { unpriced: true });
  await openInvoices(page);
  await draft(page, false);
  await expect(
    page.getByText(
      "Banquet chairs is not priced. Ask the owner to set its client price.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Issue invoice", exact: true }),
  ).toBeDisabled();
  state.price = 0;
  await draft(page, false);
  await expect(
    page.getByRole("button", { name: "Issue invoice", exact: true }),
  ).toBeEnabled();
});

test("rate conflict requires a reviewed refresh and replacement retains invoice history", async ({
  page,
}) => {
  const state = await setup(page);
  await openInvoices(page);
  await draft(page);
  state.stale = true;
  await issue(page);
  await expect(
    page
      .getByText(
        "Prices or booking details changed. Edit / refresh draft, review all amounts, then issue again.",
      )
      .first(),
  ).toBeVisible();
  await draft(page, false);
  await issue(page);
  await expect(page.getByText("GL-2026-000001 · ₹3,500").first()).toBeVisible();
  await draft(page, false);
  await issue(page, true);
  await page.getByText("Invoice history", { exact: true }).click();
  await expect(page.getByText(/superseded ·/)).toBeVisible();
  expect(state.invoices.current?.replacesInvoiceId).toBe("invoice-1");
});

test("owner configures rates, billing profile and stock per-piece pricing", async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto("/settings");
  await page
    .getByRole("tab", { name: "Pricing & invoices", exact: true })
    .click();
  await page
    .getByRole("button", { name: "+ Add price type", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Charge name").fill("Transport");
  await dialog.getByLabel("Fixed price (₹)").fill("1000.29");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  expect(
    state.writes.find((w) => w.path === "/pricing/price-types")?.body
      .unitPricePaise,
  ).toBe(100029);
  await page.getByLabel("Business address").fill("New billing address");
  await page
    .getByRole("button", { name: "Save billing details", exact: true })
    .click();
  expect(state.billing.address).toBe("New billing address");
  await page.goto("/stock/chairs");
  await page.getByRole("button", { name: "Edit item", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Price per piece (₹)")
    .fill("75.29");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  expect(state.price).toBe(7529);
});

test("feature rollback removes prepared invoices; file-share cancellation stays neutral", async ({
  page,
}) => {
  const state = await setup(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      value: () => true,
      configurable: true,
    });
    Object.defineProperty(navigator, "share", {
      value: () => Promise.reject(new DOMException("Cancelled", "AbortError")),
      configurable: true,
    });
  });
  await openInvoices(page);
  await draft(page);
  await issue(page);
  await page.getByRole("button", { name: "Preview & share invoice" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Prepare PDF", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Share PDF file", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByText("Sharing cancelled. The PDF is still ready."),
  ).toBeVisible();
  state.enabled = false;
  await page.evaluate(() =>
    window.dispatchEvent(new Event("evento:permissions-changed")),
  );
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Invoice", exact: true }),
  ).not.toBeVisible();
});

for (const mode of ["worker", "legacy"] as const)
  test(`${mode} has no invoice access from booking details`, async ({
    page,
  }) => {
    const state = await setup(page, {
      role: mode === "worker" ? "worker" : "owner",
      enabled: mode !== "legacy",
    });
    await page.goto("/bookings/b");
    await expect(
      page.getByRole("heading", { name: "Garden celebration", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Invoice", exact: true }),
    ).not.toBeVisible();
    expect(
      state.requests.some(
        (p) => p.startsWith("/pricing") || p.startsWith("/invoices"),
      ),
    ).toBe(false);
  });

for (const role of ["owner", "manager", "worker"] as const)
  test(`${role} can add, edit and clear stock price using price-only controls`, async ({
    page,
  }) => {
    const state = await setup(page, { role, unpriced: true });
    await page.goto("/stock/chairs");
    await page
      .getByRole("button", { name: "Add stock price", exact: true })
      .click();
    await page.getByRole("dialog").getByLabel("Price per piece (₹)").fill("0");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save stock price", exact: true })
      .click();
    await expect(
      page.getByText("₹0 per piece · once per booking", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit stock price", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByLabel("Price per piece (₹)")
      .fill("75.29");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save stock price", exact: true })
      .click();
    await expect(
      page.getByText("₹75.29 per piece · once per booking", { exact: true }),
    ).toBeVisible();
    if (role === "worker")
      await expect(
        page.getByRole("button", { name: "Edit item", exact: true }),
      ).not.toBeVisible();
    await page
      .getByRole("button", { name: "Edit stock price", exact: true })
      .click();
    await page.getByRole("dialog").getByLabel("Price per piece (₹)").fill("");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save stock price", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Add stock price", exact: true }),
    ).toBeVisible();
    const writes = state.writes.filter(
      (w) => w.path === "/pricing/stock-items/chairs",
    );
    expect(writes.map((w) => w.body)).toEqual([
      { unitPricePaise: 0, revision: "price-1" },
      { unitPricePaise: 7529, revision: "price-1" },
      { unitPricePaise: null, revision: "price-1" },
    ]);
    expect(state.requests).not.toContain("/pricing/price-types");
    expect(state.requests).not.toContain("/invoices");
  });

test("permanent stock creator can include a per-piece price", async ({
  page,
}) => {
  const state = await setup(page, { role: "worker", stockAccess: true });
  await page.goto("/stock/new");
  await page.getByLabel("Item name", { exact: true }).fill("Table");
  await page.getByLabel("Category", { exact: true }).fill("Furniture");
  await page.getByLabel("Price per piece (₹)").fill("150.29");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(
      () =>
        state.writes.find((w) => w.path === "/stock/items")?.body
          .unitPricePaise,
    )
    .toBe(15029);
});

test("temporary worker with stock-edit grants still has no pricing controls", async ({
  page,
}) => {
  const state = await setup(page, {
    role: "worker",
    temporary: true,
    stockAccess: true,
  });
  await page.goto("/stock/chairs");
  await page.getByRole("button", { name: "Edit item", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByLabel("Item name", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog").getByLabel("Price per piece (₹)"),
  ).not.toBeVisible();
  expect(state.requests.some((path) => path.startsWith("/pricing"))).toBe(
    false,
  );
});

test("stock pricing appears after the real session flag is enabled and refreshed", async ({
  page,
}) => {
  const state = await setup(page, { role: "worker", enabled: false });
  await page.goto("/stock/chairs");
  await expect(
    page.getByRole("heading", { name: "Banquet chairs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Edit stock price", exact: true }),
  ).not.toBeVisible();
  expect(state.requests.some((path) => path.startsWith("/pricing"))).toBe(
    false,
  );
  state.enabled = true;
  await page.evaluate(() =>
    window.dispatchEvent(new Event("evento:permissions-changed")),
  );
  await expect(
    page.getByRole("button", { name: "Edit stock price", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("₹50 per piece · once per booking", { exact: true }),
  ).toBeVisible();
  expect(state.requests).toContain("/pricing/stock-items/chairs");
});
