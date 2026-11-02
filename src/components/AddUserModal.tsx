"use client";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { Button, ErrorBox, Field, Input, Modal, Select, useAction } from "@/components/ui";
import { toPaise } from "@/lib/format";
import { createUser } from "@/lib/services/people";
import { useMe, useStore } from "@/lib/store";

type Kind = "manager" | "permanent" | "temporary";
const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "manager", label: "Manager", hint: "Runs the day-to-day." },
  { id: "permanent", label: "Permanent worker", hint: "Salaried staff." },
  { id: "temporary", label: "Temporary worker", hint: "Active at once, with no approval step. Sees their schedule and check-in." },
];

export function AddUserModal({ onClose }: { onClose: () => void }) {
  const me = useMe()!; const run = useStore((s) => s.run);
  const [f, setF] = useState({ name: "", phone: "", password: "", kind: "temporary" as Kind, salary: "" });
  const [created, setCreated] = useState(false);
  const { error, handle } = useAction();
  const kind = KINDS.find((k) => k.id === f.kind)!;

  if (created) {
    return (
      <Modal title="User added" onClose={onClose}>
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-ok"><CircleCheck size={18} />{f.name.trim()} can log in now.</p>
          <p className="text-sm text-muted">Share these details with them. They can change the password under Me.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-paper p-3 text-sm">
            <dt className="text-muted">Phone number</dt><dd className="font-semibold">{f.phone.trim()}</dd>
            <dt className="text-muted">Password</dt><dd className="break-all font-semibold">{f.password}</dd>
          </dl>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Add user" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const worker = f.kind !== "manager";
        handle(run((d) => createUser(d, me, {
          name: f.name, phone: f.phone, password: f.password,
          role: worker ? "worker" : "manager", workerType: worker ? (f.kind as "permanent" | "temporary") : undefined,
          monthlySalaryPaise: f.kind === "temporary" ? undefined : toPaise(f.salary || 0),
        })), () => setCreated(true));
      }}>
        <Field label="Account type" hint={kind.hint}>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</Select>
        </Field>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Phone number" hint="They log in with this."><Input inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Password" hint="At least 4 characters. They log in with this."><Input autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {f.kind !== "temporary" && <Field label="Monthly salary (₹)"><Input type="number" min={0} value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} /></Field>}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">Add user</Button></div>
      </form>
    </Modal>
  );
}
