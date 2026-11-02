"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Select, StatusBadge, Tabs, useAction } from "@/components/ui";
import { inr, roleLabel, toPaise } from "@/lib/format";
import { can } from "@/lib/policy";
import { createUser, resetPin, setActive } from "@/lib/services/people";
import { addRole, renameRole, saveSlots, setRoleActive } from "@/lib/services/settings";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";
import type { Role, Slot, User, WorkerType } from "@/lib/types";

type Tab = "users" | "slots" | "roles" | "audit" | "notes";

export default function SettingsPage() {
  const db = useDb(); const me = useMe()!;
  const [tab, setTab] = useState<Tab>("users");
  if (!can(db, me, "settings.manage")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="Settings" />
      <Tabs tabs={[{ id: "users" as Tab, label: "Users" }, { id: "slots" as Tab, label: "Slot times" }, { id: "roles" as Tab, label: "Assignment roles" }, { id: "audit" as Tab, label: "Audit log" }, { id: "notes" as Tab, label: "Prototype notes" }]} active={tab} onChange={setTab} />
      <div className="mt-4">
        {tab === "users" && <Users />}{tab === "slots" && <Slots />}{tab === "roles" && <Roles />}{tab === "audit" && <Audit />}{tab === "notes" && <Notes />}
      </div>
    </>
  );
}

function Users() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [adding, setAdding] = useState(false); const [reset, setReset] = useState<User | null>(null);
  const users = db.users.filter((u) => u.status !== "pending");
  return (
    <Card title="Users" action={<Button variant="secondary" onClick={() => setAdding(true)}>+ Add user</Button>}>
      <Rows>{users.map((u) => (
        <li key={u.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
          <div className="min-w-44 flex-1"><div className="text-sm font-semibold">{u.name}</div><div className="text-xs text-muted">{u.phone} · {roleLabel(u)}{u.monthlySalaryPaise ? ` · ${inr(u.monthlySalaryPaise)}/month` : ""}</div></div>
          <StatusBadge status={u.status} />
          <Button variant="ghost" onClick={() => setReset(u)}>Reset PIN</Button>
          {u.role !== "owner" && <Button variant="ghost" onClick={() => run((d) => setActive(d, me, u.id, u.status !== "active"))}>{u.status === "active" ? "Deactivate" : "Reactivate"}</Button>}
        </li>
      ))}</Rows>
      {adding && <AddUser onClose={() => setAdding(false)} />}
      {reset && <ResetPin user={reset} onClose={() => setReset(null)} />}
    </Card>
  );
}
function AddUser({ onClose }: { onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run);
  const [f, setF] = useState({ name: "", phone: "", pin: "", kind: "permanent", salary: "" }); const { error, handle } = useAction();
  return (
    <Modal title="Add user" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const role: Role = f.kind === "manager" ? "manager" : "worker"; const workerType: WorkerType | undefined = f.kind === "manager" ? undefined : "permanent";
        handle(run((d) => createUser(d, me, { name: f.name, phone: f.phone, pin: f.pin, role, workerType, monthlySalaryPaise: toPaise(f.salary || 0) })), onClose);
      }}>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Account type" hint="Temporary workers sign up through the link on the Staff page."><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="permanent">Permanent worker</option><option value="manager">Manager</option></Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone number"><Input inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="4-digit PIN"><Input inputMode="numeric" autoComplete="off" maxLength={4} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} /></Field>
        </div>
        <Field label="Monthly salary (₹)"><Input type="number" min={0} value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Create account</Button></div>
      </form>
    </Modal>
  );
}
function ResetPin({ user, onClose }: { user: User; onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run); const [pin, setPin] = useState(""); const { error, handle } = useAction();
  return (
    <Modal title={`Reset PIN: ${user.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); handle(run((d) => resetPin(d, me, user.id, pin)), onClose); }}>
        <Field label="New 4-digit PIN"><Input inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">Reset PIN</Button></div>
      </form>
    </Modal>
  );
}

function Slots() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [slots, setSlots] = useState(db.settings.slots); const [saved, setSaved] = useState(false); const { error, handle } = useAction();
  return (
    <Card title="Slot default times">
      <form className="space-y-3 p-4 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); setSaved(false); handle(run((d) => saveSlots(d, me, slots)), () => setSaved(true)); }}>
        {(["breakfast", "lunch", "dinner"] as Slot[]).map((s) => (
          <fieldset key={s} className="grid grid-cols-2 gap-3"><legend className="mb-1 text-sm font-semibold capitalize">{s}</legend>
            <Field label="Start"><Input type="time" value={slots[s].start} onChange={(e) => setSlots({ ...slots, [s]: { ...slots[s], start: e.target.value } })} /></Field>
            <Field label="End"><Input type="time" value={slots[s].end} onChange={(e) => setSlots({ ...slots, [s]: { ...slots[s], end: e.target.value } })} /></Field>
          </fieldset>
        ))}
        <ErrorBox>{error}</ErrorBox>
        {saved && <p role="status" className="text-sm font-semibold text-ok">Saved. New bookings use these times.</p>}
        <Button type="submit">Save slot times</Button>
      </form>
    </Card>
  );
}

function Roles() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [name, setName] = useState(""); const { error, handle } = useAction();
  return (
    <Card title="Assignment roles">
      <Rows>{db.assignmentRoles.map((r) => (
        <li key={r.id} className="flex items-center gap-2 px-4 py-2">
          <Input aria-label={`Rename ${r.name}`} className="flex-1" value={r.name} onChange={(e) => run((d) => renameRole(d, me, r.id, e.target.value || " "))} />
          {!r.active && <Badge>Retired</Badge>}
          <Button variant="ghost" onClick={() => run((d) => setRoleActive(d, me, r.id, !r.active))}>{r.active ? "Retire" : "Restore"}</Button>
        </li>
      ))}</Rows>
      <form className="flex items-end gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); handle(run((d) => addRole(d, me, name)), () => setName("")); }}>
        <Field className="flex-1" label="New role"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Button type="submit" variant="secondary">Add</Button>
      </form>
      {error && <div className="px-4 pb-4"><ErrorBox>{error}</ErrorBox></div>}
    </Card>
  );
}

function Audit() {
  const db = useDb();
  return (
    <Card title="Audit log (changes made in this browser)">
      {db.audit.length === 0 ? <Empty>No changes yet. Change a booking, stock or the ledger and it appears here.</Empty> : (
        <Rows>{db.audit.slice(0, 200).map((a) => <li key={a.id} className="px-4 py-2.5"><div className="text-sm">{a.summary}</div><div className="text-xs text-muted">{fmtDateTime(a.at)} · {db.users.find((u) => u.id === a.userId)?.name} · {a.entity}</div></li>)}</Rows>
      )}
    </Card>
  );
}

const CONFIRM = [
  ["N1. Repair arithmetic", "Section 7.1 writes to_repair as +damaged, but on_hand = SUM(qty_delta) would then raise on-hand stock. The prototype keeps to_repair and repaired out of on-hand and tracks them in in_repair. Write-off reduces both."],
  ["N2. Manager's Expenses tab", "Wireframe 2 shows the Manager other people's expenses, but LEDG-08 and the matrix say own entries only. The prototype follows LEDG-08."],
  ["N3. Wireframe alert date", "\"Wedding, 3 Nov (14 h overdue)\" is in the future on 2 Nov, so the sample overdue wedding is two days back."],
  ["N4. Open points O1 to O6", "All use the document's proposed defaults: Manager advances to temps only, no partial dispatch, workers see own entries only, the four starter roles, no second checklist sign-off."],
  ["N5. Temp balance", "PAY-03 asks for a balance but doesn't define it, and D15 has no agreed rate. The prototype uses wages recorded − advances given. Please confirm."],
  ["N6. Voiding a purchase", "The document doesn't say what happens to stock. The prototype reverses the stock the purchase added and blocks 24-hour delete on purchases."],
  ["N7. Tentative bookings and workers", "The document doesn't say whether workers see Tentative assignments. The prototype hides them until Confirmed."],
  ["N8. Back-to-back warning", "Section 7 gives no window. The prototype warns when an earlier booking holding the item ends within 24 hours before the start."],
  ["N9. Utilisation", "REP-03 doesn't define it. The prototype shows quantity-days out as a share of on-hand stock over the last 30 days."],
  ["N10. Stock lock wording", "D26 says stock locks \"from confirmation\" and section 6 says \"from the booking's start\". The prototype follows section 7: a Confirmed booking blocks any overlapping window, whenever it is checked."],
];
const LIMITS = [
  "No server. Customer details and money are hidden by the screens, but the sample data is in the browser. The real build strips them on the server (section 8.2).",
  "Changes stay in this browser and don't sync between devices. Sample data rebuilds each day, and with Reset demo.",
  "PINs are simulated and not hashed. Photos stay in this browser, compressed, instead of going to Cloudflare R2.",
  "Scheduled jobs are simulated: alerts are worked out when a page loads.",
  "All names, phone numbers and amounts are invented. Sample photos are labelled as samples.",
];

function Notes() {
  const reset = useStore((s) => s.resetDemo); const setSession = useStore((s) => s.setSession); const router = useRouter();
  const [ask, setAsk] = useState(false);
  return (
    <div className="space-y-4">
      <Card title="To confirm with the client">
        <Rows>{CONFIRM.map(([t, b]) => <li key={t} className="px-4 py-3"><div className="text-sm font-semibold">{t}</div><p className="mt-0.5 text-sm text-muted">{b}</p></li>)}</Rows>
      </Card>
      <Card title="What this prototype doesn't do">
        <ul className="list-disc space-y-1.5 py-3 pl-8 pr-4 text-sm text-muted">{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </Card>
      <Card title="Reset demo" className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-muted">Puts all sample data back and logs you out.</p><Button variant="danger" onClick={() => setAsk(true)}>Reset demo</Button></div>
      </Card>
      {ask && <ConfirmModal title="Reset the demo?" danger confirmLabel="Reset demo" body="Every change made in this browser is lost." onClose={() => setAsk(false)} onConfirm={() => { reset(); setSession(null); router.replace("/login"); }} />}
    </div>
  );
}
