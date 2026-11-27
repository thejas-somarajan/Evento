import {
  eligible,
  overrideStatus,
  permissionsFor,
  supportsDelegation,
  type PermissionEmployee,
  type AccessUser,
  type PermissionMap,
  type PermissionOverride,
} from "./permissions";

type Employee = PermissionEmployee;
const groupPermissions = (user: Employee, group: string) =>
  permissionsFor(supportsDelegation(user)).filter(
    (p) => p.group === group && eligible(user, p.key),
  );

/** Header status reflects usable access now, including prerequisite switches. */
export function permissionGroupState(
  group: string,
  overrides: PermissionOverride[],
  baseline: PermissionMap,
  user: Employee,
  now: number,
) {
  const permissions = groupPermissions(user, group);
  const status = (key: string) =>
    overrideStatus(
      overrides.find((o) => o.key === key),
      baseline[key] === true,
      now,
    );
  const active = (key: string, seen = new Set<string>()): boolean => {
    if (seen.has(key) || !eligible(user, key) || status(key) !== "On")
      return false;
    const permission = permissionsFor(supportsDelegation(user)).find(
      (p) => p.key === key,
    );
    return (
      !!permission &&
      permission.dependencies.every((dep) =>
        active(dep, new Set([...seen, key])),
      )
    );
  };
  const count = permissions.filter((p) => active(p.key)).length;
  const allOn = permissions.length > 0 && count === permissions.length;
  const label = !permissions.length
    ? "Unavailable"
    : allOn
      ? "All on"
      : count
        ? "Some on"
        : permissions.some((p) => status(p.key) === "Scheduled")
          ? "Scheduled"
          : permissions.some((p) => status(p.key) === "On")
            ? "Blocked"
            : "Off";
  return { count, total: permissions.length, allOn, label };
}

/** Bulk changes use the existing override contract; no new backend permission. */
export function setPermissionGroup(
  group: string,
  enabled: boolean,
  overrides: PermissionOverride[],
  baseline: PermissionMap,
  user: Employee,
): PermissionOverride[] {
  const members = new Set<string>(
    groupPermissions(user, group).map((p) => p.key),
  );
  const keys = new Set(members);
  function includeDependencies(key: string) {
    for (const dep of permissionsFor(supportsDelegation(user)).find(
      (p) => p.key === key,
    )?.dependencies || []) {
      if (keys.has(dep) || !eligible(user, dep)) continue;
      keys.add(dep);
      includeDependencies(dep);
    }
  }
  if (enabled) for (const key of members) includeDependencies(key);
  // Already permanent prerequisites outside this section need no new override.
  for (const key of keys) {
    if (members.has(key)) continue;
    const current = overrides.find((o) => o.key === key);
    if (
      current
        ? current.mode === "on" &&
          current.startsAt === null &&
          current.endsAt === null
        : baseline[key] === true
    )
      keys.delete(key);
  }
  return [
    ...overrides.filter((o) => !keys.has(o.key)),
    ...permissionsFor(supportsDelegation(user))
      .filter((p) => keys.has(p.key))
      .map((p): PermissionOverride => ({
        key: p.key,
        mode: enabled ? "on" : "off",
        startsAt: null,
        endsAt: null,
      })),
  ];
}
