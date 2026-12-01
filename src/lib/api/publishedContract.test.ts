import { afterEach, describe, expect, it, vi } from "vitest";
import spec from "../../../Docs/openapi-v1.3.json";
import { invoiceContractResponse } from "./invoiceContract";
import { invoiceFixture } from "../../../tests/fixtures/invoice";
import { request } from "./client";
import { setAccessUser } from "../permissions";

afterEach(() => {
  setAccessUser(undefined);
  vi.unstubAllGlobals();
});

describe("published pricing/invoice integration", () => {
  it("uses the published Golden Leaf release with field-scoped nullability", () => {
    expect(spec.info.title).toBe("Golden Leaf Backend API");
    expect(spec.info.version).toBe("1.3.0");
    expect("nullable" in spec.components.schemas.ClientInvoiceSummary).toBe(
      false,
    );
    expect("nullable" in spec.components.schemas.ClientInvoiceDraft).toBe(
      false,
    );
    expect(
      spec.components.schemas.BookingClientInvoices.properties.current.nullable,
    ).toBe(true);
    expect(
      spec.components.schemas.BookingClientInvoices.properties.draft.nullable,
    ).toBe(true);
  });
  it("publishes every operation the current screens use", () => {
    const paths = spec.paths as Record<string, Record<string, unknown>>;
    for (const [path, methods] of [
      ["/pricing/stock-items/{itemId}", ["get", "patch"]],
      ["/pricing/price-types", ["get", "post"]],
      ["/pricing/price-types/{priceTypeId}", ["patch"]],
      ["/pricing/billing-profile", ["get", "put"]],
      ["/invoices", ["get"]],
      ["/invoices/draft", ["put"]],
      ["/invoices/draft/issue", ["post"]],
      ["/invoices/{invoiceId}/exports", ["post"]],
    ] as const)
      for (const method of methods)
        expect(paths[path][method], `${method} ${path}`).toBeDefined();
    expect(
      spec.components.schemas.SessionFeatures.properties.invoicingV1.type,
    ).toBe("boolean");
    expect(
      spec.components.schemas.SessionFeatures.properties.employeeAccessV3.type,
    ).toBe("boolean");
    expect(spec.components.schemas.StockClientPricePatch.required).toEqual([
      "unitPricePaise",
      "revision",
    ]);
    expect(
      spec.components.schemas.StockClientPricePatch.additionalProperties,
    ).toBe(false);
    expect(spec.components.schemas.MyPayroll.properties.payments.type).toBe(
      "array",
    );
  });
  it("accepts the authenticated export payload used by text and PDF", () => {
    expect(
      invoiceContractResponse("/invoices/invoice-1/exports", invoiceFixture),
    ).toEqual(invoiceFixture);
  });
  it("allows absent draft/current slots but rejects null issued/history/export records", () => {
    expect(
      invoiceContractResponse("/invoices?bookingId=b", {
        draft: null,
        current: null,
        history: [],
        allocationChanged: false,
      }),
    ).toEqual({
      draft: null,
      current: null,
      history: [],
      allocationChanged: false,
    });
    expect(() =>
      invoiceContractResponse("/invoices/draft/issue", null),
    ).toThrow();
    expect(() =>
      invoiceContractResponse("/invoices?bookingId=b", {
        draft: null,
        current: null,
        history: [null],
        allocationChanged: false,
      }),
    ).toThrow();
    expect(() =>
      invoiceContractResponse("/invoices/invoice-1/exports", {
        ...invoiceFixture,
        invoice: null,
      }),
    ).toThrow();
  });
  it("reports malformed invoice data as a contract error, preserving support diagnostics", async () => {
    setAccessUser({
      id: "owner",
      name: "Owner",
      phone: "+919000000001",
      role: "owner",
      workerType: null,
      status: "active",
      mustChangePassword: false,
      invoicingV1: true,
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ data: { ...invoiceFixture, invoice: null } }),
        {
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": "invoice-contract-check",
          },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      request("/invoices/invoice-1/exports", { method: "POST", body: {} }),
    ).rejects.toMatchObject({
      status: 502,
      code: "INVALID_RESPONSE",
      requestId: "invoice-contract-check",
      diagnostics: { source: "validation" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
