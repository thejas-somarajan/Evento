import {
  eligible,
  permissionsFor,
  supportsDelegation,
  type PermissionEmployee,
  type PermissionMap,
  type PermissionOverride,
  type PermissionDocument,
} from "./permissions";

/** Enabling an action also covers its prerequisites for the whole requested window. */
export function changePermission(
  key: string,
  value: Omit<PermissionOverride, "key"> | undefined,
  draft: PermissionOverride[],
  baseline: PermissionMap,
  user: PermissionEmployee,
): PermissionOverride[] {
  const next = new Map(draft.map((o) => [o.key, o]));
  if (!value) next.delete(key);
  else next.set(key, { key, ...value });
  const registry = permissionsFor(supportsDelegation(user));
  const include = (
    key: string,
    grant: Omit<PermissionOverride, "key">,
    seen = new Set<string>(),
  ) => {
    if (seen.has(key) || grant.mode !== "on") return;
    seen.add(key);
    for (const dep of registry.find((p) => p.key === key)?.dependencies || []) {
      if (!eligible(user, dep)) continue;
      const old = next.get(dep);
      if (!old && baseline[dep] === true) continue;
      const startsAt =
        old?.mode === "on"
          ? !old.startsAt || !grant.startsAt
            ? null
            : Date.parse(old.startsAt) < Date.parse(grant.startsAt)
              ? old.startsAt
              : grant.startsAt
          : grant.startsAt;
      const endsAt =
        old?.mode === "on"
          ? !old.endsAt || !grant.endsAt
            ? null
            : Date.parse(old.endsAt) > Date.parse(grant.endsAt)
              ? old.endsAt
              : grant.endsAt
          : grant.endsAt;
      const covering = { mode: "on" as const, startsAt, endsAt };
      next.set(dep, { key: dep, ...covering });
      include(dep, covering, new Set(seen));
    }
  };
  if (value?.mode === "on") include(key, value);
  return [...next.values()];
}

export function expandedPermissions(
  before: PermissionOverride[],
  after: PermissionOverride[],
  baseline: PermissionMap,
  user: PermissionEmployee,
) {
  return permissionsFor(supportsDelegation(user)).filter((p) => {
    const a = after.find((o) => o.key === p.key);
    const b = before.find((o) => o.key === p.key);
    const enabled = a ? a.mode === "on" : baseline[p.key] === true;
    const previouslyEnabled = b ? b.mode === "on" : baseline[p.key] === true;
    const sensitive =
      p.officeOnly ||
      [
        "vehicles.manage",
        "assets.manage",
        "stock.adjust",
        "galleries.publish",
      ].includes(p.key);
    return (
      enabled && !previouslyEnabled && (sensitive || baseline[p.key] !== true)
    );
  });
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function validPermissionDocument(
  value: unknown,
  userId: string,
  user: PermissionEmployee,
): value is PermissionDocument {
  if (
    !object(value) ||
    value.userId !== userId ||
    typeof value.revision !== "string" ||
    !value.revision.trim() ||
    typeof value.serverTime !== "string" ||
    !Number.isFinite(Date.parse(value.serverTime))
  )
    return false;
  if (
    !object(value.baseline) ||
    !object(value.effective) ||
    !Array.isArray(value.overrides)
  )
    return false;
  const baseline = value.baseline,
    effective = value.effective;
  if (
    [...Object.values(baseline), ...Object.values(effective)].some(
      (v) => typeof v !== "boolean",
    )
  )
    return false;
  const registry = permissionsFor(supportsDelegation(user));
  if (
    registry.some(
      (p) =>
        typeof baseline[p.key] !== "boolean" ||
        (supportsDelegation(user) && typeof effective[p.key] !== "boolean"),
    )
  )
    return false;
  const seen = new Set<string>();
  return value.overrides.every((o) => {
    if (
      !object(o) ||
      typeof o.key !== "string" ||
      seen.has(o.key) ||
      !registry.some((p) => p.key === o.key) ||
      !["on", "off"].includes(String(o.mode))
    )
      return false;
    seen.add(o.key);
    const date = (v: unknown) =>
      v === null || (typeof v === "string" && Number.isFinite(Date.parse(v)));
    return (
      date(o.startsAt) &&
      date(o.endsAt) &&
      (o.mode !== "off" || (o.startsAt === null && o.endsAt === null))
    );
  });
}
