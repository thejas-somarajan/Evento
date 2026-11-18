// Demo data. Everything here is invented and is replaced with client data at kickoff (O5).
import { addDays, istIso, istYmd, monthKey, addMonths } from "./time";
import type { Booking, BookingItem, BookingStaff, Db, LedgerCategory, LedgerEntry, Photo, Slot, StockMovement, User } from "./types";

export const DEMO_GALLERY_TOKEN = "kf7Qm2xR9vTn4LpWc8ZsHd";
export const DEMO_PIN = "1234";

const SLOT_TIMES: Record<Slot, [string, string]> = { breakfast: ["06:00", "11:00"], lunch: ["11:00", "16:00"], dinner: ["16:00", "23:00"] };

/** A plain labelled image, so sample photos never look like real customer photos. */
export function samplePhoto(label: string, hue = 160) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,38%)"/><stop offset="1" stop-color="hsl(${(hue + 45) % 360},55%,62%)"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="640" cy="130" r="70" fill="#fff" fill-opacity=".18"/><circle cx="170" cy="480" r="130" fill="#fff" fill-opacity=".1"/><text x="400" y="295" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="600" fill="#fff">${label}</text><text x="400" y="345" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#fff" fill-opacity=".8">Sample photo</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const anniversaryPhotos = [
  ["Stage", 340, "anniversary-stage"],
  ["Couple's table", 20, "anniversary-table"],
  ["Dining hall", 200, "anniversary-dining"],
  ["Entrance decor", 280, "anniversary-entrance"],
  ["Lights at night", 250, "anniversary-lights"],
] as const;

const stockImages: Record<string, string> = {
  "i-chairs": "stock-chairs", "i-tables": "stock-tables", "i-vases": "stock-vases", "i-lights": "stock-led-par",
};

export function refreshDemoPhotos(db: Db): Db {
  const replacements = new Map(anniversaryPhotos.map(([label, hue, asset], index) => [
    `ph-${index + 1}`, { placeholder: samplePhoto(label, hue), asset },
  ]));
  return {
    ...db,
    stockItems: db.stockItems.map((item) => {
      const asset = stockImages[item.id];
      return asset && !item.photos ? { ...item, photos: [`/demo/${asset}.webp`] } : item;
    }),
    photos: db.photos.map((photo) => {
      const previous = replacements.get(photo.id);
      return photo.bookingId === "bk-past1" && photo.kind === "gallery" && previous?.placeholder === photo.src
        ? { ...photo, src: `/demo/${previous.asset}.webp` }
        : photo;
    }),
  };
}

export function buildSeed(now = new Date()): Db {
  const today = istYmd(now);
  const created = new Date(+now - 90 * 86_400_000).toISOString();
  const dayOfWeek = new Date(`${today}T12:00:00Z`).getUTCDay();
  const satOffset = ((6 - dayOfWeek + 7) % 7) || 7; // next Saturday: 7 Nov 2026 when run on 2 Nov
  const d = (n: number) => addDays(today, n);
  const ym = monthKey(today);

  const user = (id: string, name: string, n: number, role: User["role"], extra: Partial<User> = {}): User => ({
    id, name, phone: `90000000${String(n).padStart(2, "0")}`, pin: DEMO_PIN, role, status: "active", failedPins: 0, createdAt: created, ...extra,
  });
  const perm = (salary: number) => ({ workerType: "permanent" as const, monthlySalaryPaise: salary * 100 });
  const temp = { workerType: "temporary" as const };
  const users: User[] = [
    user("u-owner", "Anshad", 1, "owner"),
    user("u-manager", "Shaji Thomas", 2, "manager", { monthlySalaryPaise: 4000000 }),
    user("u-anil", "Anil Kumar", 3, "worker", perm(28000)),
    user("u-biju", "Biju Mathew", 4, "worker", perm(24000)),
    user("u-jomon", "Jomon Joseph", 5, "worker", perm(22000)),
    user("u-rahul", "Rahul Raj", 6, "worker", temp),
    user("u-suresh", "Suresh Babu", 7, "worker", temp),
    user("u-vishnu", "Vishnu Prasad", 8, "worker", temp),
    user("u-arun", "Arun Das", 9, "worker", temp),
    user("u-akhil", "Akhil Mohan", 10, "worker", { ...temp, status: "pending", createdAt: new Date(+now - 86_400_000).toISOString() }),
    user("u-nithin", "Nithin Paul", 11, "worker", { ...temp, status: "pending", createdAt: new Date(+now - 3_600_000 * 5).toISOString() }),
    user("u-deepak", "Deepak Menon", 12, "worker", { ...temp, status: "inactive" }),
  ];

  const roles = [
    { id: "r-setup", name: "Setup crew", active: true }, { id: "r-service", name: "Service", active: true },
    { id: "r-kitchen", name: "Kitchen", active: true }, { id: "r-driver", name: "Driver", active: true },
  ];

  const stockItems: Db["stockItems"] = [
    { id: "i-chairs", name: "Chairs", category: "Furniture", unit: "pcs", isSerialised: false, lowStockThreshold: 50, active: true },
    { id: "i-tables", name: "Tables", category: "Furniture", unit: "pcs", isSerialised: false, lowStockThreshold: 10, active: true },
    { id: "i-cloths", name: "Table cloths", category: "Linen", unit: "pcs", isSerialised: false, lowStockThreshold: 20, active: true },
    { id: "i-vases", name: "Centrepiece vases", category: "Decor", unit: "pcs", isSerialised: false, lowStockThreshold: 10, active: true },
    { id: "i-lights", name: "LED par lights", category: "Lighting", unit: "pcs", isSerialised: false, lowStockThreshold: 8, active: true },
    { id: "i-sound", name: "Sound system", category: "Audio", unit: "set", isSerialised: true, lowStockThreshold: 1, active: true },
    { id: "i-gen", name: "Generator 15 kVA", category: "Power", unit: "unit", isSerialised: true, lowStockThreshold: 1, active: true },
  ];
  const stockUnits = [
    { id: "su-1", stockItemId: "i-sound", code: "SND-1", label: "Sound system #1", status: "available" as const },
    { id: "su-2", stockItemId: "i-sound", code: "SND-2", label: "Sound system #2", status: "available" as const },
    { id: "su-3", stockItemId: "i-sound", code: "SND-3", label: "Sound system #3", status: "repair" as const },
    { id: "gu-1", stockItemId: "i-gen", code: "GEN-1", label: "Generator #1", status: "available" as const },
    { id: "gu-2", stockItemId: "i-gen", code: "GEN-2", label: "Generator #2", status: "available" as const },
  ];
  let mv = 0;
  const movement = (stockItemId: string, qtyDelta: number, reason: StockMovement["reason"], note: string, extra: Partial<StockMovement> = {}): StockMovement => ({
    id: `mv-${++mv}`, stockItemId, qtyDelta, reason, note, createdAt: created, createdBy: "u-owner", ...extra,
  });
  const movements: StockMovement[] = [
    movement("i-chairs", 402, "adjust", "Opening stock"), movement("i-tables", 62, "adjust", "Opening stock"),
    movement("i-cloths", 120, "adjust", "Opening stock"), movement("i-vases", 4, "adjust", "Opening stock"),
    movement("i-lights", 40, "adjust", "Opening stock"),
    ...stockUnits.map((u) => movement(u.stockItemId, 1, "adjust", `Opening stock, unit ${u.code}`, { stockUnitId: u.id })),
  ];

  const booking = (id: string, day: string, slot: Slot, fields: Partial<Booking> & Pick<Booking, "title" | "venueName">): Booking => ({
    id, type: "event", status: "confirmed", slot,
    startAt: istIso(day, SLOT_TIMES[slot][0]), endAt: istIso(day, SLOT_TIMES[slot][1]),
    venueAddress: `${fields.venueName}, Thodupuzha, Kerala`, mapUrl: `https://maps.google.com/?q=${encodeURIComponent(`${fields.venueName} Thodupuzha`)}`,
    customerName: "", customerPhone: "", headcount: 0, notes: "", createdAt: created, createdBy: "u-manager", ...fields,
  });
  const bookings: Booking[] = [
    booking("bk-overdue", d(-2), "lunch", { title: "Wedding: Joseph & Maria", venueName: "St. George Parish Hall", customerName: "Joseph Varghese", customerPhone: "9000000101", headcount: 250, notes: "Stage on the east side." }),
    booking("bk-today", d(0), "lunch", { title: "Housewarming: Kuriakose family", venueName: "Kuriakose Residence, Muttom", customerName: "Kuriakose P.", customerPhone: "9000000102", headcount: 80, notes: "Narrow road; use the small van." }),
    booking("bk-today-rental", d(0), "dinner", { type: "rental", title: "Stage lights rental: St. Mary's Church", venueName: "St. Mary's Church, Kaliyar", customerName: "Fr. Thomas", customerPhone: "9000000103", headcount: 0 }),
    booking("bk-rental", d(3), "breakfast", { type: "rental", title: "Table rental: Lions Club", venueName: "Lions Club Hall", customerName: "Sajan Jacob", customerPhone: "9000000104", headcount: 0 }),
    booking("bk-reception", d(satOffset), "lunch", { title: "Wedding Reception", venueName: "Grand Hall", venueAddress: "Grand Hall, Thodupuzha, Kerala", customerName: "George Philip", customerPhone: "9000000105", headcount: 400, notes: "Veg and non-veg counters." }),
    booking("bk-tentative", d(satOffset), "lunch", { status: "tentative", title: "Corporate Annual Day: Techno Valley", venueName: "Techno Valley Convention Centre", customerName: "Priya Nair", customerPhone: "9000000106", headcount: 120, notes: "Waiting on client approval." }),
    booking("bk-tentative2", d(9), "dinner", { status: "tentative", title: "Engagement: Alan & Sneha", venueName: "Riverside Auditorium", customerName: "Alan Mathew", customerPhone: "9000000107", headcount: 150 }),
    booking("bk-cancelled", d(12), "lunch", { status: "cancelled", title: "Birthday: Aarav", venueName: "Hotel Crown Plaza", customerName: "Vinod Pillai", customerPhone: "9000000108", headcount: 60 }),
    booking("bk-past1", d(-9), "dinner", { status: "completed", title: "Anniversary: Thomas & Reena", venueName: "Riverside Auditorium", customerName: "Thomas Kurian", customerPhone: "9000000109", headcount: 180 }),
    booking("bk-past2", d(-24), "lunch", { status: "completed", title: "Baptism: Baby Ann", venueName: "St. George Parish Hall", customerName: "Roy Abraham", customerPhone: "9000000110", headcount: 120 }),
    booking("bk-past3", d(-48), "lunch", { status: "completed", type: "rental", title: "Chair rental: Town Library", venueName: "Town Library", customerName: "Librarian's office", customerPhone: "9000000111" }),
    booking("bk-past4", d(-73), "dinner", { status: "completed", title: "Wedding: Nikhil & Anu", venueName: "Grand Hall", venueAddress: "Grand Hall, Thodupuzha, Kerala", customerName: "Nikhil Raj", customerPhone: "9000000112", headcount: 350 }),
  ];
  let bs = 0;
  const assign = (bookingId: string, userId: string, assignmentRoleId: string, isLead = false): BookingStaff => ({ id: `bs-${++bs}`, bookingId, userId, assignmentRoleId, isLead });
  const bookingStaff: BookingStaff[] = [
    assign("bk-overdue", "u-anil", "r-setup", true), assign("bk-overdue", "u-jomon", "r-driver"), assign("bk-overdue", "u-vishnu", "r-service"),
    assign("bk-today", "u-anil", "r-setup", true), assign("bk-today", "u-biju", "r-service"), assign("bk-today", "u-rahul", "r-service"), assign("bk-today", "u-jomon", "r-driver"), assign("bk-today", "u-vishnu", "r-kitchen"),
    assign("bk-today-rental", "u-anil", "r-driver"),
    assign("bk-reception", "u-anil", "r-setup", true), assign("bk-reception", "u-biju", "r-service"),
    assign("bk-reception", "u-rahul", "r-service"), assign("bk-reception", "u-suresh", "r-service"), assign("bk-reception", "u-vishnu", "r-kitchen"), assign("bk-reception", "u-arun", "r-kitchen"),
    assign("bk-past1", "u-anil", "r-setup", true), assign("bk-past1", "u-biju", "r-service"),
    assign("bk-past2", "u-biju", "r-setup", true), assign("bk-past4", "u-anil", "r-setup", true),
  ];

  let li = 0;
  const line = (bookingId: string, stockItemId: string, qty: number, extra: Partial<BookingItem> = {}): BookingItem => ({
    id: `li-${++li}`, bookingId, stockItemId, qty, unitIds: [], dispatchStatus: "pending", ...extra,
  });
  const sent = (day: string, by = "u-anil") => ({ dispatchStatus: "dispatched" as const, dispatchedAt: istIso(day, "08:30"), dispatchedBy: by });
  const done = (day: string) => ({ dispatchStatus: "returned" as const, dispatchedAt: istIso(day, "08:30"), dispatchedBy: "u-anil", releasedAt: istIso(day, "23:00") });
  const bookingItems: BookingItem[] = [
    line("bk-overdue", "i-chairs", 140, sent(d(-2))), line("bk-overdue", "i-tables", 15, sent(d(-2))),
    line("bk-overdue", "i-cloths", 15, sent(d(-2))), line("bk-overdue", "i-sound", 1, { ...sent(d(-2)), unitIds: ["su-1"] }),
    line("bk-today", "i-chairs", 60), line("bk-today", "i-tables", 8), line("bk-today", "i-gen", 1, { unitIds: ["gu-1"] }),
    line("bk-today-rental", "i-lights", 12, +now >= Date.parse(istIso(d(0), "08:30")) ? sent(d(0), "u-manager") : {}),
    line("bk-rental", "i-tables", 10), line("bk-rental", "i-cloths", 10),
    line("bk-reception", "i-chairs", 200, sent(d(0))), line("bk-reception", "i-tables", 25), line("bk-reception", "i-sound", 1, { unitIds: ["su-2"] }),
    line("bk-tentative", "i-chairs", 120), line("bk-tentative", "i-tables", 12),
    line("bk-past1", "i-chairs", 180, done(d(-9))), line("bk-past1", "i-tables", 20, done(d(-9))),
    line("bk-past2", "i-chairs", 120, done(d(-24))), line("bk-past2", "i-sound", 1, { ...done(d(-24)), unitIds: ["su-3"] }),
    line("bk-past3", "i-chairs", 50, done(d(-48))),
    line("bk-past4", "i-chairs", 340, done(d(-73))), line("bk-past4", "i-lights", 20, done(d(-73))),
  ];
  const pastLine = (bk: string, it: string) => bookingItems.find((l) => l.bookingId === bk && l.stockItemId === it)!;
  const returnOk = (l: BookingItem, damagedQty = 0, missingQty = 0, note?: string) => ({ id: `rl-${l.id}`, bookingItemId: l.id, returnedQty: l.qty - damagedQty - missingQty, damagedQty, missingQty, note });
  const returnLines = bookingItems.filter((l) => l.releasedAt).map((l) => {
    if (l === pastLine("bk-past1", "i-tables")) return returnOk(l, 2, 0, "Legs bent during unloading");
    if (l === pastLine("bk-past1", "i-chairs")) return returnOk(l, 0, 2, "Short by two after the count");
    if (l === pastLine("bk-past2", "i-sound")) return returnOk(l, 1, 0, "Amplifier not powering on");
    return returnOk(l);
  });
  const pastEnd = (id: string) => bookings.find((b) => b.id === id)!.endAt;
  movements.push(
    movement("i-tables", 2, "to_repair", "Legs bent during unloading", { bookingId: "bk-past1", createdAt: pastEnd("bk-past1") }),
    movement("i-chairs", -2, "missing", "Short by two after the count", { bookingId: "bk-past1", createdAt: pastEnd("bk-past1") }),
    movement("i-sound", 1, "to_repair", "Amplifier not powering on", { bookingId: "bk-past2", stockUnitId: "su-3", createdAt: pastEnd("bk-past2") }),
  );
  const checklists = ["bk-past1", "bk-past2", "bk-past3", "bk-past4"].map((bookingId) => ({
    id: `cl-${bookingId}`, bookingId, submittedBy: "u-anil", submittedAt: bookings.find((b) => b.id === bookingId)!.endAt,
  }));

  let le = 0;
  const entry = (category: LedgerCategory, rupees: number, entryDate: string, createdBy: string, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({
    id: `le-${++le}`, type: category === "Rental" || category === "Event management" ? "income" : "expense", category,
    amountPaise: rupees * 100, entryDate, createdAt: istIso(entryDate, "10:00"), createdBy, ...extra,
  });
  const fresh = new Date(+now - 2 * 3_600_000).toISOString();
  const ledger: LedgerEntry[] = [
    entry("Event management", 145000, d(-8), "u-manager", { bookingId: "bk-past1", note: "Received in full" }),
    entry("Event expense", 3200, d(-9), "u-biju", { bookingId: "bk-past1", note: "Flowers for stage" }),
    entry("Petrol", 1800, d(-9), "u-anil", { bookingId: "bk-past1", vehicleId: "v-van" }),
    entry("Event management", 92000, d(-23), "u-manager", { bookingId: "bk-past2" }),
    entry("Other", 6500, d(-24), "u-manager", { bookingId: "bk-past2", note: "Extra labour for loading" }),
    entry("Rental", 12000, d(-47), "u-manager", { bookingId: "bk-past3" }),
    entry("Event management", 265000, d(-72), "u-owner", { bookingId: "bk-past4" }),
    entry("Event expense", 18500, d(-73), "u-anil", { bookingId: "bk-past4", note: "Decor materials" }),
    entry("Petrol", 2600, d(-73), "u-anil", { bookingId: "bk-past4", vehicleId: "v-truck" }),
    entry("Purchase", 42000, d(-40), "u-owner", { note: "30 chairs from Kerala Furnishers" }),
    entry("Petrol", 2300, d(-30), "u-jomon", { vehicleId: "v-truck" }),
    entry("Petrol", 1500, d(-14), "u-jomon", { vehicleId: "v-van" }),
    entry("Petrol", 2150, d(-2), "u-jomon", { bookingId: "bk-overdue", vehicleId: "v-truck" }),
    entry("Other", 8200, d(-18), "u-manager", { note: "Godown electricity" }),
    entry("Temp wage", 1200, d(-9), "u-manager", { staffUserId: "u-rahul", bookingId: "bk-past1" }),
    entry("Temp wage", 1200, d(-9), "u-manager", { staffUserId: "u-suresh", bookingId: "bk-past1" }),
    entry("Temp wage", 1000, d(-24), "u-manager", { staffUserId: "u-vishnu", bookingId: "bk-past2" }),
    entry("Temp wage", 1000, d(-24), "u-manager", { staffUserId: "u-rahul", bookingId: "bk-past2" }),
    entry("Advance", 500, d(-5), "u-manager", { staffUserId: "u-rahul", note: "Advance before the reception" }),
    entry("Advance", 2000, d(-4), "u-owner", { staffUserId: "u-anil", note: "Festival advance" }),
    entry("Petrol", 1200, d(-1), "u-anil", { bookingId: "bk-reception", vehicleId: "v-van", note: "Advance trip to the venue" }),
    entry("Event expense", 850, d(0), "u-biju", { bookingId: "bk-reception", note: "Decor", createdAt: fresh }),
    entry("Rental", 18000, d(-1), "u-manager", { note: "Chairs for parish meeting" }),
  ];
  for (let m = -5; m <= -1; m++) {
    const month = addMonths(ym, m);
    const paid = `${month}-28`;
    (["u-manager", "u-anil", "u-biju", "u-jomon"] as const).forEach((id) => {
      const u = users.find((x) => x.id === id)!;
      ledger.push(entry("Salary", u.monthlySalaryPaise! / 100, paid, "u-owner", { staffUserId: id, note: "Monthly salary" }));
    });
    ledger.push(entry("Other", 7500 + (m + 6) * 900, `${month}-05`, "u-owner", { note: "Godown rent" }));
    ledger.push(entry("Event management", 60000 + (m + 6) * 18000, `${month}-12`, "u-owner", { note: "Small events (no booking linked)" }));
  }

  let at = 0;
  const attend = (userId: string, day: string, inT: string, outT?: string, bookingId?: string) => ({
    id: `at-${++at}`, userId, bookingId, checkInAt: istIso(day, inT), checkOutAt: outT ? istIso(day, outT) : undefined,
  });
  const attendance = [
    attend("u-anil", d(-2), "08:10", "19:30", "bk-overdue"), attend("u-jomon", d(-2), "08:25", "19:10", "bk-overdue"), attend("u-vishnu", d(-2), "09:00", "17:00", "bk-overdue"),
    attend("u-anil", d(-9), "13:00", "23:30", "bk-past1"), attend("u-biju", d(-9), "13:30", "23:15", "bk-past1"), attend("u-rahul", d(-9), "14:00", "23:00", "bk-past1"), attend("u-suresh", d(-9), "14:05", "23:00", "bk-past1"),
    attend("u-biju", d(-24), "08:00", "17:30", "bk-past2"), attend("u-vishnu", d(-24), "09:00", "17:00", "bk-past2"), attend("u-rahul", d(-24), "09:10", "17:00", "bk-past2"),
    attend("u-biju", d(-1), "09:00", "17:30"), attend("u-jomon", d(-1), "09:15", "18:00"), attend("u-anil", d(-1), "09:05", "17:45"),
    attend("u-suresh", d(-1), "16:30"), // open across midnight: ATT-03
    attend("u-jomon", d(0), "08:30", undefined, "bk-today"), attend("u-vishnu", d(0), "08:45", undefined, "bk-today"),
  ];
  const leave = [
    { id: "lv-1", userId: "u-jomon", fromDate: d(6), toDate: d(8), reason: "Family function", status: "pending" as const },
    { id: "lv-2", userId: "u-biju", fromDate: d(14), toDate: d(15), reason: "Hospital visit", status: "approved" as const, decidedBy: "u-manager" },
  ];

  let ph = 0;
  const photo = (bookingId: string, kind: Photo["kind"], label: string, hue: number, selected = false, extra: Partial<Photo> = {}): Photo => ({
    id: `ph-${++ph}`, bookingId, kind, src: samplePhoto(label, hue), uploadedBy: "u-anil", selected, createdAt: created, ...extra,
  });
  const photos: Photo[] = [
    ...anniversaryPhotos.map(([label, hue], index) => photo("bk-past1", "gallery", label, hue, index < 4)),
    photo("bk-past1", "work", "Setup in progress", 120),
    photo("bk-past1", "damage", "Bent table legs", 10, false, { returnLineId: "rl-" + pastLine("bk-past1", "i-tables").id }),
  ];

  return refreshDemoPhotos({
    seedDay: today, users, bookings, assignmentRoles: roles, bookingStaff, stockItems, stockUnits, movements, bookingItems,
    returnLines, checklists, attendance, leave, ledger, photos, companyAssets: [], tempExpenses: [], workerTasks: [],
    vehicles: [
      { id: "v-van", name: "Van", regNumber: "KL-38 1234", active: true },
      { id: "v-truck", name: "Truck", regNumber: "KL-38 5678", active: true },
    ],
    purchaseLines: [{ id: "pl-1", ledgerEntryId: "le-10", stockItemId: "i-chairs", qty: 30, ratePaise: 140000 }],
    galleryLinks: [{ bookingId: "bk-past1", token: DEMO_GALLERY_TOKEN, enabled: true }],
    alerts: [], dismissedAlerts: [], audit: [],
    settings: {
      slots: { breakfast: { start: "06:00", end: "11:00" }, lunch: { start: "11:00", end: "16:00" }, dinner: { start: "16:00", end: "23:00" } },
      notReturnedHours: 12,
    },
  });
}
