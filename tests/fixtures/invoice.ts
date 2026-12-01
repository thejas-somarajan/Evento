import type { InvoiceExport } from "../../src/lib/invoices";

export const invoiceFixture: InvoiceExport = {
  exportId: "export-1",
  invoice: {
    id: "invoice-1",
    number: "GL-2026-000001",
    status: "issued",
    issuedAt: "2026-11-30T08:00:00Z",
    totalPaise: 350000,
    replacesInvoiceId: null,
  },
  seller: {
    businessName: "Golden Leaf",
    address: "12 Garden Road\nKozhikode, Kerala",
    phone: "+919000000001",
    email: "billing@example.com",
    paymentInstructions: "Please contact Golden Leaf to arrange payment.",
    terms:
      "Thank you for choosing Golden Leaf. Please quote the invoice number when paying.",
    revision: "profile-1",
  },
  customer: { name: "Sample Client", phone: "+919000000003" },
  booking: {
    id: "b",
    title: "Garden celebration",
    type: "event",
    startAt: "2026-12-05T05:30:00Z",
    endAt: "2026-12-05T10:30:00Z",
    venue: "Garden Hall, Kozhikode",
  },
  lines: [
    {
      kind: "stock",
      sourceId: "chairs",
      description: "Banquet chairs",
      quantity: 50,
      unitLabel: "piece",
      unitPricePaise: 5000,
      amountPaise: 250000,
    },
    {
      kind: "additional",
      sourceId: "labour",
      description: "Labour",
      quantity: 1,
      unitLabel: "job",
      unitPricePaise: 100000,
      amountPaise: 100000,
    },
  ],
  payments: {
    paidPaise: 100000,
    balancePaise: 250000,
    excessPaise: 0,
    asOf: "2026-11-30T08:15:00Z",
  },
};
