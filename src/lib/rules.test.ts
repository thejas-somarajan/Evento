import { describe, expect, it } from "vitest";
import { produce } from "immer";
import { buildSeed } from "./seed";
import { can, MATRIX, type Action } from "./policy";
import { assignedBookings, ledgerForUser } from "./serializers";
import { availability, freeUnits } from "./services/availability";
import { cancelBooking, confirmBooking, setAllocation, setDispatched, updateBooking, assignStaff } from "./services/bookings";
import { submitChecklist } from "./services/checklist";
import { addEntry, canEditOwn, deleteEntry, staffPay, tempPay, voidEntry } from "./services/ledger";
import { checkIn, checkOut, createUser, decideLeave, login, requestLeave } from "./services/people";
import { resolveRepair, saveItem, saveItemPhotos } from "./services/stock";
import { alertsFor } from "./services/alerts";
import { addPhotos, collectionPhotos, deletePhoto, galleryByToken, setGallery, toggleSelected } from "./services/photos";
import { DEMO_GALLERY_TOKEN } from "./seed";
import { nextStepFor } from "./services/guidance";
import type { Db, Result } from "./types";

const NOON = new Date("2026-11-02T06:30:00.000Z"); // 12:00 IST, Monday 2 Nov 2026
const fresh = () => buildSeed(NOON);
const u = (db: Db, id: string) => db.users.find((x) => x.id === id)!;
const b = (db: Db, id: string) => db.bookings.find((x) => x.id === id)!;

describe("seed", () => {
  it("places the reception on Sat 7 Nov 2026 as in the wireframe", () => {
    expect(b(fresh(), "bk-reception").startAt).toBe("2026-11-07T05:30:00.000Z");
  });
  it("has the stock totals the demo depends on", () => {
    const db = fresh();
    const r = b(db, "bk-reception");
    expect(availability(db, "i-chairs", r.startAt, r.endAt, NOON).onHand).toBe(400);
    expect(availability(db, "i-vases", r.startAt, r.endAt, NOON).onHand).toBe(4);
    expect(availability(db, "i-tables", r.startAt, r.endAt, NOON).inRepair).toBe(2);
  });
});

describe("availability (section 7)", () => {
  it("counts confirmed overlap and an event that is over but not returned", () => {
    const db = fresh(); const r = b(db, "bk-reception");
    const a = availability(db, "i-chairs", r.startAt, r.endAt, NOON, "bk-tentative");
    expect(a.allocated).toBe(340); // 200 reception + 140 still out from the overdue wedding
    expect(a.available).toBe(60);
    expect(a.holders.map((h) => h.bookingId).sort()).toEqual(["bk-overdue", "bk-reception"]);
  });
  it("tentative bookings never block stock", () => {
    const db = fresh(); const r = b(db, "bk-reception");
    const holders = availability(db, "i-chairs", r.startAt, r.endAt, NOON).holders.map((h) => h.bookingId);
    expect(holders).not.toContain("bk-tentative");
  });
  it("does not block a window that ends before an existing booking starts", () => {
    const db = fresh();
    const a = availability(db, "i-tables", "2026-11-06T00:00:00.000Z", "2026-11-06T05:00:00.000Z", NOON);
    expect(a.holders.map((h) => h.bookingId)).toEqual(["bk-overdue"]);
  });
  it("dispatch does not change availability", () => {
    const db = fresh(); const r = b(db, "bk-reception");
    const before = availability(db, "i-tables", r.startAt, r.endAt, NOON).available;
    const line = db.bookingItems.find((l) => l.bookingId === "bk-reception" && l.stockItemId === "i-tables")!;
    const next = produce(db, (d) => { setDispatched(d as Db, u(d as Db, "u-anil"), line.id, true, NOON); });
    expect(availability(next, "i-tables", r.startAt, r.endAt, NOON).available).toBe(before);
  });
  it("a serialised unit sits in one conflicting allocation only", () => {
    const db = fresh(); const r = b(db, "bk-reception");
    const ids = freeUnits(db, "i-sound", r.startAt, r.endAt, NOON, "bk-tentative").map((x) => x.id);
    expect(ids).toEqual([]); // #1 out, #2 on the reception, #3 in repair
  });
});

describe("confirm and time edits", () => {
  it("blocks confirmation and names the bookings holding the stock", () => {
    const db = fresh();
    const res = confirmBooking(db, u(db, "u-manager"), "bk-tentative", NOON);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const chairs = res.shortages!.find((s) => s.itemId === "i-chairs")!;
      expect(chairs.needed).toBe(120); expect(chairs.free).toBe(60);
      expect(chairs.holders.map((h) => h.bookingId).sort()).toEqual(["bk-overdue", "bk-reception"]);
    }
  });
  it("succeeds once the overdue checklist releases the stock", () => {
    const db = fresh(); const anil = u(db, "u-anil");
    const lines = db.bookingItems.filter((l) => l.bookingId === "bk-overdue").map((l) => ({ lineId: l.id, returned: l.qty, damaged: 0, missing: 0, photos: [] }));
    expect(submitChecklist(db, anil, "bk-overdue", lines, NOON).ok).toBe(true);
    expect(confirmBooking(db, u(db, "u-owner"), "bk-tentative", NOON).ok).toBe(true);
  });
  it("still confirms after checklist when today's lunch has ended unreturned", () => {
    const after4pm = new Date("2026-11-02T12:00:00.000Z");
    const db = fresh(); const anil = u(db, "u-anil");
    const lines = db.bookingItems.filter((l) => l.bookingId === "bk-overdue").map((l) => ({ lineId: l.id, returned: l.qty, damaged: 0, missing: 0, photos: [] }));
    submitChecklist(db, anil, "bk-overdue", lines, after4pm);
    expect(confirmBooking(db, u(db, "u-owner"), "bk-tentative", after4pm).ok).toBe(true);
  });
  it("re-checks items when a confirmed booking's time changes", () => {
    const db = fresh(); const r = b(db, "bk-today-rental");
    db.bookingItems.find((l) => l.bookingId === "bk-today-rental")!.qty = 40;
    db.bookingItems.push({ id: "x", bookingId: "bk-rental", stockItemId: "i-lights", qty: 5, unitIds: [], dispatchStatus: "pending" });
    const rental = b(db, "bk-rental");
    const res = updateBooking(db, u(db, "u-owner"), r.id, { startAt: rental.startAt, endAt: rental.endAt }, NOON);
    expect(res.ok).toBe(false);
  });
  it("allocation on a confirmed booking can't exceed availability", () => {
    const db = fresh();
    const res = setAllocation(db, u(db, "u-manager"), "bk-reception", "i-chairs", 300, [], NOON);
    expect(res.ok).toBe(false);
    expect(setAllocation(db, u(db, "u-manager"), "bk-reception", "i-chairs", 200, [], NOON).ok).toBe(false); // already dispatched
  });
  it("cancelling releases allocations", () => {
    const db = fresh();
    expect(cancelBooking(db, u(db, "u-manager"), "bk-reception", NOON).ok).toBe(true);
    const r = b(db, "bk-reception");
    expect(availability(db, "i-chairs", r.startAt, r.endAt, NOON).allocated).toBe(140);
  });
});

describe("checklist (section 7.1)", () => {
  const input = (db: Db) => db.bookingItems.filter((l) => l.bookingId === "bk-overdue").map((l) => ({ lineId: l.id, returned: l.qty, damaged: 0, missing: 0, photos: [] as string[] }));
  it("lines must balance", () => {
    const db = fresh(); const lines = input(db); lines[0].returned -= 1;
    expect(submitChecklist(db, u(db, "u-anil"), "bk-overdue", lines, NOON).ok).toBe(false);
  });
  it("needs a photo for damaged or missing", () => {
    const db = fresh(); const lines = input(db); lines[0].returned -= 1; lines[0].missing = 1;
    expect(submitChecklist(db, u(db, "u-anil"), "bk-overdue", lines, NOON).ok).toBe(false);
  });
  it("missing leaves stock, damaged goes to repair, repaired comes back", () => {
    const db = fresh(); const lines = input(db);
    lines[0].returned -= 5; lines[0].missing = 2; lines[0].damaged = 3; lines[0].photos = ["x"];
    expect(submitChecklist(db, u(db, "u-anil"), "bk-overdue", lines, NOON).ok).toBe(true);
    const S = "2030-01-01T00:00:00.000Z", E = "2030-01-02T00:00:00.000Z";
    const a = availability(db, "i-chairs", S, E, NOON);
    expect(a.onHand).toBe(398); expect(a.inRepair).toBe(3);
    expect(b(db, "bk-overdue").status).toBe("completed");
    expect(resolveRepair(db, u(db, "u-manager"), "i-chairs", 2, "repaired").ok).toBe(true);
    expect(resolveRepair(db, u(db, "u-manager"), "i-chairs", 1, "write_off").ok).toBe(true);
    const c = availability(db, "i-chairs", S, E, NOON);
    expect(c.onHand).toBe(397); expect(c.inRepair).toBe(0);
  });
  it("lead powers end when the booking completes", () => {
    const db = fresh(); const anil = u(db, "u-anil");
    expect(can(db, anil, "checklist.submit", b(db, "bk-overdue"))).toBe(true);
    submitChecklist(db, anil, "bk-overdue", input(db), NOON);
    expect(can(db, anil, "checklist.submit", b(db, "bk-overdue"))).toBe(false);
  });
});

describe("permission matrix (section 2.1)", () => {
  const db = fresh();
  it("Owner, Manager and Temp columns match", () => {
    (Object.keys(MATRIX) as Action[]).forEach((a) => {
      const booking = a === "gallery.upload" ? b(db, "bk-today") : undefined;
      expect(can(db, u(db, "u-owner"), a, booking), `owner ${a}`).toBe(MATRIX[a][0]);
      expect(can(db, u(db, "u-manager"), a, booking), `manager ${a}`).toBe(MATRIX[a][1]);
      expect(can(db, u(db, "u-rahul"), a, booking), `temp ${a}`).toBe(MATRIX[a][4]);
    });
  });
  it("Lead column applies only on the booking they lead", () => {
    const lead = b(db, "bk-today"), other = b(db, "bk-past2");
    (["dispatch.tick", "checklist.submit", "photo.upload"] as Action[]).forEach((a) => {
      expect(can(db, u(db, "u-anil"), a, lead)).toBe(true);
      expect(can(db, u(db, "u-biju"), a, lead)).toBe(false);
      expect(can(db, u(db, "u-anil"), a, other)).toBe(false);
    });
    expect(can(db, u(db, "u-anil"), "gallery.manage", lead)).toBe(false);
    expect(can(db, u(db, "u-anil"), "booking.customer", lead)).toBe(false);
  });
  it("a temp can't be lead and a booking keeps one lead", () => {
    const d = fresh();
    expect(assignStaff(d, u(d, "u-manager"), "bk-today", "u-rahul", "r-service", true).ok).toBe(false);
    assignStaff(d, u(d, "u-manager"), "bk-today", "u-biju", "r-service", true);
    expect(d.bookingStaff.filter((s) => s.bookingId === "bk-today" && s.isLead).map((s) => s.userId)).toEqual(["u-biju"]);
  });
  it("workers get no customer fields and only assigned, non-tentative bookings", () => {
    const list = assignedBookings(db, u(db, "u-rahul"));
    expect(list.map((x) => x.id)).toContain("bk-today");
    expect(list.map((x) => x.id)).not.toContain("bk-overdue");
    const text = JSON.stringify(list);
    ["customerName", "customerPhone", "Kuriakose P.", "9000000102", "Housewarming"].forEach((s) => expect(text).not.toContain(s));
  });
  it("ledger visibility follows LEDG-06 and LEDG-08", () => {
    expect(ledgerForUser(db, u(db, "u-manager")).every((e) => e.createdBy === "u-manager")).toBe(true);
    expect(ledgerForUser(db, u(db, "u-biju")).every((e) => e.createdBy === "u-biju")).toBe(true);
    expect(ledgerForUser(db, u(db, "u-rahul"))).toEqual([]);
    expect(ledgerForUser(db, u(db, "u-owner")).length).toBe(db.ledger.length);
  });
});

describe("ledger", () => {
  const today = "2026-11-02";
  it("petrol needs a vehicle and bill; event expense needs an assigned booking and bill", () => {
    const db = fresh(); const biju = u(db, "u-biju");
    const go = (extra: object): Result => addEntry(db, biju, { type: "expense", category: "Petrol", amountPaise: 1000, entryDate: today, ...extra } as never, NOON);
    expect(go({}).ok).toBe(false);
    expect(go({ vehicleId: "v-van" }).ok).toBe(false);
    expect(go({ vehicleId: "v-van", billPhoto: "x" }).ok).toBe(true);
    const ev = (extra: object): Result => addEntry(db, biju, { type: "expense", category: "Event expense", amountPaise: 1000, entryDate: today, billPhoto: "x", ...extra } as never, NOON);
    expect(ev({ bookingId: "bk-overdue" }).ok).toBe(false);
    expect(ev({ bookingId: "bk-today" }).ok).toBe(true);
  });
  it("temps can't log expenses and workers can't add income", () => {
    const db = fresh();
    expect(addEntry(db, u(db, "u-rahul"), { type: "expense", category: "Petrol", amountPaise: 1000, entryDate: today, vehicleId: "v-van", billPhoto: "x" }, NOON).ok).toBe(false);
    expect(addEntry(db, u(db, "u-biju"), { type: "income", category: "Rental", amountPaise: 1000, entryDate: today }, NOON).ok).toBe(false);
  });
  it("a purchase adds stock, a worker's event expense doesn't, and voiding reverses it", () => {
    const db = fresh(); const S = "2030-01-01T00:00:00.000Z", E = "2030-01-02T00:00:00.000Z";
    const res = addEntry(db, u(db, "u-owner"), { type: "expense", category: "Purchase", amountPaise: 50000, entryDate: today, purchaseLines: [{ stockItemId: "i-vases", qty: 10, ratePaise: 5000 }] }, NOON);
    expect(res.ok).toBe(true);
    expect(availability(db, "i-vases", S, E, NOON).onHand).toBe(14);
    addEntry(db, u(db, "u-biju"), { type: "expense", category: "Event expense", amountPaise: 900, entryDate: today, bookingId: "bk-today", billPhoto: "x" }, NOON);
    expect(availability(db, "i-vases", S, E, NOON).onHand).toBe(14);
    if (res.ok) voidEntry(db, u(db, "u-owner"), res.id!, "Wrong bill", NOON);
    expect(availability(db, "i-vases", S, E, NOON).onHand).toBe(4);
  });
  it("own entries can be edited for 24 hours only", () => {
    const db = fresh(); const biju = u(db, "u-biju");
    const res = addEntry(db, biju, { type: "expense", category: "Petrol", amountPaise: 1000, entryDate: today, vehicleId: "v-van", billPhoto: "x" }, NOON);
    const id = (res as { id: string }).id;
    const e = db.ledger.find((x) => x.id === id)!;
    expect(canEditOwn(e, biju, new Date(+NOON + 23 * 3_600_000))).toBe(true);
    expect(canEditOwn(e, biju, new Date(+NOON + 25 * 3_600_000))).toBe(false);
    expect(deleteEntry(db, biju, id, new Date(+NOON + 25 * 3_600_000)).ok).toBe(false);
    expect(canEditOwn(e, u(db, "u-anil"), NOON)).toBe(false);
  });
  it("manager gives advances to temps only (O1), and pay views add up", () => {
    const db = fresh();
    expect(addEntry(db, u(db, "u-manager"), { type: "expense", category: "Advance", amountPaise: 1000, entryDate: today, staffUserId: "u-anil" }, NOON).ok).toBe(false);
    expect(addEntry(db, u(db, "u-manager"), { type: "expense", category: "Advance", amountPaise: 1000, entryDate: today, staffUserId: "u-rahul" }, NOON).ok).toBe(true);
    expect(tempPay(db, "u-rahul")).toEqual({ wages: 220000, advances: 51000, balance: 169000 });
    const anil = staffPay(db, u(db, "u-anil"), "2026-10");
    expect(anil.paid).toBe(2800000); expect(anil.balance).toBe(-200000);
  });
});

describe("attendance, login, alerts, gallery", () => {
  it("allows one open check-in and requires a choice between two bookings", () => {
    const db = fresh(); const anil = u(db, "u-anil");
    expect(checkIn(db, anil, undefined, NOON).ok).toBe(false);
    expect(checkIn(db, anil, "bk-today", NOON).ok).toBe(true);
    expect(checkIn(db, anil, "bk-today", NOON).ok).toBe(false);
    expect(checkOut(db, anil, NOON).ok).toBe(true);
  });
  it("locks after five wrong PINs", () => {
    const db = fresh();
    for (let i = 0; i < 5; i++) login(db, "9000000001", "0000", NOON);
    expect(login(db, "9000000001", "1234", NOON).ok).toBe(false);
    expect(login(db, "9000000001", "1234", new Date(+NOON + 16 * 60_000)).ok).toBe(true);
  });
  it("filters alerts by role", () => {
    const db = fresh();
    const owner = alertsFor(db, u(db, "u-owner"), NOON).map((a) => a.kind);
    ["Not returned", "Low stock", "Open check-in", "Approval"].forEach((k) => expect(owner).toContain(k));
    expect(alertsFor(db, u(db, "u-anil"), NOON).map((a) => a.kind)).toEqual(["Not returned"]);
    expect(alertsFor(db, u(db, "u-biju"), NOON)).toEqual([]);
    expect(JSON.stringify(alertsFor(db, u(db, "u-anil"), NOON))).not.toContain("Joseph");
  });
  it("not-returned waits for 12 hours after the end time", () => {
    const db = fresh(); const t = b(db, "bk-today");
    const at = (h: number) => new Date(+new Date(t.endAt) + h * 3_600_000);
    const has = (n: Date) => alertsFor(db, u(db, "u-owner"), n).some((a) => a.id === "nr-bk-today");
    expect(has(at(11))).toBe(false); expect(has(at(12))).toBe(true);
  });
  it("gallery shows selected photos and no personal data; the link can be turned off", () => {
    const db = fresh(); const g = galleryByToken(db, DEMO_GALLERY_TOKEN)!;
    expect(g.photos.length).toBe(4);
    const text = JSON.stringify({ title: g.title, date: g.date });
    expect(text).not.toContain("9000000109");
    setGallery(db, u(db, "u-owner"), "bk-past1", "off");
    expect(galleryByToken(db, DEMO_GALLERY_TOKEN)).toBeNull();
    setGallery(db, u(db, "u-owner"), "bk-past1", "regenerate");
    expect(galleryByToken(db, DEMO_GALLERY_TOKEN)).toBeNull();
  });
});

describe("stock photos and event collections", () => {
  it("keeps stock photos optional and limits editing to stock managers", () => {
    const db = fresh();
    const manager = u(db, "u-manager");
    const input = { name: "Decor", category: "Stage", unit: "pcs", isSerialised: false, lowStockThreshold: 1 };
    const plain = saveItem(db, manager, input);
    const illustrated = saveItem(db, manager, { ...input, name: "Backdrop", photos: ["first", "second"] });
    expect(plain.ok && db.stockItems.find((item) => item.id === plain.id)?.photos).toBeUndefined();
    if (!illustrated.ok || !illustrated.id) throw new Error("Stock creation failed");
    const stock = db.stockItems.find((item) => item.id === illustrated.id)!;
    expect(stock.photos).toEqual(["first", "second"]);
    expect(saveItemPhotos(db, u(db, "u-biju"), stock.id, ["another"]).ok).toBe(false);
    expect(saveItemPhotos(db, u(db, "u-owner"), stock.id, ["second"]).ok).toBe(true);
    expect(stock.photos).toEqual(["second"]);
  });

  it("accepts batches from assigned permanent staff on confirmed and completed events", () => {
    const db = fresh();
    const lead = u(db, "u-anil");
    const permanent = u(db, "u-biju");
    expect(addPhotos(db, lead, "bk-today", "gallery", ["first"]).ok).toBe(true);
    expect(addPhotos(db, permanent, "bk-past1", "gallery", ["second", "third"]).ok).toBe(true);
    const staffPhotos = collectionPhotos(db, "bk-past1").slice(-2);
    expect(staffPhotos.map(({ src, selected, uploadedBy }) => ({ src, selected, uploadedBy }))).toEqual([
      { src: "second", selected: false, uploadedBy: permanent.id },
      { src: "third", selected: false, uploadedBy: permanent.id },
    ]);
    expect(addPhotos(db, permanent, "bk-today", "gallery", ["valid", ""]).ok).toBe(false);
    expect(addPhotos(db, permanent, "bk-past4", "gallery", ["unassigned"]).ok).toBe(false);
    expect(addPhotos(db, u(db, "u-rahul"), "bk-today", "gallery", ["temporary"]).ok).toBe(false);
    expect(addPhotos(db, lead, "bk-today-rental", "gallery", ["rental"]).ok).toBe(false);
    expect(addPhotos(db, { ...permanent, status: "inactive" }, "bk-past1", "gallery", ["inactive"]).ok).toBe(false);
    expect(collectionPhotos(db, "bk-today").map((photo) => photo.src)).toEqual(["first"]);
    expect(toggleSelected(db, lead, staffPhotos[0].id).ok).toBe(false);
    expect(deletePhoto(db, permanent, staffPhotos[0].id).ok).toBe(false);
  });

  it("lets owners and managers curate and rotate links while excluding other photo types", () => {
    const db = fresh();
    const owner = u(db, "u-owner");
    const manager = u(db, "u-manager");
    const id = "bk-past2";
    expect(setGallery(db, owner, "bk-today", "on").ok).toBe(false);
    expect(setGallery(db, manager, id, "on").ok).toBe(false);
    expect(addPhotos(db, manager, id, "gallery", ["chosen", "private"]).ok).toBe(true);
    expect(addPhotos(db, owner, id, "work", ["work"]).ok).toBe(true);
    const [chosen] = collectionPhotos(db, id);
    const work = db.photos.find((photo) => photo.src === "work")!;
    expect(toggleSelected(db, manager, work.id).ok).toBe(false);
    expect(toggleSelected(db, manager, chosen.id).ok).toBe(true);
    expect(setGallery(db, manager, id, "on").ok).toBe(true);
    const link = db.galleryLinks.find((entry) => entry.bookingId === id)!;
    const first = link.token;
    expect(galleryByToken(db, first)?.photos.map((photo) => photo.src)).toEqual(["chosen"]);
    expect(galleryByToken(fresh(), first)).toBeNull();
    expect(setGallery(db, owner, id, "regenerate").ok).toBe(true);
    expect(link.token).not.toEqual(first);
    expect(galleryByToken(db, first)).toBeNull();
    const second = link.token;
    expect(toggleSelected(db, owner, chosen.id).ok).toBe(true);
    expect(galleryByToken(db, second)).toBeNull();
    expect(toggleSelected(db, manager, chosen.id).ok).toBe(true);
    expect(setGallery(db, owner, id, "on").ok).toBe(true);
    const third = link.token;
    expect(third).not.toEqual(second);
    expect(deletePhoto(db, manager, chosen.id).ok).toBe(true);
    expect(galleryByToken(db, third)).toBeNull();
  });

  it("can publish directly from a completed booking with unselected event photos", () => {
    const db = fresh();
    const manager = u(db, "u-manager");
    const worker = u(db, "u-biju");
    const completed = "bk-past2";
    addPhotos(db, manager, completed, "work", ["internal"]);
    expect(setGallery(db, manager, completed, "publish-all").ok).toBe(false);
    addPhotos(db, worker, completed, "gallery", ["first", "second"]);
    addPhotos(db, worker, "bk-today", "gallery", ["in progress"]);
    expect(setGallery(db, manager, "bk-today", "publish-all").ok).toBe(false);
    expect(setGallery(db, worker, completed, "publish-all").ok).toBe(false);
    expect(collectionPhotos(db, completed).every((photo) => !photo.selected)).toBe(true);
    expect(setGallery(db, manager, completed, "publish-all").ok).toBe(true);
    const link = db.galleryLinks.find((entry) => entry.bookingId === completed)!;
    expect(galleryByToken(db, link.token)?.photos.map((photo) => photo.src)).toEqual(["first", "second"]);
  });
});

describe("next step guide", () => {
  const step = (db: Db, id: string) => nextStepFor(db, b(db, id), NOON);
  it("follows the booking through its life", () => {
    const db = fresh();
    expect(step(db, "bk-tentative2").label).toBe("Add stock");
    expect(step(db, "bk-tentative").confirm).toBe(true);
    expect(step(db, "bk-reception").label).toBe("Open dispatch");
    expect(step(db, "bk-overdue").tab).toBe("checklist");
    expect(step(db, "bk-past1").state).toBe("done");
    expect(step(db, "bk-cancelled").state).toBe("stopped");
  });
  it("asks for income on a completed booking that has none", () => {
    const db = fresh(); db.ledger = db.ledger.filter((e) => e.bookingId !== "bk-past1");
    expect(step(db, "bk-past1").tab).toBe("money");
  });
  it("asks for staff, then a lead, on an event", () => {
    const db = fresh(); db.bookingStaff = db.bookingStaff.filter((s) => s.bookingId !== "bk-rental" && s.bookingId !== "bk-reception");
    expect(step(db, "bk-reception").tab).toBe("staff");
    db.bookingStaff.push({ id: "x", bookingId: "bk-reception", userId: "u-biju", assignmentRoleId: "r-service", isLead: false });
    expect(step(db, "bk-reception").label).toBe("Choose lead");
  });
});

describe("Owner adds users with a password (N11)", () => {
  const input = { name: "New Temp", phone: "9000000050", password: "event#99", role: "worker" as const, workerType: "temporary" as const };
  it("adds a temp who is active at once and logs in with the password", () => {
    const db = fresh(); const r = createUser(db, u(db, "u-owner"), input);
    expect(r.ok).toBe(true);
    const made = db.users.find((x) => x.phone === input.phone)!;
    expect(made.status).toBe("active"); expect(made.monthlySalaryPaise).toBeUndefined();
    expect(login(db, input.phone, "event#99", NOON).ok).toBe(true);
    expect(login(db, input.phone, "wrong-one", NOON).ok).toBe(false);
    expect(can(db, made, "reports.view")).toBe(false);
  });
  it("adds Managers and permanent workers too", () => {
    const db = fresh(); const owner = u(db, "u-owner");
    expect(createUser(db, owner, { ...input, role: "manager", workerType: undefined }).ok).toBe(true);
    expect(db.users.find((x) => x.phone === input.phone)!.workerType).toBeUndefined();
    expect(createUser(db, owner, { ...input, phone: "9000000051", workerType: "permanent", monthlySalaryPaise: 100 }).ok).toBe(true);
    expect(db.users.find((x) => x.phone === "9000000051")!.monthlySalaryPaise).toBe(100);
  });
  it("only the Owner can add, with a valid unique phone and password", () => {
    const db = fresh(); const owner = u(db, "u-owner");
    expect(createUser(db, u(db, "u-manager"), input).ok).toBe(false);
    expect(createUser(db, owner, { ...input, password: "abc" }).ok).toBe(false);
    expect(createUser(db, owner, { ...input, phone: "123" }).ok).toBe(false);
    expect(createUser(db, owner, { ...input, phone: "9000000001" }).ok).toBe(false);
  });
  it("the owner is named Anshad", () => expect(u(fresh(), "u-owner").name).toBe("Anshad"));
});

describe("Owner has no attendance or leave of their own (N12)", () => {
  it("can't check in, check out or request leave", () => {
    const db = fresh(); const owner = u(db, "u-owner");
    expect(checkIn(db, owner, undefined, NOON).ok).toBe(false);
    expect(checkOut(db, owner, NOON).ok).toBe(false);
    expect(requestLeave(db, owner, "2026-11-20", "2026-11-21", "Trip").ok).toBe(false);
  });
  it("still reviews staff attendance and decides leave", () => {
    const db = fresh(); const owner = u(db, "u-owner");
    expect(can(db, owner, "attendance.editAny")).toBe(true);
    expect(decideLeave(db, owner, "lv-1", true).ok).toBe(true);
  });
  it("leaves staff as they were", () => {
    const db = fresh();
    expect(checkIn(db, u(db, "u-manager"), undefined, NOON).ok).toBe(true);
    expect(requestLeave(db, u(db, "u-biju"), "2026-11-20", "2026-11-21", "Trip").ok).toBe(true);
    expect(requestLeave(db, u(db, "u-rahul"), "2026-11-20", "2026-11-21", "Trip").ok).toBe(false);
  });
});
