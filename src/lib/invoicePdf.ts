import { PDFDocument, rgb, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { inr } from "./format";
import { invoiceDate as fmtDateTime } from "./invoices";
import { validateInvoiceExport, type InvoiceExport } from "./invoices";

/** Render only the authenticated, validated server snapshot; never reprice here. */
export async function renderInvoicePdf(
  value: InvoiceExport,
  assets: { font: Uint8Array; logo: Uint8Array },
): Promise<Uint8Array> {
  validateInvoiceExport(value);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(assets.font, { subset: true });
  const logo = await pdf.embedPng(assets.logo);
  pdf.setTitle(`Golden Leaf Invoice ${value.invoice.number}`);
  pdf.setAuthor("Golden Leaf");
  pdf.setSubject(
    `Invoice export ${value.exportId}; payments as of ${value.payments.asOf}`,
  );
  const ink = rgb(0.12, 0.11, 0.1),
    muted = rgb(0.36, 0.34, 0.32);
  let page: PDFPage;
  let y = 0;
  let tableActive = false;
  const clean = (s: string) =>
    s
      .replace(/[\r\t]/g, " ")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const text = (s: string, x: number, at: number, size = 10, color = ink) => {
    // Unsupported glyphs fail explicitly rather than producing an unreadable invoice.
    page.drawText(clean(s), { x, y: at, font, size, color });
  };
  const wrap = (s: string, width: number, size = 10) => {
    const rows: string[] = [];
    for (const paragraph of clean(s).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (!word) continue;
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) {
          line = candidate;
          continue;
        }
        if (line) {
          rows.push(line);
          line = "";
        }
        for (const char of word) {
          if (line && font.widthOfTextAtSize(line + char, size) > width) {
            rows.push(line);
            line = "";
          }
          line += char;
        }
      }
      rows.push(line);
    }
    return rows;
  };
  const right = (s: string, end: number, at: number, width = 100) => {
    const size = Math.min(
      10,
      (10 * width) / Math.max(width, font.widthOfTextAtSize(s, 10)),
    );
    text(s, end - font.widthOfTextAtSize(s, size), at, size);
  };
  const tableHeader = () => {
    y -= 8;
    page.drawRectangle({
      x: 44,
      y: y - 7,
      width: 507,
      height: 25,
      color: rgb(0.94, 0.92, 0.97),
    });
    text("ITEM / ADDITIONAL CHARGE", 52, y, 9);
    right("QTY", 322, y, 40);
    right("UNIT PRICE", 434, y, 95);
    right("AMOUNT", 543, y);
    y -= 30;
  };
  const newPage = () => {
    page = pdf.addPage([595.28, 841.89]);
    const image = logo.scaleToFit(32, 44);
    page.drawImage(logo, {
      x: 44,
      y: 765,
      width: image.width,
      height: image.height,
    });
    text("Golden Leaf", 91, 786, 21);
    text("CLIENT INVOICE", 91, 768, 9, muted);
    y = 741;
    for (const row of wrap(value.invoice.number, 507, 12)) {
      text(row, 44, y, 12);
      y -= 17;
    }
    if (value.invoice.status === "superseded") {
      text("SUPERSEDED - historical invoice", 44, y, 10, rgb(0.7, 0.1, 0.1));
      y -= 18;
    }
    if (tableActive) tableHeader();
  };
  const room = (height: number) => {
    if (y - height < 64) newPage();
  };
  const paragraph = (s: string, size = 10, color = ink) => {
    for (const line of wrap(s, 507, size)) {
      room(size + 6);
      text(line, 44, y, size, color);
      y -= size + 6;
    }
    y -= 4;
  };
  newPage();
  paragraph(`Issued: ${fmtDateTime(value.invoice.issuedAt)}`, 9, muted);
  if (value.invoice.replacesInvoiceId)
    paragraph(
      "Replacement invoice - previous version retained in history.",
      9,
      muted,
    );
  if (value.seller.address) paragraph(value.seller.address);
  if (value.seller.phone || value.seller.email)
    paragraph(
      [value.seller.phone, value.seller.email].filter(Boolean).join(" | "),
      9,
      muted,
    );
  y -= 8;
  paragraph(`BILL TO: ${value.customer.name}`, 12);
  if (value.customer.phone) paragraph(value.customer.phone, 10, muted);
  paragraph(
    `${value.booking.type === "rental" ? "Rental" : "Event"}: ${value.booking.title}`,
    11,
  );
  paragraph(
    `${fmtDateTime(value.booking.startAt)} - ${fmtDateTime(value.booking.endAt)}`,
    9,
    muted,
  );
  if (value.booking.venue)
    paragraph(`Venue: ${value.booking.venue}`, 10, muted);
  room(70);
  tableActive = true;
  tableHeader();
  for (const line of value.lines) {
    const rows = wrap(`${line.description}\nPer ${line.unitLabel}`, 235);
    room(Math.min(rows.length * 15 + 26, 600));
    let first = true;
    for (const row of rows) {
      room(16);
      text(row, 52, y);
      if (first) {
        right(String(line.quantity), 322, y, 40);
        right(inr(line.unitPricePaise), 434, y, 95);
        right(inr(line.amountPaise), 543, y);
        first = false;
      }
      y -= 15;
    }
    y -= 9;
    page!.drawLine({
      start: { x: 44, y: y + 4 },
      end: { x: 551, y: y + 4 },
      thickness: 0.5,
      color: rgb(0.87, 0.85, 0.83),
    });
    y -= 12;
  }
  tableActive = false;
  room(135);
  y -= 12;
  for (const [label, amount] of [
    ["Invoice total", value.invoice.totalPaise],
    ["Paid", value.payments.paidPaise],
    ["Balance due", value.payments.balancePaise],
    ...(value.payments.excessPaise
      ? [["Excess payment", value.payments.excessPaise]]
      : []),
  ] as [string, number][]) {
    text(label, 310, y, 11);
    right(inr(amount), 543, y, 110);
    y -= 23;
  }
  paragraph(`Payments as of ${fmtDateTime(value.payments.asOf)}`, 9, muted);
  if (value.seller.paymentInstructions) {
    y -= 8;
    paragraph("PAYMENT INSTRUCTIONS", 10);
    paragraph(value.seller.paymentInstructions);
  }
  if (value.seller.terms) {
    y -= 8;
    paragraph("TERMS", 10);
    paragraph(value.seller.terms);
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    page = p;
    text(
      `Golden Leaf | ${value.invoice.number} | ${i + 1} / ${pages.length}`,
      44,
      30,
      8,
      muted,
    );
  });
  return pdf.save();
}

export async function invoicePdfFile(value: InvoiceExport): Promise<File> {
  const { invoiceFileName } = await import("./invoices");
  const load = async (path: string) => {
    const response = await fetch(path, { cache: "force-cache" });
    if (!response.ok)
      throw new Error("Invoice branding assets could not be loaded.");
    return new Uint8Array(await response.arrayBuffer());
  };
  const [font, logo] = await Promise.all([
    load("/fonts/PlusJakartaSans-variable.ttf"),
    load("/golden-leaf-logo.png"),
  ]);
  const bytes = await renderInvoicePdf(value, { font, logo });
  return new File([new Uint8Array(bytes)], invoiceFileName(value), {
    type: "application/pdf",
  });
}
