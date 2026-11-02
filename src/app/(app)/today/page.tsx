"use client";
import { useState } from "react";
import { AssignmentCard } from "@/components/AssignmentCard";
import { CheckInCard } from "@/components/CheckIn";
import { LedgerFormModal } from "@/components/LedgerForm";
import { Button, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { assignedBookings } from "@/lib/serializers";
import { alertsFor } from "@/lib/services/alerts";
import { AlertList } from "@/components/Shell";
import { useDb, useMe } from "@/lib/store";
import { fmtDate, istYmd } from "@/lib/time";
import type { LedgerCategory } from "@/lib/types";

export default function TodayPage() {
  const db = useDb(); const me = useMe()!;
  const [log, setLog] = useState<LedgerCategory | null>(null);
  const today = istYmd();
  const list = assignedBookings(db, me).filter((b) => b.status === "confirmed" && istYmd(b.startAt) <= today && istYmd(b.endAt) >= today);
  const alerts = alertsFor(db, me);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="Today" sub={fmtDate(today)} />
      <CheckInCard />
      {alerts.length > 0 && <div className="overflow-hidden rounded-xl border border-danger/30 bg-white"><AlertList alerts={alerts} /></div>}
      {list.length === 0 ? <p className="rounded-xl border border-line bg-white p-6 text-center text-sm text-muted">You have no assignments today.</p> : list.map((b) => <AssignmentCard key={b.id} booking={b} />)}
      {can(db, me, "ledger.field") && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setLog("Petrol")}>Log petrol</Button>
          <Button variant="secondary" onClick={() => setLog("Event expense")}>Log event expense</Button>
        </div>
      )}
      {log && <LedgerFormModal initial={log} categories={["Petrol", "Event expense"]} onClose={() => setLog(null)} />}
    </div>
  );
}
