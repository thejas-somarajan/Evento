"use client";
import { useState } from "react";
import { AddUserModal } from "@/components/AddUserModal";
import { AccountSearch } from "@/components/AccountFilters";
import { StaffPaymentDialog } from "@/components/StaffPayments";
import { Avatar, Badge, Button, Card, ConfirmModal, Empty, ErrorBox, LinkButton, NotAllowed, PageTitle, Rows, Select, StatusBadge, useAction } from "@/components/ui";
import { roleLabel } from "@/lib/format";
import { matchesAccountSearch } from "@/lib/accountSearch";
import { can, canViewSalary } from "@/lib/policy";
import { decideSignup, setActive } from "@/lib/services/people";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";
import type { User } from "@/lib/types";

export default function StaffPage() {
  const db = useDb(); const me = useMe()!; const run = useStore((s) => s.run);
  const [filter, setFilter] = useState("all"); const [copied, setCopied] = useState(false); const [off, setOff] = useState<User | null>(null); const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [payments, setPayments] = useState<string>();
  const { error, handle } = useAction();
  if (!can(db, me, "approvals.decide")) return <NotAllowed />;
  const pending = db.users.filter((u) => u.status === "pending");
  const staff = db.users.filter((u) => u.status !== "pending" && u.role !== "owner" &&
    (filter === "all" || (filter === "inactive" ? u.status === "inactive" : u.status === "active" && u.workerType === filter)) &&
    matchesAccountSearch(query, u.name, u.phone, roleLabel(u)));
  const link = typeof window !== "undefined" ? `${window.location.origin}/signup` : "/signup";
  return (
    <>
      <PageTitle title="Staff" sub="Permanent and temporary workers, and sign-up approvals." action={
        <>
          {can(db, me, "settings.manage") && <Button onClick={() => setAdding(true)}>+ Add user</Button>}
          <LinkButton variant="secondary" href="/attendance">Attendance and leave</LinkButton>
          <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt("Copy the sign-up link", link); } }}>{copied ? "Link copied" : "Copy temp sign-up link"}</Button>
        </>
      } />
      <ErrorBox>{error}</ErrorBox>
      <Card className="mb-4" title={<span className="flex items-center gap-2">Waiting for approval {pending.length > 0 && <Badge tone="gold">{pending.length}</Badge>}</span>}>
        {pending.length === 0 ? <Empty>No sign-ups are waiting.</Empty> : (
          <Rows>{pending.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <Avatar name={u.name} /><div className="min-w-40 flex-1"><div className="text-sm font-semibold">{u.name}</div><div className="text-xs text-muted">{u.phone} · signed up {fmtDateTime(u.createdAt)}</div></div>
              <Button variant="secondary" onClick={() => handle(run((d) => decideSignup(d, me, u.id, false)))}>Reject</Button>
              <Button onClick={() => handle(run((d) => decideSignup(d, me, u.id, true)))}>Approve</Button>
            </li>
          ))}</Rows>
        )}
      </Card>
      <Card title="All staff" action={
        <Select aria-label="Filter staff" className="w-auto" value={filter} onValueChange={(value) => setFilter(value)}>
          <option value="all">All</option><option value="permanent">Permanent</option><option value="temporary">Temporary</option><option value="inactive">Inactive</option>
        </Select>
      }>
        <div className="border-b border-line px-4 py-3"><AccountSearch label="Search staff" value={query} onChange={setQuery} /></div>
        {staff.length === 0 ? <Empty>No staff match this filter.</Empty> : (
          <Rows>{staff.map((u) => {
            const canToggle = u.role !== "manager" || me.role === "owner";
            const tempPayments = u.workerType === "temporary" && can(db, me, "pay.temp");
            return (
              <li key={u.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <Avatar name={u.name} /><div className="min-w-40 flex-1"><div className="text-sm font-semibold">{u.name}</div><div className="text-xs text-muted"><a href={`tel:${u.phone}`} className="inline-flex min-h-11 items-center underline">{u.phone}</a> · {roleLabel(u)}</div></div>
                <StatusBadge status={u.status} />
                {(tempPayments || canViewSalary(db, me, u)) && (
                  <Button variant="secondary" onClick={() => setPayments(u.id)}>{tempPayments ? "Temp payments" : "Salary and payments"}</Button>
                )}
                {canToggle && (u.status === "active"
                  ? <Button variant="ghost" onClick={() => setOff(u)}>Deactivate</Button>
                  : <Button variant="ghost" onClick={() => handle(run((d) => setActive(d, me, u.id, true)))}>Reactivate</Button>)}
              </li>
            );
          })}</Rows>
        )}
      </Card>
      {adding && <AddUserModal onClose={() => setAdding(false)} />}
      {payments && <StaffPaymentDialog userId={payments} allowSalaryEditing onClose={() => setPayments(undefined)} />}
      {off && <ConfirmModal title={`Deactivate ${off.name}?`} danger confirmLabel="Deactivate" body="Their sessions end at once and they can't log in. Their history is kept." onClose={() => setOff(null)} onConfirm={() => { handle(run((d) => setActive(d, me, off.id, false))); setOff(null); }} />}
    </>
  );
}
