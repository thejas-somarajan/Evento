import { uid } from "../format";
import { can } from "../policy";
import type { CompanyAsset, Db, Result, User, Vehicle } from "../types";
import { audit, denied, fail } from "./util";

export function saveVehicle(db: Db, actor: User, input: Omit<Vehicle, "id" | "active"> & Partial<Pick<Vehicle, "id" | "active">>): Result {
  if (!can(db, actor, "infrastructure.manage")) return denied();
  const name = input.name.trim();
  const regNumber = input.regNumber.trim();
  if (!name || !regNumber) return fail("Enter a name and registration number.");
  const vehicle = input.id ? db.vehicles.find((row) => row.id === input.id) : undefined;
  if (input.id && !vehicle) return fail("Vehicle not found.");
  if (vehicle) {
    Object.assign(vehicle, { name, regNumber, active: input.active ?? vehicle.active });
  } else {
    db.vehicles.push({ id: uid("vh"), name, regNumber, active: true });
  }
  return { ok: true };
}

export function saveCompanyAsset(db: Db, actor: User, input: Omit<CompanyAsset, "id" | "active"> & Partial<Pick<CompanyAsset, "id" | "active">>): Result {
  if (!can(db, actor, "infrastructure.manage")) return denied();
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name || !category) return fail("Enter an asset name and category.");
  const asset = input.id ? db.companyAssets.find((row) => row.id === input.id) : undefined;
  if (input.id && !asset) return fail("Asset not found.");
  const fields = {
    name, category, identifier: input.identifier?.trim() || undefined,
    location: input.location?.trim() || undefined, notes: input.notes?.trim() || undefined,
  };
  const id = asset?.id ?? uid("asset");
  if (asset) Object.assign(asset, fields, { active: input.active ?? asset.active });
  else db.companyAssets.push({ id, ...fields, active: true });
  audit(db, actor, asset ? "update" : "create", "company_asset", id, name);
  return { ok: true, id };
}
