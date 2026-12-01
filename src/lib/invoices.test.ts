import { describe, it, expect } from "vitest";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { invoiceFixture } from "../../tests/fixtures/invoice";
import {
  pricePaise,
  chargeSelections,
  invoiceMessage,
  invoiceWhatsAppHref,
  validateInvoiceExport,
} from "./invoices";
import {
  canInvoice,
  canMaintainStockPrices,
  canRequest,
  baselinePermission,
  permissionRegistryV3,
  type AccessUser,
} from "./permissions";
import { policyResponse } from "./api/privacy";
import { renderInvoicePdf } from "./invoicePdf";

const user = (role: AccessUser["role"], enabled = true): AccessUser => ({
  id: "u",
  name: "User",
  phone: "+919000000001",
  role,
  status: "active",
  mustChangePassword: false,
  workerType: role === "worker" ? "permanent" : null,
  invoicingV1: enabled,
});
describe("fixed client prices and invoice protection", () => {
  it("parses exact decimal paise and distinguishes unpriced from free", () => {
    expect(pricePaise("0.29")).toBe(29);
    expect(pricePaise("1000.01")).toBe(100001);
    expect(pricePaise("", true)).toBeNull();
    expect(pricePaise("0", true)).toBe(0);
    for (const price of [
      "-1",
      "1.001",
      "NaN",
      "Infinity",
      "1e3",
      "9007199254740991",
    ])
      expect(() => pricePaise(price)).toThrow();
  });
  it("only accepts distinct fixed charge selections and integer quantities", () => {
    expect(chargeSelections([{ priceTypeId: "labour", quantity: 2 }])).toEqual([
      { priceTypeId: "labour", quantity: 2 },
    ]);
    for (const quantity of [0, -1, 1.5, NaN])
      expect(() =>
        chargeSelections([{ priceTypeId: "x", quantity }]),
      ).toThrow();
    expect(() =>
      chargeSelections([
        { priceTypeId: "x", quantity: 1 },
        { priceTypeId: "x", quantity: 2 },
      ]),
    ).toThrow();
  });
  it("requires the feature and active owner/manager role, regardless of overrides", () => {
    for (const role of ["owner", "manager", "worker"] as const) {
      const viewer = user(role);
      expect(canInvoice(viewer)).toBe(role !== "worker");
      expect(canRequest(viewer, "GET", "/invoices?bookingId=b")).toBe(
        role !== "worker",
      );
      expect(canRequest(viewer, "POST", "/pricing/price-types", {})).toBe(
        role === "owner",
      );
      expect(
        canRequest(viewer, "PATCH", "/stock/items/chairs", {
          unitPricePaise: 1,
        }),
      ).toBe(true);
      expect(canRequest(user(role, false), "GET", "/pricing/price-types")).toBe(
        false,
      );
      expect(canInvoice({ ...viewer, status: "inactive" })).toBe(false);
    }
  });
  it("allows permanent-worker stock rates without granting inventory edits, invoice access or extra-charge edits", () => {
    const worker = { ...user("worker"), employeeAccessV3: true };
    const viewer: AccessUser = {
      ...worker,
      accessControl: {
        version: 1,
        enforced: true,
        revision: "1",
        serverTime: new Date().toISOString(),
        nextChangeAt: null,
        effective: Object.fromEntries(
          permissionRegistryV3.map((p) => [
            p.key,
            baselinePermission(worker, p.key),
          ]),
        ),
      },
    };
    expect(canMaintainStockPrices(viewer)).toBe(true);
    expect(canRequest(viewer, "GET", "/pricing/stock-items/chairs")).toBe(true);
    expect(
      canRequest(viewer, "PATCH", "/pricing/stock-items/chairs", {
        unitPricePaise: 7529,
        revision: "1",
      }),
    ).toBe(true);
    expect(
      canRequest(viewer, "PATCH", "/stock/items/chairs", {
        name: "Changed",
        unitPricePaise: 7529,
      }),
    ).toBe(false);
    expect(canRequest(viewer, "GET", "/pricing/price-types")).toBe(false);
    expect(canRequest(viewer, "GET", "/invoices?bookingId=b")).toBe(false);
    const response = policyResponse(
      "/pricing/stock-items/chairs",
      {
        data: {
          stockItemId: "chairs",
          unitPricePaise: 7529,
          revision: "2",
          internalCostPaise: 999,
        },
      },
      viewer,
    );
    expect(response).toEqual({
      data: { stockItemId: "chairs", unitPricePaise: 7529, revision: "2" },
    });
    for (const denied of [
      { ...viewer, workerType: "temporary" as const },
      { ...viewer, status: "inactive" as const },
      { ...viewer, invoicingV1: false },
      { ...viewer, mustChangePassword: true },
    ]) {
      expect(canMaintainStockPrices(denied)).toBe(false);
      expect(
        canRequest(denied, "PATCH", "/pricing/stock-items/chairs", {
          unitPricePaise: 0,
          revision: "1",
        }),
      ).toBe(false);
    }
  });
  it("preserves client amounts while dropping internal/company fields before caching", () => {
    const result = policyResponse(
      "/invoices/invoice-1/exports",
      {
        data: {
          ...invoiceFixture,
          companyTotals: { totalPaise: 999 },
          salaryPaise: 999,
          seller: { ...invoiceFixture.seller, internalCosts: 999 },
          lines: invoiceFixture.lines.map((l) => ({
            ...l,
            purchasePricePaise: 999,
          })),
        },
      },
      user("manager"),
    ) as { data: typeof invoiceFixture };
    expect(result.data).toEqual(invoiceFixture);
    expect(() =>
      policyResponse(
        "/invoices/invoice-1/exports",
        { data: invoiceFixture },
        user("worker"),
      ),
    ).toThrow();
  });
  it("rejects inconsistent rates/totals/payments and accepts overpayment", () => {
    validateInvoiceExport(invoiceFixture);
    for (const alter of [
      (v: typeof invoiceFixture) => {
        v.lines[0].amountPaise++;
      },
      (v: typeof invoiceFixture) => {
        v.invoice.totalPaise++;
      },
      (v: typeof invoiceFixture) => {
        v.payments.balancePaise--;
      },
      (v: typeof invoiceFixture) => {
        v.payments.paidPaise = -1;
      },
    ]) {
      const v = structuredClone(invoiceFixture);
      alter(v);
      expect(() => validateInvoiceExport(v)).toThrow();
    }
    const v = structuredClone(invoiceFixture);
    v.payments = {
      ...v.payments,
      paidPaise: 400000,
      balancePaise: 0,
      excessPaise: 50000,
    };
    expect(invoiceMessage(v)).toContain("Excess payment: ₹500");
  });
  it("refreshes payments without changing locked lines and supports rentals and invalid phone fallback", () => {
    const before = structuredClone(invoiceFixture),
      after = structuredClone(before);
    after.booking.type = "rental";
    after.payments = {
      ...after.payments,
      paidPaise: 200000,
      balancePaise: 150000,
    };
    expect(after.lines).toEqual(before.lines);
    expect(invoiceMessage(after)).toContain("Rental: Garden celebration");
    expect(invoiceMessage(after)).toContain("Balance: ₹1,500");
    expect(invoiceMessage(before)).toContain("Balance: ₹2,500");
    expect(invoiceWhatsAppHref(after)).toContain(
      "https://wa.me/919000000003?text=",
    );
    after.customer.phone = "invalid";
    expect(invoiceWhatsAppHref(after)).toBeNull();
  });
});

describe("branded PDF export", () => {
  const assets = {
    font: new Uint8Array(
      readFileSync("public/fonts/PlusJakartaSans-variable.ttf"),
    ),
    logo: new Uint8Array(readFileSync("public/golden-leaf-logo.png")),
  };
  it("creates actual A4 single-page and multipage PDFs from the same export snapshot", async () => {
    mkdirSync("tmp/pdfs", { recursive: true });
    const one = await renderInvoicePdf(invoiceFixture, assets);
    writeFileSync("tmp/pdfs/invoice-single.pdf", one);
    const pdf = await PDFDocument.load(one);
    expect(pdf.getTitle()).toContain("Golden Leaf Invoice");
    expect(pdf.getPageCount()).toBe(1);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(595);
    const many = structuredClone(invoiceFixture);
    many.lines = Array.from({ length: 75 }, (_, i) => ({
      ...many.lines[0],
      sourceId: `item-${i}`,
      description: `Item ${i + 1} - Long decorative item description with setup details and ${"unbroken".repeat(12)}`,
    }));
    many.invoice.totalPaise = many.lines.reduce((n, l) => n + l.amountPaise, 0);
    many.payments.balancePaise =
      many.invoice.totalPaise - many.payments.paidPaise;
    const multi = await renderInvoicePdf(many, assets);
    writeFileSync("tmp/pdfs/invoice-multipage.pdf", multi);
    expect((await PDFDocument.load(multi)).getPageCount()).toBeGreaterThan(2);
  }, 20000);
});
