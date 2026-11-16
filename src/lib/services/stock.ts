import { uid } from "../format";
import { can } from "../policy";
import type { Db, Result, StockItem, User } from "../types";
import { inRepair, onHand } from "./availability";
import { audit, denied, fail } from "./util";

export function saveItem(db: Db, actor: User, input: Omit<StockItem, "id" | "active"> & { id?: string; openingQty?: number }): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  if (!input.name.trim()) return fail("Enter an item name.");
  const { openingQty, id: existingId, ...fields } = input;
  if (existingId) {
    const it = db.stockItems.find((i) => i.id === existingId);
    if (!it) return fail("Item not found.");
    Object.assign(it, { ...fields, isSerialised: it.isSerialised });
    audit(db, actor, "update", "stock_item", it.id, `Edited ${it.name}`);
    return { ok: true, id: it.id };
  }
  const id = uid("it");
  db.stockItems.push({ ...fields, id, active: true });
  if (!fields.isSerialised && openingQty) {
    db.movements.push({ id: uid("mv"), stockItemId: id, qtyDelta: openingQty, reason: "adjust", note: "Opening stock", createdAt: new Date().toISOString(), createdBy: actor.id });
  }
  audit(db, actor, "create", "stock_item", id, `Added ${fields.name}`);
  return { ok: true, id };
}

export function saveItemPhotos(db: Db, actor: User, itemId: string, photos: string[]): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  const item = db.stockItems.find((entry) => entry.id === itemId);
  if (!item) return fail("Item not found.");
  item.photos = photos;
  return { ok: true };
}

export function addUnit(db: Db, actor: User, itemId: string, code: string, label: string): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  if (!code.trim()) return fail("Enter a unit code.");
  const id = uid("un");
  db.stockUnits.push({ id, stockItemId: itemId, code, label, status: "available" });
  db.movements.push({ id: uid("mv"), stockItemId: itemId, stockUnitId: id, qtyDelta: 1, reason: "adjust", note: `Added unit ${code}`, createdAt: new Date().toISOString(), createdBy: actor.id });
  audit(db, actor, "create", "stock_unit", id, `Added unit ${code}`);
  return { ok: true, id };
}

export function adjustStock(db: Db, actor: User, itemId: string, delta: number, note: string): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  if (!Number.isInteger(delta) || delta === 0) return fail("Enter a whole number, positive or negative.");
  if (!note.trim()) return fail("Enter a reason for the adjustment.");
  if (onHand(db, itemId) + delta < inRepair(db, itemId)) return fail("That would take on-hand below what is in repair.");
  db.movements.push({ id: uid("mv"), stockItemId: itemId, qtyDelta: delta, reason: "adjust", note, createdAt: new Date().toISOString(), createdBy: actor.id });
  audit(db, actor, "adjust", "stock_item", itemId, `Adjusted by ${delta}: ${note}`);
  return { ok: true };
}

/** STOCK-05: quantity items. */
export function resolveRepair(db: Db, actor: User, itemId: string, qty: number, outcome: "repaired" | "write_off"): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  if (!Number.isInteger(qty) || qty <= 0) return fail("Enter a quantity above zero.");
  if (qty > inRepair(db, itemId)) return fail(`Only ${inRepair(db, itemId)} in repair.`);
  db.movements.push({
    id: uid("mv"), stockItemId: itemId, qtyDelta: -qty, reason: outcome, fromRepair: outcome === "write_off" ? true : undefined,
    createdAt: new Date().toISOString(), createdBy: actor.id,
  });
  audit(db, actor, outcome, "stock_item", itemId, `${outcome === "repaired" ? "Repaired" : "Wrote off"} ${qty}`);
  return { ok: true };
}

/** STOCK-05: serialised units. */
export function setUnitStatus(db: Db, actor: User, unitId: string, outcome: "repaired" | "write_off" | "to_repair"): Result {
  if (!can(db, actor, "stock.manage")) return denied();
  const u = db.stockUnits.find((x) => x.id === unitId);
  if (!u) return fail("Unit not found.");
  const base = { id: uid("mv"), stockItemId: u.stockItemId, stockUnitId: u.id, createdAt: new Date().toISOString(), createdBy: actor.id };
  if (outcome === "repaired") { u.status = "available"; db.movements.push({ ...base, qtyDelta: -1, reason: "repaired" }); }
  if (outcome === "to_repair") { u.status = "repair"; db.movements.push({ ...base, qtyDelta: 1, reason: "to_repair" }); }
  if (outcome === "write_off") { u.status = "retired"; db.movements.push({ ...base, qtyDelta: -1, reason: "write_off", fromRepair: true }); }
  audit(db, actor, outcome, "stock_unit", u.id, `Unit ${u.code}: ${outcome}`);
  return { ok: true };
}
