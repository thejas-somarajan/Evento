"use client";

import { useEffect, useState } from "react";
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
import { ApiError } from "@/lib/api/client";
import type { Person } from "@/lib/api/types";
import {
  accessNow,
  eligible,
  overrideStatus,
  permissionRegistry,
  supportsAccess,
  validateOverrides,
  type PermissionCatalog,
  type PermissionDocument,
  type PermissionOverride,
} from "@/lib/permissions";
import { fmtDateTime, inputToIso, isoToInput } from "@/lib/time";
import { Failure, Loading } from "./common";
import {
  permissionGroupState,
  setPermissionGroup,
} from "@/lib/permissionGroups";

export function ManageAccess({ employee }: { employee: Person }) {
  const me = useMe();
  const supported = me?.role === "owner" && supportsAccess(me);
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
  if (!supported || unavailable(catalog.error) || unavailable(query.error))
    return (
      <div role="status" className="space-y-2 rounded-xl bg-paper p-4 text-sm">
        <p className="font-semibold">Access management is unavailable</p>
        <p>
          The server needs to support employee permissions before these controls
          can be used. Current role access is unchanged.
        </p>
      </div>
    );
  if (catalog.isError)
    return <Failure error={catalog.error} retry={catalog.refetch} />;
  if (catalog.isPending || !catalog.data) return <Loading />;
  const catalogData = catalog.data;
  const matches =
    catalogData.version === 1 &&
    Array.isArray(catalogData.permissions) &&
    permissionRegistry.every((p) => {
      const remote = catalogData.permissions.find((r) => r.key === p.key);
      return (
        remote &&
        Array.isArray(remote.dependencies) &&
        remote.officeOnly === p.officeOnly &&
        remote.audience === p.audience &&
        JSON.stringify([...remote.dependencies].sort()) ===
          JSON.stringify([...p.dependencies].sort())
      );
    });
  if (!matches)
    return (
      <ErrorBox>
        The server permission catalog does not match this app. Access changes
        are unavailable until both are updated.
      </ErrorBox>
    );
  if (query.isError)
    return <Failure error={query.error} retry={query.refetch} />;
  if (query.isPending || !query.data) return <Loading />;
  if (
    query.data.userId !== employee.id ||
    !query.data.revision ||
    !Array.isArray(query.data.overrides) ||
    !query.data.baseline ||
    !Number.isFinite(Date.parse(query.data.serverTime))
  )
    return (
      <ErrorBox>The server returned invalid employee permissions.</ErrorBox>
    );
  return (
    <AccessEditor
      key={employee.id}
      employee={employee}
      initial={query.data}
      reload={async () => {
        const result = await query.refetch();
        if (result.error) throw result.error;
        if (!result.data) throw new Error("No permission response.");
        return result.data;
      }}
    />
  );
}

function AccessEditor({
  employee,
  initial,
  reload,
}: {
  employee: Person;
  initial: PermissionDocument;
  reload: () => Promise<PermissionDocument>;
}) {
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
  const groups = [...new Set(permissionRegistry.map((p) => p.group))];
  function change(key: string, value?: Omit<PermissionOverride, "key">) {
    setDraft((previous) => [
      ...previous.filter((o) => o.key !== key),
      ...(value ? [{ key, ...value }] : []),
    ]);
    setMessage("");
    writer.clear();
  }
  const conflict =
    writer.error instanceof ApiError && writer.error.status === 409;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Choose what {employee.name} can use. Dates and times are in IST. Timed
        access switches off when it ends. Workers remain limited to assigned
        events; stock access covers the company catalog.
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
      <fieldset disabled={writer.pending} className="space-y-4">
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
                      setDraft((previous) =>
                        setPermissionGroup(
                          group,
                          !section.allOn,
                          previous,
                          saved.baseline,
                          employee,
                        ),
                      );
                      writer.clear();
                      setMessage(
                        `${group}: all available functions ${section.allOn ? "turned off" : "enabled"} in this draft. Save access to apply.`,
                      );
                    }}
                    className={`inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40 ${section.allOn ? "bg-gold" : "bg-line"}`}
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
                {permissionRegistry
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
                                      permissionRegistry.find(
                                        (r) => r.key === key,
                                      )?.label,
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
                              change(p.key, {
                                mode: checked ? "off" : "on",
                                startsAt: null,
                                endsAt: null,
                              })
                            }
                            className={`inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40 ${checked && allowed ? "bg-gold" : "bg-line"}`}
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
                          <Button variant="ghost" onClick={() => change(p.key)}>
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
      {writer.error != null && <Failure error={writer.error} />}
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
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white py-3">
        <p className="text-xs text-muted">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </p>
        <Button
          disabled={!dirty || !!errors.length || conflict}
          loading={writer.pending}
          successText="Employee access saved."
          onClick={async () => {
            const result = await writer.write<{ data: PermissionDocument }>(
              "PUT",
              `/staff/${employee.id}/permissions`,
              { revision: saved.revision, overrides: draft },
            );
            if (
              !result?.data ||
              result.data.userId !== employee.id ||
              !Array.isArray(result.data.overrides)
            )
              throw new Error("Invalid saved permissions.");
            setSaved(result.data);
            setDraft(result.data.overrides);
            setMessage("Employee access saved.");
          }}
        >
          Save access
        </Button>
      </div>
    </div>
  );
}
