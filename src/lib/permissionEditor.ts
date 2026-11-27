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
/** Exact contract failures for the owner's diagnostic report. No response data is dumped. */
export function permissionDocumentIssues(
  value: unknown,
  userId: string,
  user: PermissionEmployee,
): string[] {
  if (!object(value)) return ["data must be a permission document object."];
  const issues: string[] = [];
  if (value.userId !== userId)
    issues.push("data.userId does not match the employee being edited.");
  if (typeof value.revision !== "string" || !value.revision.trim())
    issues.push("data.revision must be a non-empty string.");
  if (
    typeof value.serverTime !== "string" ||
    !Number.isFinite(Date.parse(value.serverTime))
  )
    issues.push("data.serverTime must be a valid timestamp.");
  const registry = permissionsFor(supportsDelegation(user));
  for (const key of ["baseline", "effective"] as const) {
    const map = value[key];
    if (!object(map)) {
      issues.push(`data.${key} must be a permission map.`);
      continue;
    }
    for (const [permission, enabled] of Object.entries(map))
      if (typeof enabled !== "boolean")
        issues.push(`data.${key}.${permission} must be boolean.`);
    if (key === "baseline" || supportsDelegation(user)) {
      for (const p of registry)
        if (!(p.key in map)) issues.push(`data.${key} is missing ${p.key}.`);
    }
  }
  if (!Array.isArray(value.overrides))
    issues.push("data.overrides must be an array.");
  else {
    const seen = new Set<string>();
    value.overrides.forEach((o, i) => {
      const path = `data.overrides[${i}]`;
      if (!object(o)) {
        issues.push(`${path} must be an override object.`);
        return;
      }
      if (typeof o.key !== "string" || !registry.some((p) => p.key === o.key))
        issues.push(`${path}.key is unknown.`);
      else {
        if (seen.has(o.key)) issues.push(`${path}.key is duplicated.`);
        seen.add(o.key);
      }
      if (o.mode !== "on" && o.mode !== "off")
        issues.push(`${path}.mode must be on or off.`);
      for (const key of ["startsAt", "endsAt"])
        if (
          o[key] !== null &&
          !(typeof o[key] === "string" && Number.isFinite(Date.parse(o[key])))
        )
          issues.push(`${path}.${key} must be null or a valid timestamp.`);
      if (o.mode === "off" && (o.startsAt !== null || o.endsAt !== null))
        issues.push(`${path}: off overrides cannot have dates.`);
    });
  }
  return issues;
}
export function validPermissionDocument(
  value: unknown,
  userId: string,
  user: PermissionEmployee,
): value is PermissionDocument {
  return permissionDocumentIssues(value, userId, user).length === 0;
}
