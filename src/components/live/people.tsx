"use client";
import { PricingSettings } from "./invoices";
import { canInvoice } from "@/lib/permissions";
import { accountDisplayName } from "@/lib/branding";
import {
  companyFinance,
  supportsWorkerPolicy,
  canOperate,
} from "@/lib/permissions";
import { ManageAccess } from "./access";
import { useState } from "react";
import { Users, UserCheck } from "lucide-react";
import { UserInputError } from "@/lib/errors";
import { StaffPayroll } from "./finance";
import {
  Avatar,
  Badge,
  Button,
  LinkButton,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  NotAllowed,
  PageTitle,
  Select,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import type { Person, Schema } from "@/lib/api/types";
import { inr, roleLabel, toPaise } from "@/lib/format";
import { istYmd } from "@/lib/time";
import { accountPhone } from "@/lib/phone";
import {
  Action,
  compact,
  Form,
  FormFields,
  More,
  num,
  Search,
  State,
  text,
  WriteForm,
} from "./common";
export function StaffPage() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [adding, setAdding] = useState(false);
  const pending = usePages<Person>(
    "/staff",
    { status: "pending" },
    canOperate(me, "staff.view") &&
      (!supportsWorkerPolicy(me) || canOperate(me, "staff.status")),
  );
  const [payments, setPayments] = useState<Person | null>(null);
  const [kind, setKind] = useState("");
  const [access, setAccess] = useState<Person | null>(null);
  const [reset, setReset] = useState<Person | null>(null);
  const q = usePages<Person>(
    "/staff",
    { q: search, status },
    canOperate(me, "staff.view"),
  );
  if (!canOperate(me, "staff.view")) return <NotAllowed />;
  return (
    <>
      <PageTitle
        title="Staff"
        sub="Permanent and temporary workers, and sign-up approvals."
        action={
          <>
            {me?.role === "owner" && (
              <Button onClick={() => setAdding(true)}>+ Add user</Button>
            )}
            <LinkButton variant="secondary" href="/attendance">
              Attendance and leave
            </LinkButton>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}/signup`,
                  );
                } catch {
                  throw new UserInputError(
                    "We couldn’t copy automatically. Open the sign-up page and copy its address.",
                  );
                }
              }}
            >
              Copy temp sign-up link
            </Button>
          </>
        }
      />
      {status !== "pending" && (
        <Card title="Waiting for approval" icon={UserCheck}>
          <State query={pending}>
            {pending.data?.pages.flatMap((p) => p.data).length ? (
              pending.data.pages
                .flatMap((p) => p.data)
                .map((user) => (
                  <div
                    key={user.id}
                    className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"
                  >
                    <Avatar name={accountDisplayName(user.name)} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {accountDisplayName(user.name)}
                      </p>
                      <p className="text-xs text-muted">{user.phone}</p>
                    </div>
                    <Action
                      method="PATCH"
                      path={`/staff/${user.id}/status`}
                      body={{ action: "reject" }}
                    >
                      Reject
                    </Action>
                    <Action
                      method="PATCH"
                      path={`/staff/${user.id}/status`}
                      body={{ action: "approve" }}
                    >
                      Approve
                    </Action>
                  </div>
                ))
            ) : (
              <Empty>No sign-ups are waiting.</Empty>
            )}
            <More query={pending} />
          </State>
        </Card>
      )}
      <Card title="All staff" icon={Users}>
        <div className="space-y-3 p-4">
          <Search value={search} onChange={setSearch} />
          <Select
            aria-label="Staff status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {["active", "pending", "inactive"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          <Select
            aria-label="Filter staff"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">All</option>
            <option value="permanent">Permanent</option>
            <option value="temporary">Temporary</option>
          </Select>
          <State query={q}>
            {q.data?.pages
              .flatMap((p) => p.data)
              .filter(
                (user) =>
                  user.role !== "owner" && (!kind || user.workerType === kind),
              )
              .map((user) => (
                <div key={user.id} className="border-b border-line">
                  <div className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Avatar name={accountDisplayName(user.name)} />
                      <div className="min-w-0 flex-1">
                        <h2 className="font-semibold">
                          {accountDisplayName(user.name)}
                        </h2>
                        <p className="text-sm text-muted">
                          {user.phone} · {roleLabel(user)}
                        </p>
                        {companyFinance(me) &&
                          user.monthlySalaryPaise !== undefined && (
                            <p className="text-xs text-muted">
                              {inr(user.monthlySalaryPaise)}/month
                            </p>
                          )}
                      </div>
                      <StatusBadge status={user.status} />
                    </div>
                    {user.status !== "pending" &&
                      (me?.role === "owner" ||
                        user.workerType === "temporary" ||
                        user.workerType === "permanent") && (
                        <Button
                          variant="secondary"
                          permission="finance.payroll"
                          onClick={() => setPayments(user)}
                        >
                          {user.workerType === "temporary"
                            ? "Temp payments"
                            : "Salary and payments"}
                        </Button>
                      )}
                    {user.role !== "owner" && (
                      <div className="flex flex-wrap gap-2">
                        {user.status === "pending" ? (
                          <>
                            <Action
                              method="PATCH"
                              path={`/staff/${user.id}/status`}
                              body={{ action: "approve" }}
                            >
                              Approve
                            </Action>
                            <Action
                              method="PATCH"
                              path={`/staff/${user.id}/status`}
                              body={{ action: "reject" }}
                            >
                              Reject
                            </Action>
                          </>
                        ) : (
                          <Action
                            method="PATCH"
                            path={`/staff/${user.id}/status`}
                            body={{
                              action:
                                user.status === "active"
                                  ? "deactivate"
                                  : "reactivate",
                            }}
                          >
                            {user.status === "active"
                              ? "Deactivate"
                              : "Reactivate"}
                          </Action>
                        )}
                        {me?.role === "owner" && (
                          <Button
                            variant="secondary"
                            onClick={() => setAccess(user)}
                          >
                            Manage access
                          </Button>
                        )}
                        {me?.role === "owner" && (
                          <Button
                            variant="secondary"
                            onClick={() => setReset(user)}
                          >
                            Reset password
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            {!q.data?.pages[0].data.length && (
              <Empty>No staff match these filters.</Empty>
            )}
            <More query={q} />
          </State>
        </div>
      </Card>
      {access && (
        <Modal
          wide
          title={`Manage access · ${accountDisplayName(access.name)}`}
          onClose={() => setAccess(null)}
        >
          <ManageAccess employee={access} />
        </Modal>
      )}
      {payments && (
        <Modal
          wide
          title={
            payments.workerType === "temporary"
              ? `Temp payments · ${accountDisplayName(payments.name)}`
              : `Salary and payments · ${accountDisplayName(payments.name)}`
          }
          onClose={() => setPayments(null)}
        >
          <StaffPayroll id={payments.id} month={istYmd().slice(0, 7)} />
        </Modal>
      )}
      {adding && (
        <Modal title="Add user" onClose={() => setAdding(false)}>
          <AddUser onDone={() => setAdding(false)} />
        </Modal>
      )}
      {reset && (
        <Modal
          title={`Reset password: ${accountDisplayName(reset.name)}`}
          onClose={() => setReset(null)}
        >
          <WriteForm
            path={`/staff/${reset.id}/password/reset`}
            fields={[
              {
                name: "temporaryPassword",
                label: "Temporary password",
                type: "password",
                minLength: 12,
                maxLength: 128,
                required: true,
                hint: "The staff member must change this on their next login.",
              },
            ]}
            body={(d) => ({
              temporaryPassword: String(d.get("temporaryPassword")),
            })}
            onDone={() => setReset(null)}
          />
        </Modal>
      )}
    </>
  );
}
function AddUser({ onDone }: { onDone: () => void }) {
  const a = useWrite();
  const [role, setRole] = useState("temporary");
  return (
    <Form
      onSubmit={async (d) => {
        const body: Schema<"CreateStaffRequest"> = {
          name: text(d, "name"),
          phone: accountPhone(text(d, "phone")),
          password: String(d.get("password")),
          role: role === "manager" ? "manager" : "worker",
          ...(role !== "manager"
            ? { workerType: role as "permanent" | "temporary" }
            : {}),
          ...(role !== "temporary"
            ? { monthlySalaryPaise: toPaise(text(d, "salary")) }
            : {}),
        };
        await a.write("POST", "/staff", body);
        onDone();
      }}
    >
      <Field label="Account type">
        <Select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="manager">Manager</option>
          <option value="permanent">Permanent worker</option>
          <option value="temporary">Temporary worker</option>
        </Select>
      </Field>
      <FormFields
        fields={[
          { name: "name", label: "Name", required: true, maxLength: 120 },
          { name: "phone", label: "Phone", type: "tel", required: true },
          {
            name: "password",
            label: "Temporary password",
            type: "password",
            required: true,
            minLength: 12,
            maxLength: 128,
          },
          ...(role !== "temporary"
            ? [
                {
                  name: "salary",
                  label: "Monthly salary (₹)",
                  type: "number" as const,
                  min: 0,
                  step: 0.01,
                  value: 0,
                },
              ]
            : []),
        ]}
      />
    </Form>
  );
}
export function SettingsPage() {
  const me = useMe();
  const [tab, setTab] = useState("users");
  if (me?.role !== "owner") return <NotAllowed />;
  return (
    <>
      <PageTitle title="Settings" />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "users", label: "Users" },
          { id: "slots", label: "Slot times & alerts" },
          { id: "roles", label: "Assignment roles" },
          ...(canInvoice(me)
            ? [{ id: "pricing", label: "Pricing & invoices" }]
            : []),
        ]}
      />
      {tab === "users" ? (
        <StaffPage />
      ) : tab === "slots" ? (
        <SettingsForm />
      ) : tab === "pricing" ? (
        <PricingSettings />
      ) : (
        <Roles />
      )}
    </>
  );
}
function SettingsForm() {
  const q = useApi<Schema<"Settings">>("/settings");
  return (
    <State query={q}>
      {q.data && (
        <Card title="Operational settings">
          <div className="p-4">
            <WriteForm
              method="PATCH"
              path="/settings"
              fields={[
                ...(["breakfast", "lunch", "dinner"] as const).flatMap(
                  (slot) => [
                    {
                      name: slot + "Start",
                      label: slot + " start (IST)",
                      type: "time" as const,
                      value: q.data!.slots[slot].start,
                      required: true,
                    },
                    {
                      name: slot + "End",
                      label: slot + " end (IST)",
                      type: "time" as const,
                      value: q.data!.slots[slot].end,
                      required: true,
                    },
                  ],
                ),
                {
                  name: "notReturnedHours",
                  label: "Not-returned alert threshold (hours)",
                  type: "number",
                  min: 1,
                  max: 720,
                  required: true,
                  value: q.data.notReturnedHours,
                },
              ]}
              body={(d) => ({
                slots: Object.fromEntries(
                  ["breakfast", "lunch", "dinner"].map((slot) => [
                    slot,
                    {
                      start: text(d, slot + "Start"),
                      end: text(d, slot + "End"),
                    },
                  ]),
                ),
                notReturnedHours: num(d, "notReturnedHours"),
              })}
            />
          </div>
        </Card>
      )}
    </State>
  );
}
function Roles() {
  const q = usePages<Schema<"JobRole">>("/assignment-roles");
  return (
    <Card title="Assignment roles">
      <div className="space-y-4 p-4">
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((role) => (
              <div
                key={role.id}
                className="space-y-2 border-b border-line pb-3"
              >
                <WriteForm
                  method="PATCH"
                  path={`/assignment-roles/${role.id}`}
                  fields={[
                    {
                      name: "name",
                      label: "Role name",
                      required: true,
                      maxLength: 80,
                      value: role.name,
                    },
                  ]}
                  body={(d) => ({ name: text(d, "name") })}
                  submit="Save name"
                />
                <Action
                  method="PATCH"
                  path={`/assignment-roles/${role.id}`}
                  body={{ active: !role.active }}
                >
                  {role.active ? "Retire" : "Restore"}
                </Action>
              </div>
            ))}
          <More query={q} />
        </State>
        <WriteForm
          path="/assignment-roles"
          submit="Add role"
          fields={[
            { name: "name", label: "New role", required: true, maxLength: 80 },
          ]}
          body={(d) => ({ name: text(d, "name") })}
        />
      </div>
    </Card>
  );
}
