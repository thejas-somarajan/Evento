import { describe, expect, it } from "vitest";

import { buildSeed, refreshDemoPhotos, samplePhoto } from "./seed";
import { ledgerForUser } from "./serializers";
import { availability, freeUnits, reservationWindow } from "./services/availability";
import { cancelBooking, confirmBooking, deleteBooking, setAllocation, setDispatched, updateBooking } from "./services/bookings";
import { submitChecklist } from "./services/checklist";
import { addEntry, bookingAccounts, voidEntry } from "./services/ledger";
import { byCategory } from "./services/reports";
import { istIso } from "./time";
import type { Booking, Db } from "./types";

const date = "2026-12-05";
const time = (hour: string, day = date) => istIso(day, hour);
const before = new Date(time("12:00", "2026-12-04"));
const stockId = "i-lights";
const user = (db: Db, id: string) => db.users.find((entry) => entry.id === `u-${id}`)!;

function fixture() {
  const db = buildSeed(before);
  const booking = db.bookings[0];
  db.bookings = [];
  db.bookingItems = [];
  const add = (id: string, type: Booking["type"], startAt: string, endAt: string, status: Booking["status"] = "confirmed") => {
    const entry = { ...booking, id, title: id, type, startAt, endAt, status };
    db.bookings.push(entry);
    return entry;
  };
  return { db, add, owner: user(db, "owner"), manager: user(db, "manager") };
}

describe("shared stock windows", () => {
  it("blocks events and rentals in either direction on the same date and rechecks date and type edits", () => {
    const { db, add, owner } = fixture();
    const event = add("Event", "event", time("12:00"), time("16:00"));
    const rental = add("Rental", "rental", time("07:00"), time("09:00"));
    expect(setAllocation(db, owner, event.id, stockId, 35, [], before).ok).toBe(true);
    expect(setAllocation(db, owner, rental.id, stockId, 10, [], before)).toMatchObject({ ok: false, shortages: [{ free: 5 }] });
    expect(cancelBooking(db, owner, event.id, before).ok).toBe(true);
    expect(setAllocation(db, owner, rental.id, stockId, 10, [], before).ok).toBe(true);

    const second = add("Second event", "event", time("12:00"), time("16:00"), "tentative");
    expect(setAllocation(db, owner, second.id, stockId, 35, [], before).ok).toBe(true);
    expect(confirmBooking(db, owner, second.id, before)).toMatchObject({ ok: false, shortages: [{ free: 30 }] });

    const later = add("Another rental", "rental", time("13:00"), time("16:00"));
    expect(setAllocation(db, owner, later.id, stockId, 35, [], before).ok).toBe(true);
    expect(updateBooking(db, owner, later.id, { type: "event" }, before).ok).toBe(false);
    expect(updateBooking(db, owner, later.id, { startAt: time("07:00") }, before).ok).toBe(false);
  });

  it("reserves each date touched by an overnight event and excludes its exact midnight end", () => {
    const { db, add, owner } = fixture();
    const overnight = add("Overnight", "event", time("23:00"), time("02:00", "2026-12-06"));
    expect(setAllocation(db, owner, overnight.id, stockId, 40, [], before).ok).toBe(true);
    expect(availability(db, stockId, time("21:00", "2026-12-06"), time("22:00", "2026-12-06"), before).available).toBe(0);
    expect(availability(db, stockId, time("00:00", "2026-12-07"), time("01:00", "2026-12-07"), before).available).toBe(40);
    expect(reservationWindow({ ...overnight, endAt: time("00:00", "2026-12-06") }).end).toBe(time("00:00", "2026-12-06"));
  });

  it("uses peak overlap for quantities and requires each serialised unit to be free for the entire window", () => {
    const { db, add, owner } = fixture();
    const morning = add("Morning", "rental", time("08:00"), time("12:00"));
    const afternoon = add("Afternoon", "rental", time("12:00"), time("17:00"));
    expect(setAllocation(db, owner, morning.id, stockId, 25, [], before).ok).toBe(true);
    expect(setAllocation(db, owner, afternoon.id, stockId, 20, [], before).ok).toBe(true);
    expect(availability(db, stockId, time("08:00"), time("17:00"), before)).toMatchObject({ allocated: 25, available: 15 });
    expect(setAllocation(db, owner, morning.id, "i-gen", 2, ["gu-1", "gu-1"], before).ok).toBe(false);
    expect(setAllocation(db, owner, morning.id, "i-gen", 1, ["gu-1"], before).ok).toBe(true);
    expect(setAllocation(db, owner, afternoon.id, "i-gen", 1, ["gu-2"], before).ok).toBe(true);
    expect(freeUnits(db, "i-gen", time("08:00"), time("17:00"), before)).toEqual([]);
  });

  it("starts a rental hold on early dispatch and keeps it held if overdue until it is checked in", () => {
    const { db, add, owner, manager } = fixture();
    const rental = add("Evening rental", "rental", time("18:00"), time("21:00"));
    const conflict = add("Morning rental", "rental", time("09:00"), time("12:00"));
    const pickup = new Date(time("10:00"));
    expect(setAllocation(db, owner, rental.id, stockId, 40, [], before).ok).toBe(true);
    expect(setAllocation(db, owner, conflict.id, stockId, 1, [], before).ok).toBe(true);
    const line = db.bookingItems.find((entry) => entry.bookingId === rental.id)!;
    expect(setDispatched(db, manager, line.id, true, pickup).ok).toBe(false);
    cancelBooking(db, manager, conflict.id, pickup);
    expect(setDispatched(db, manager, line.id, true, pickup).ok).toBe(true);
    expect(availability(db, stockId, time("11:00"), time("12:00"), pickup).available).toBe(0);

    const late = new Date(time("22:00"));
    expect(availability(db, stockId, time("08:00", "2026-12-06"), time("09:00", "2026-12-06"), late).available).toBe(0);
    expect(cancelBooking(db, manager, rental.id, late).ok).toBe(false);
    expect(deleteBooking(db, owner, rental.id).ok).toBe(false);
    expect(submitChecklist(db, manager, rental.id, [{ lineId: line.id, returned: 40, damaged: 0, missing: 0, photos: [] }], late).ok).toBe(true);
    expect(availability(db, stockId, time("08:00", "2026-12-06"), time("09:00", "2026-12-06"), late).available).toBe(40);
  });

  it("keeps an event's serviceable returns held through midnight without double counting damage or loss", () => {
    const { db, add, owner } = fixture();
    const event = add("Day event", "event", time("09:00"), time("15:00"));
    expect(setAllocation(db, owner, event.id, stockId, 40, [], before).ok).toBe(true);
    const lineId = db.bookingItems[0].id;
    const returned = new Date(time("12:00"));
    expect(submitChecklist(db, owner, event.id, [{ lineId, returned: 38, damaged: 1, missing: 1, photos: ["evidence"] }], returned).ok).toBe(true);
    expect(availability(db, stockId, time("20:00"), time("22:00"), returned)).toMatchObject({ onHand: 39, inRepair: 1, allocated: 38, available: 0 });
    expect(availability(db, stockId, time("08:00", "2026-12-06"), time("09:00", "2026-12-06"), returned)).toMatchObject({ onHand: 39, inRepair: 1, allocated: 0, available: 38 });
  });

  it("keeps only the serviceable serialised unit on the remaining event hold", () => {
    const { db, add, owner } = fixture();
    const event = add("Day event", "event", time("09:00"), time("15:00"));
    expect(setAllocation(db, owner, event.id, "i-gen", 2, ["gu-1", "gu-2"], before).ok).toBe(true);
    const returned = new Date(time("12:00"));
    const line = { lineId: db.bookingItems[0].id, returned: 1, damaged: 1, missing: 0, photos: ["evidence"] };
    expect(submitChecklist(db, owner, event.id, [{ ...line, damagedUnitIds: ["su-1"] }], returned).ok).toBe(false);
    expect(submitChecklist(db, owner, event.id, [{ ...line, damagedUnitIds: ["gu-1"] }], returned).ok).toBe(true);
    expect(availability(db, "i-gen", time("20:00"), time("21:00"), returned)).toMatchObject({ allocated: 1, inRepair: 1, available: 0 });
    expect(freeUnits(db, "i-gen", time("08:00", "2026-12-06"), time("09:00", "2026-12-06"), returned).map((unit) => unit.id)).toEqual(["gu-2"]);
  });
});

describe("booking receipts", () => {
  it("releases rental stock when returned early and records damage income only when separately received", () => {
    const { db, add, owner, manager } = fixture();
    const rental = add("Rental", "rental", time("18:00"), time("21:00"));
    expect(setAllocation(db, owner, rental.id, stockId, 12, [], before).ok).toBe(true);
    const receipt = { type: "income", category: "Damage payment", amountPaise: 2500, entryDate: date, bookingId: rental.id } as const;
    expect(addEntry(db, manager, receipt, before).ok).toBe(false);
    const lineId = db.bookingItems[0].id;
    const pickup = new Date(time("09:00"));
    const returned = new Date(time("12:00"));
    expect(setDispatched(db, owner, lineId, true, pickup).ok).toBe(true);
    expect(submitChecklist(db, owner, rental.id, [{ lineId, returned: 10, damaged: 1, missing: 1, photos: ["evidence"] }], returned).ok).toBe(true);
    expect(availability(db, stockId, time("18:00"), time("20:00"), returned)).toMatchObject({ onHand: 39, inRepair: 1, allocated: 0, available: 38 });
    expect(addEntry(db, owner, { ...receipt, category: "Rental", amountPaise: 12000 }, returned).ok).toBe(true);
    expect(addEntry(db, manager, { ...receipt, type: "expense", category: "Other", amountPaise: 4000 }, returned).ok).toBe(true);
    expect(bookingAccounts(db, rental.id)).toMatchObject({ income: 12000, expense: 4000, net: 8000, damagePayment: undefined });
    const paid = addEntry(db, owner, receipt, returned);
    expect(paid.ok).toBe(true);
    expect(bookingAccounts(db, rental.id)).toMatchObject({ income: 14500, expense: 4000, net: 10500, damagePayment: { amountPaise: 2500 } });
    expect(addEntry(db, manager, receipt, returned).ok).toBe(false);
    expect(ledgerForUser(db, manager).some((entry) => entry.category === "Damage payment")).toBe(false);
    if (!paid.ok || !paid.id) throw new Error("Damage payment was not saved");
    expect(voidEntry(db, owner, paid.id, "Correction", returned).ok).toBe(true);
    expect(bookingAccounts(db, rental.id).income).toBe(12000);
    expect(addEntry(db, manager, receipt, returned).ok).toBe(true);
  });

  it("records separate customer advances and keeps staff advances under expense", () => {
    const { db, add, owner, manager } = fixture();
    const event = add("Event", "event", time("12:00"), time("15:00"));
    const payment = { type: "income", category: "Event advance", amountPaise: 15000, entryDate: date, bookingId: event.id } as const;
    expect(addEntry(db, manager, payment, before).ok).toBe(true);
    expect(addEntry(db, owner, { ...payment, amountPaise: 20000 }, before).ok).toBe(true);
    expect(addEntry(db, owner, { ...payment, type: "expense" }, before).ok).toBe(false);
    expect(addEntry(db, owner, { ...payment, category: "Advance", staffUserId: "u-biju" }, before).ok).toBe(false);
    expect(addEntry(db, user(db, "biju"), payment, before).ok).toBe(false);
    expect(addEntry(db, owner, { ...payment, type: "expense", category: "Advance", staffUserId: "u-biju", bookingId: undefined }, before).ok).toBe(true);
    expect(bookingAccounts(db, event.id)).toMatchObject({ advances: 35000, income: 35000 });
    expect(byCategory(db, "2026-12")).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "income", category: "Event advance", total: 35000 }),
      expect.objectContaining({ type: "expense", category: "Advance" }),
    ]));
  });
});

it("refreshes only untouched sample images and preserves edits and removals", () => {
  const db = buildSeed(before);
  db.photos[0].src = samplePhoto("Stage", 340);
  db.photos[0].selected = false;
  db.photos[1].src = "/custom-user-image";
  db.photos = db.photos.filter((photo) => photo.id !== "ph-3");
  db.stockItems.find((item) => item.id === "i-chairs")!.photos = [];
  db.stockItems.find((item) => item.id === "i-vases")!.photos = undefined;
  const updated = refreshDemoPhotos(db);
  expect(updated.photos.find((photo) => photo.id === "ph-1")).toMatchObject({ src: "/demo/anniversary-stage.webp", selected: false });
  expect(updated.photos.find((photo) => photo.id === "ph-2")?.src).toBe("/custom-user-image");
  expect(updated.photos.find((photo) => photo.id === "ph-3")).toBeUndefined();
  expect(updated.stockItems.find((item) => item.id === "i-chairs")?.photos).toEqual([]);
  expect(updated.stockItems.find((item) => item.id === "i-vases")?.photos).toEqual(["/demo/stock-vases.webp"]);
});
