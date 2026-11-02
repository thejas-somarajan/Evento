import { uid } from "../format";
import { can } from "../policy";
import type { Db, Result, Settings, User } from "../types";
import { audit, denied, fail } from "./util";

export function saveSlots(db: Db, actor: User, slots: Settings["slots"]): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  for (const s of Object.values(slots)) if (!s.start || !s.end || s.end <= s.start) return fail("Each slot's end time must be after its start time.");
  db.settings.slots = slots;
  audit(db, actor, "update", "setting", "slots", "Updated slot times");
  return { ok: true };
}

/** STAFF-04 */
export function addRole(db: Db, actor: User, name: string): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  if (!name.trim()) return fail("Enter a role name.");
  if (db.assignmentRoles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())) return fail("That role already exists.");
  db.assignmentRoles.push({ id: uid("r"), name: name.trim(), active: true });
  return { ok: true };
}
export function renameRole(db: Db, actor: User, id: string, name: string): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  const r = db.assignmentRoles.find((x) => x.id === id);
  if (!r) return fail("Role not found.");
  if (!name.trim()) return fail("Enter a role name.");
  r.name = name.trim();
  return { ok: true };
}
export function setRoleActive(db: Db, actor: User, id: string, active: boolean): Result {
  if (!can(db, actor, "settings.manage")) return denied();
  const r = db.assignmentRoles.find((x) => x.id === id);
  if (!r) return fail("Role not found.");
  r.active = active;
  return { ok: true };
}
