"use client";
import { accountDisplayName } from "@/lib/branding";

import { AccessErrorDetails } from "@/components/AccessErrorDetails";
import { diagnosticSummary } from "@/lib/errorDiagnostics";
import { UserInputError } from "@/lib/errors";
import { AccessConfirmation } from "@/components/AccessConfirmation";
import {
  changePermission,
  expandedPermissions,
  validPermissionDocument,
  permissionDocumentIssues,
} from "@/lib/permissionEditor";
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ErrorBox,
  Field,
  Input,
  Select,
} from "@/components/ui";
import { useApi, useMe, useWrite } from "@/lib/api/hooks";
import { ApiError, responseDiagnostics } from "@/lib/api/client";
import type { Person } from "@/lib/api/types";
import {
  accessNow,
  eligible,
  overrideStatus,
  permissionsFor,
  permissionVersion,
  supportsDelegation,
  supportsAccess,
  validateOverrides,
  type PermissionCatalog,
  type PermissionDocument,
  type PermissionOverride,
} from "@/lib/permissions";
import { fmtDateTime, inputToIso, isoToInput } from "@/lib/time";
import { Loading } from "./common";
import {
  permissionGroupState,
  setPermissionGroup,
} from "@/lib/permissionGroups";

function invalidAccessResponse(
  value: unknown,
  data: unknown,
  employeeId: string,
  employee: Parameters<typeof permissionDocumentIssues>[2],
  path: string,
  method: "GET" | "PUT" = "GET",
) {
  const metadata = responseDiagnostics(value) || responseDiagnostics(data);
  return new ApiError(
    502,
    "INVALID_RESPONSE",
    "The permission response did not match the access contract.",
    {},
    metadata?.requestId,
    undefined,
    undefined,
    path,
    {
      ...metadata,
      method: metadata?.method || method,
      source: "validation",
      issues: permissionDocumentIssues(data, employeeId, employee),
    },
  );
}

export function ManageAccess({ employee }: { employee: Person }) {
  const me = useMe();
  const supported = me?.role === "owner" && supportsAccess(me);
  const v2 = supportsDelegation(me);
  const version = permissionVersion(me);
  const registry = permissionsFor(version);
  const policyEmployee = {
    ...employee,
    employeeAccessV2: v2,
    employeeAccessV3: version === 3,
  };
  const remembered = useRef<{
    key: string;
    document: PermissionDocument;
  } | null>(null);
  const identity = `${employee.id}:${version}`;
  if (remembered.current?.key !== identity) remembered.current = null;
  const catalog = useApi<PermissionCatalog>(
    "/permissions/catalog",
    {},
    supported,
  );
  const query = useApi<PermissionDocument>(
    `/staff/${employee.id}/permissions`,
    {},
    supported && catalog.isSuccess,
  );
  if (me?.role !== "owner" || employee.role === "owner") return null;
  const unavailable = (error: unknown) =>
    error instanceof ApiError && [404, 501].includes(error.status);
  if (
    !supported ||
    (!remembered.current &&
      (unavailable(catalog.error) || unavailable(query.error)))
  )
    return (
      <div role="status" className="space-y-2 rounded-xl bg-paper p-4 text-sm">
        <p className="font-semibold">Access management is unavailable</p>
        <p>
          The server needs to support employee permissions before these controls
          can be used. Current role access is unchanged.
        </p>
      </div>
    );
  const data = catalog.data;
  const matches =
    !!data &&
    data.version === version &&
    Array.isArray(data.permissions) &&
    data.permissions.every((p) => p && typeof p.key === "string") &&
    new Set(data.permissions.map((p) => p.key)).size ===
      data.permissions.length &&
    registry.every((p) => {
      const remote = data.permissions.find((r) => r.key === p.key);
      return (
        remote &&
        Array.isArray(remote.dependencies) &&
        remote.officeOnly === p.officeOnly &&
        remote.audience === p.audience &&
        (!v2 ||
          (Array.isArray(remote.grantableTo) &&
            JSON.stringify([...remote.grantableTo].sort()) ===
              JSON.stringify([...(p.grantableTo || [])].sort()))) &&
        JSON.stringify([...remote.dependencies].sort()) ===
          JSON.stringify([...p.dependencies].sort())
      );
    });
  const document = query.data;
  const valid = validPermissionDocument(document, employee.id, policyEmployee);
  if (matches && valid && !remembered.current)
    remembered.current = { key: identity, document };
  async function retryRead() {
    await catalog.refetch();
    await query.refetch();
  }
  if (!remembered.current) {
    if (catalog.isError || query.isError)
      return (
        <>
          <AccessFailure error={catalog.error || query.error} />
          <Button onClick={retryRead}>Try again</Button>
        </>
      );
    if (catalog.isPending || (matches && query.isPending)) return <Loading />;
    return (
      <>
        <ErrorBox>
          {!matches
            ? "The server permission catalog does not match this app. Access changes are unavailable until both are updated."
            : "The server returned invalid employee permissions. Reload this panel to try again."}
        </ErrorBox>
        <AccessFailure
          error={
            !matches
              ? new ApiError(
                  502,
                  "PERMISSION_CATALOG_MISMATCH",
                  "Permission catalog validation failed.",
                  {},
                  responseDiagnostics(data)?.requestId,
                  undefined,
                  undefined,
                  "/permissions/catalog",
                  {
                    ...responseDiagnostics(data),
                    source: "validation",
                    method: "GET",
                    issues: [
                      `Expected catalog v${version}; received ${data?.version ?? "no version"}.`,
                      "Check known permission keys, grant recipients and dependencies against the frontend registry.",
                    ],
                  },
                )
              : invalidAccessResponse(
                  document,
                  document,
                  employee.id,
                  policyEmployee,
                  `/staff/${employee.id}/permissions`,
                )
          }
        />
        <Button onClick={retryRead}>Try again</Button>
      </>
    );
  }
  const loadError =
    catalog.error ||
    query.error ||
    (!matches
      ? new ApiError(
          502,
          "PERMISSION_CATALOG_MISMATCH",
          "The server permission catalog does not match this app.",
          {},
          responseDiagnostics(data)?.requestId,
          undefined,
          undefined,
          "/permissions/catalog",
          {
            ...responseDiagnostics(data),
            source: "validation",
            issues: [
              `Expected permission catalog version ${version}; received ${data?.version ?? "no version"}.`,
              "Known permissions, grant recipients and dependencies must match the frontend registry.",
            ],
          },
        )
      : !valid
        ? invalidAccessResponse(
            document,
            document,
            employee.id,
            policyEmployee,
            `/staff/${employee.id}/permissions`,
          )
        : null);
  return (
    <AccessEditor
      key={identity}
      employee={employee}
      v2={v2}
      version={version}
      initial={remembered.current.document}
      loadError={loadError}
      retryRead={retryRead}
      reload={async () => {
        const result = await query.refetch();
        if (result.error) throw result.error;
        if (!validPermissionDocument(result.data, employee.id, policyEmployee))
          throw invalidAccessResponse(
            result.data,
            result.data,
            employee.id,
            policyEmployee,
            `/staff/${employee.id}/permissions`,
          );
        return result.data;
      }}
    />
  );
}

function AccessEditor({
  employee: person,
  v2,
  version,
  initial,
  reload,
  loadError,
  retryRead,
}: {
  employee: Person;
  loadError: unknown;
  retryRead: () => Promise<void>;
  v2: boolean;
  version: 1 | 2 | 3;
  initial: PermissionDocument;
  reload: () => Promise<PermissionDocument>;
}) {
  const employee = {
    ...person,
    employeeAccessV2: v2,
    employeeAccessV3: version === 3,
  };
  const registry = permissionsFor(version);
  const [confirmation, setConfirmation] = useState<{
    draft: PermissionOverride[];
    labels: string[];
    reset?: boolean;
  } | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [failureContext, setFailureContext] = useState<
    | { employeeId: string; revision: string; overrides: PermissionOverride[] }
    | undefined
  >(undefined);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<PermissionOverride[]>(initial.overrides);
  const [now, setNow] = useState(accessNow);
  const [message, setMessage] = useState("");
  const writer = useWrite();
  useEffect(() => {
    const timer = window.setInterval(() => setNow(accessNow()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const errors = validateOverrides(draft, saved.baseline, employee);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.overrides);
  const groups = [...new Set(registry.map((p) => p.group))];
  function commit(next: PermissionOverride[]) {
    setDraft(next);
    setMessage("");
    writer.clear();
    setSaveError(null);
    setFailureContext(undefined);
  }
  function review(next: PermissionOverride[], reset = false) {
    const expanded = expandedPermissions(draft, next, saved.baseline, employee);
    if (reset || (v2 && expanded.length))
      setConfirmation({
        draft: next,
        labels: expanded.map((p) => p.label),
        reset,
      });
    else commit(next);
  }
  function change(
    key: string,
    value?: Omit<PermissionOverride, "key">,
    confirm = false,
  ) {
    const next = changePermission(key, value, draft, saved.baseline, employee);
    if (confirm) review(next);
    else commit(next);
  }
  const conflict =
    writer.error instanceof ApiError && writer.error.status === 409;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Choose what {accountDisplayName(employee.name)} can use. Dates and times
        are in IST. Timed access switches off when it ends. Role defaults are
        the starting configuration.{" "}
        {version === 3
          ? "Permanent workers receive company operations by default. Company finances and full payroll remain owner-only; managers have separate payment approval permissions."
          : "Owner grants can expand role defaults. Company-wide bookings require their own explicit permission."}{" "}
        Stock access covers the company catalog.
      </p>
      {employee.status !== "active" && (
        <ErrorBox>
          This account is {employee.status}. Permissions only take effect while
          the account is active.
        </ErrorBox>
      )}
      <p className="rounded-xl bg-paper p-3 text-xs text-muted">
        Account security, company settings and reports, salary settings, booking
        archival, and ledger voiding remain exclusive to the owner.
      </p>
      <p className="text-xs text-muted">
        Section On enables all available functions and required access
        permanently. Off clears access and schedules. Save access to apply.
      </p>
      {!v2 && employee.workerType === "permanent" && (
        <p role="status" className="rounded-xl bg-info-soft p-3 text-sm">
          The server needs the employee access v2 update to enable booking
          creation and other expanded worker permissions.
        </p>
      )}
      <Button
        disabled={writer.pending}
        variant="secondary"
        onClick={() => review([], true)}
      >
        Reset all to role defaults
      </Button>
      {loadError != null && (
        <>
          <p className="text-sm text-danger">
            Access information could not be refreshed. Your draft is retained;
            error details are beside Save access.
          </p>
          <Button onClick={retryRead}>Retry loading access</Button>
        </>
      )}
      <fieldset disabled={writer.pending || !!loadError} className="space-y-4">
        {groups.map((group, index) => {
          const section = permissionGroupState(
            group,
            draft,
            saved.baseline,
            employee,
            now,
          );
          return (
            <Card
              key={group}
              title={group}
              action={
                <div className="flex items-center gap-2">
                  <span
                    id={`permission-group-${index}-status`}
                    className="text-xs text-muted"
                    aria-live="polite"
                  >
                    {section.label}
                    {section.total > 0
                      ? ` · ${section.count}/${section.total}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={`All ${group} functions`}
                    aria-describedby={`permission-group-${index}-status`}
                    aria-checked={section.allOn}
                    disabled={!section.total}
                    onClick={() => {
                      review(
                        setPermissionGroup(
                          group,
                          !section.allOn,
                          draft,
                          saved.baseline,
                          employee,
                        ),
                      );
                    }}
                    className={`inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40 ${section.allOn ? "bg-ink" : "bg-line"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-7 rounded-full bg-white shadow-sm transition-transform ${section.allOn ? "translate-x-4" : ""}`}
                    />
                  </button>
                </div>
              }
            >
              <div className="divide-y divide-line">
                {registry
                  .filter((p) => p.group === group)
                  .map((p) => {
                    const override = draft.find((o) => o.key === p.key);
                    const status = overrideStatus(
                      override,
                      saved.baseline[p.key] === true,
                      now,
                    );
                    const allowed = eligible(employee, p.key);
                    const checked = status === "On" || status === "Scheduled";
                    const duration =
                      override && override.startsAt !== null
                        ? "scheduled"
                        : override && override.endsAt !== null
                          ? "until"
                          : "permanent";
                    const blocked = p.dependencies.some(
                      (key) =>
                        overrideStatus(
                          draft.find((o) => o.key === key),
                          saved.baseline[key] === true,
                          now,
                        ) !== "On",
                    );
                    return (
                      <div key={p.key} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <p
                              id={`label-${p.key}`}
                              className="text-sm font-semibold"
                            >
                              {p.label}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                              <Badge
                                tone={
                                  status === "On" && !blocked
                                    ? "ok"
                                    : status === "Expired" ||
                                        (status === "On" && blocked)
                                      ? "danger"
                                      : "neutral"
                                }
                              >
                                {allowed && blocked && status === "On"
                                  ? "Blocked"
                                  : status}
                              </Badge>
                              <span>
                                {override ? "Owner override" : "Role default"}
                              </span>
                            </div>
                            {!allowed && (
                              <p className="text-xs text-muted">
                                Unavailable for this account type.
                              </p>
                            )}
                            {override?.startsAt && (
                              <p className="text-xs text-muted">
                                Starts {fmtDateTime(override.startsAt)} IST
                              </p>
                            )}
                            {override?.endsAt && (
                              <p className="text-xs text-muted">
                                Ends {fmtDateTime(override.endsAt)} IST
                              </p>
                            )}
                            {allowed && blocked && (
                              <p className="text-xs text-muted">
                                Requires:{" "}
                                {p.dependencies
                                  .map(
                                    (key) =>
                                      registry.find((r) => r.key === key)
                                        ?.label,
                                  )
                                  .join(", ")}
                                . Actions remain blocked while prerequisites are
                                off.
                              </p>
                            )}
                            {p.key === "stock.create" && (
                              <p className="text-xs text-muted">
                                Also enable View stock catalog for the entire
                                access period. The employee can then choose Add
                                stock item on Today or More.
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-labelledby={`label-${p.key}`}
                            aria-checked={checked && allowed}
                            disabled={!allowed}
                            onClick={() =>
                              change(
                                p.key,
                                {
                                  mode: checked ? "off" : "on",
                                  startsAt: null,
                                  endsAt: null,
                                },
                                true,
                              )
                            }
                            className={`inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40 ${checked && allowed ? "bg-ink" : "bg-line"}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`size-7 rounded-full bg-white shadow-sm transition-transform ${checked && allowed ? "translate-x-4" : ""}`}
                            />
                          </button>
                        </div>
                        {allowed && (checked || override?.mode === "on") && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Access duration">
                              <Select
                                aria-label={`Access duration: ${p.label}`}
                                value={duration}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  change(p.key, {
                                    mode: "on",
                                    startsAt:
                                      value === "scheduled"
                                        ? new Date(now).toISOString()
                                        : null,
                                    endsAt:
                                      value === "permanent"
                                        ? null
                                        : new Date(
                                            now + 8 * 3600000,
                                          ).toISOString(),
                                  });
                                }}
                              >
                                <option value="permanent">Permanent</option>
                                <option value="until">Until an expiry</option>
                                <option value="scheduled">
                                  Scheduled start and end
                                </option>
                              </Select>
                            </Field>
                            {duration === "scheduled" && (
                              <Field label="Starts (IST)">
                                <Input
                                  aria-label={`Starts (IST): ${p.label}`}
                                  type="datetime-local"
                                  required
                                  value={
                                    override?.startsAt
                                      ? isoToInput(override.startsAt)
                                      : ""
                                  }
                                  onChange={(event) =>
                                    change(p.key, {
                                      mode: "on",
                                      startsAt: event.target.value
                                        ? inputToIso(event.target.value)
                                        : "",
                                      endsAt: override?.endsAt || null,
                                    })
                                  }
                                />
                              </Field>
                            )}
                            {duration !== "permanent" && (
                              <Field label="Ends (IST)">
                                <Input
                                  aria-label={`Ends (IST): ${p.label}`}
                                  type="datetime-local"
                                  required
                                  value={
                                    override?.endsAt
                                      ? isoToInput(override.endsAt)
                                      : ""
                                  }
                                  onChange={(event) =>
                                    change(p.key, {
                                      mode: "on",
                                      startsAt: override?.startsAt ?? null,
                                      endsAt: event.target.value
                                        ? inputToIso(event.target.value)
                                        : "",
                                    })
                                  }
                                />
                              </Field>
                            )}
                          </div>
                        )}
                        {override && (
                          <Button
                            variant="ghost"
                            onClick={() => change(p.key, undefined, true)}
                          >
                            Use role default
                          </Button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </Card>
          );
        })}
      </fieldset>
      {!!errors.length && (
        <ErrorBox>
          <ul className="list-disc space-y-1 pl-4">
            {errors.map((error, i) => (
              <li key={i}>{error}</li>
            ))}
          </ul>
        </ErrorBox>
      )}
      {confirmation && (
        <AccessConfirmation
          employee={accountDisplayName(employee.name)}
          labels={confirmation.labels}
          reset={confirmation.reset}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            commit(confirmation.draft);
            setConfirmation(null);
          }}
        />
      )}
      {conflict && (
        <div className="space-y-2">
          <p className="text-sm text-danger">
            Access changed since you opened this panel. Your choices are
            retained. Reload the latest access before making changes again.
          </p>
          <Button
            variant="secondary"
            onClick={async () => {
              if (
                !window.confirm(
                  "Discard your unsaved access changes and load the latest permissions?",
                )
              )
                return;
              const latest = await reload();
              setSaved(latest);
              setDraft(latest.overrides);
              writer.clear();
              setSaveError(null);
              setMessage("");
            }}
          >
            Reload latest access
          </Button>
        </div>
      )}
      {message && (
        <p role="status" className="text-sm text-ok">
          {message}
        </p>
      )}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white py-3">
        {(saveError || writer.error || loadError) != null && (
          <div className="w-full">
            <AccessErrorDetails
              error={saveError || writer.error || loadError}
              context={{
                operation:
                  saveError || writer.error
                    ? "Save employee access"
                    : "Refresh employee access",
                ...(saveError || writer.error
                  ? failureContext || { employeeId: employee.id }
                  : { employeeId: employee.id }),
              }}
            />
          </div>
        )}
        <p className="text-xs text-muted">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </p>
        <Button
          disabled={!dirty || !!errors.length || conflict || !!loadError}
          loading={writer.pending}
          successText="Employee access saved."
          onClick={async () => {
            setSaveError(null);
            const submitted = {
              employeeId: employee.id,
              revision: saved.revision,
              overrides: draft.map((o) => ({ ...o })),
            };
            try {
              const result = await writer.write<{ data: PermissionDocument }>(
                "PUT",
                `/staff/${employee.id}/permissions`,
                { revision: saved.revision, overrides: draft },
              );
              if (!validPermissionDocument(result?.data, employee.id, employee))
                throw invalidAccessResponse(
                  result,
                  result?.data,
                  employee.id,
                  employee,
                  `/staff/${employee.id}/permissions`,
                  "PUT",
                );
              setSaved(result.data);
              setDraft(result.data.overrides);
              setMessage("Employee access saved.");
            } catch (error) {
              setSaveError(error);
              setFailureContext(submitted);
              throw new UserInputError(
                `${diagnosticSummary(error)}. Select View error details for the backend message.`,
              );
            }
          }}
        >
          Save access
        </Button>
      </div>
    </div>
  );
}

function AccessFailure({ error }: { error: unknown }) {
  return (
    <AccessErrorDetails
      error={error}
      context={{ operation: "Load employee access" }}
    />
  );
}
