import { describe, expect, it } from "vitest";
import { bookingWhatsAppShare, whatsappPhoneDigits } from "./bookingWhatsApp";
import type { Booking, Schema } from "./api/types";
import { istIso } from "./time";

function fixture() {
  const booking: Booking = {
    id: "bk-today",
    type: "event",
    status: "confirmed",
    title: "Housewarming",
    slot: "lunch",
    startAt: istIso("2026-11-20", "11:00"),
    endAt: istIso("2026-11-20", "16:00"),
    venueName: "Hall",
    venueAddress: "Address",
    customerName: "Client",
    customerPhone: "9000000001",
    mapUrl: "",
    headcount: 20,
    notes: "",
    createdAt: "2026-11-01T00:00:00.000Z",
    createdBy: "owner",
  };
  const users = [
    { id: "owner", role: "owner", status: "active" },
    { id: "manager", role: "manager", status: "active" },
    { id: "u-anil", role: "worker", status: "active" },
  ] as Schema<"SessionUser">[];
  const db = {
    bookings: [booking],
    users,
    stockItems: [
      { id: "i-chairs", name: "Chairs", unit: "pcs" },
      { id: "i-tables", name: "Tables", unit: "pcs" },
    ],
    bookingItems: [
      {
        bookingId: booking.id,
        stockItemId: "i-chairs",
        qty: 10,
        releasedAt: undefined as string | undefined,
      },
      {
        bookingId: booking.id,
        stockItemId: "i-tables",
        qty: 2,
        releasedAt: undefined as string | undefined,
      },
    ],
  };
  const currentBooking = db.bookings.find((entry) => entry.id === "bk-today")!;
  const owner = db.users.find((user) => user.role === "owner")!;
  const manager = db.users.find((user) => user.role === "manager")!;
  const worker = db.users.find((user) => user.id === "u-anil")!;
  return { db, booking: currentBooking, owner, manager, worker };
}

describe("booking WhatsApp share", () => {
  it("normalizes Indian and country-coded numbers and avoids guessing incomplete numbers", () => {
    expect(whatsappPhoneDigits("90000-00001")).toBe("919000000001");
    expect(whatsappPhoneDigits("+91 (90000) 00001")).toBe("919000000001");
    expect(whatsappPhoneDigits("+1 (202) 555-0100")).toBe("12025550100");
    for (const phone of [
      "",
      "0000000000",
      "client 9000000001",
      "90000",
      "+91 99999999",
      "+1 202 555 0100 ext 5",
    ]) {
      expect(whatsappPhoneDigits(phone)).toBeNull();
    }
  });

  it("allows both office roles and labels the booking status accurately", () => {
    const { db, booking, owner, manager, worker } = fixture();
    expect(bookingWhatsAppShare(db, owner, booking)).toMatchObject({
      ready: true,
      message: expect.stringContaining("Status: Confirmed"),
    });
    expect(
      bookingWhatsAppShare(db, manager, { ...booking, status: "tentative" }),
    ).toMatchObject({
      ready: true,
      message: expect.stringContaining("Status: Tentative"),
    });
    expect(bookingWhatsAppShare(db, worker, booking)).toBeNull();
    expect(
      bookingWhatsAppShare(db, owner, { ...booking, status: "completed" }),
    ).toBeNull();
    expect(
      bookingWhatsAppShare(db, owner, { ...booking, status: "cancelled" }),
    ).toBeNull();
    expect(
      bookingWhatsAppShare(db, owner, { ...booking, type: "rental" }),
    ).toBeNull();
  });

  it("explains missing prerequisites independently and together", () => {
    const { db, booking, owner } = fixture();
    expect(
      bookingWhatsAppShare(db, owner, { ...booking, customerPhone: "bad" }),
    ).toMatchObject({
      ready: false,
      reason: expect.stringContaining("valid customer phone number"),
    });
    db.bookingItems = db.bookingItems.filter(
      (line) => line.bookingId !== booking.id,
    );
    expect(bookingWhatsAppShare(db, owner, booking)).toMatchObject({
      ready: false,
      reason: expect.stringContaining("Allocate at least one stock item"),
    });
    expect(
      bookingWhatsAppShare(db, owner, { ...booking, customerPhone: "" }),
    ).toMatchObject({
      ready: false,
      reason: expect.stringMatching(/phone number and allocate stock/),
    });
  });

  it("uses current allocations and round-trips the customer-facing text through the URL", () => {
    const { db, booking, manager } = fixture();
    booking.customerPhone = "+1 202 555-0100";
    booking.title = "Anu & José + Family";
    booking.venueName = "Riverside Hall";
    booking.venueAddress = "21 Hall Road";
    booking.notes = "Private crew instructions";
    booking.mapUrl = "https://maps.example.com/?q=Hall&floor=2";
    const chairs = db.bookingItems.find(
      (line) =>
        line.bookingId === booking.id && line.stockItemId === "i-chairs",
    )!;
    const tables = db.bookingItems.find(
      (line) =>
        line.bookingId === booking.id && line.stockItemId === "i-tables",
    )!;
    chairs.qty = 73;
    tables.releasedAt = booking.startAt;

    const share = bookingWhatsAppShare(db, manager, booking);
    if (!share?.ready) throw new Error("The booking should be shareable.");
    expect(share.recipient).toBe("+12025550100");
    const url = new URL(share.href);
    expect(url.origin + url.pathname).toBe("https://wa.me/12025550100");
    expect(url.searchParams.get("text")).toBe(share.message);
    expect(share.message).toContain("Event details: Anu & José + Family");
    expect(share.message).toContain(
      "Venue: Riverside Hall\nAddress: 21 Hall Road",
    );
    expect(share.message).toContain(
      "Map: https://maps.example.com/?q=Hall&floor=2",
    );
    expect(share.message).toContain("Chairs × 73 pcs");
    expect(share.message).not.toMatch(
      /Tables|Private crew instructions|gu-1|₹/,
    );
  });

  it("includes both dates for overnight events and skips invalid map links", () => {
    const { db, booking, owner } = fixture();
    booking.startAt = istIso("2026-12-31", "22:00");
    booking.endAt = istIso("2027-01-01", "01:00");
    booking.mapUrl = "javascript:alert(1)";
    const share = bookingWhatsAppShare(db, owner, booking);
    if (!share?.ready) throw new Error("The booking should be shareable.");
    expect(share.message).toContain("Starts: Thu 31 Dec 2026, 22:00 IST");
    expect(share.message).toContain("Ends: Fri 1 Jan 2027, 01:00 IST");
    expect(share.message).not.toContain("Map:");
  });
});
