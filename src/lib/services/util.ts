import { uid } from "../format";
import type { Db, Result, User } from "../types";

export const fail = (error: string, extra?: Partial<Extract<Result, { ok: false }>>): Result => ({ ok: false, error, ...extra });
export const denied = () => fail("You don't have permission to do this.");

export function audit(db: Db, actor: User, action: string, entity: string, entityId: string, summary: string, before?: unknown, after?: unknown) {
  db.audit.unshift({
    id: uid("aud"), userId: actor.id, action, entity, entityId, summary, at: new Date().toISOString(),
    before: before === undefined ? undefined : JSON.stringify(before), after: after === undefined ? undefined : JSON.stringify(after),
  });
}
