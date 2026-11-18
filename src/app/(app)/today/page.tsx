"use client";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { AssignmentCard } from "@/components/AssignmentCard";
import { CheckInCard } from "@/components/CheckIn";
import { LedgerFormModal } from "@/components/LedgerForm";
import { Button, Empty, PageTitle } from "@/components/ui";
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
      <PageTitle title={`Hello, ${me.name.split(" ")[0]}`} sub={fmtDate(today)} />
      <CheckInCard />
      {alerts.length > 0 && <div className="overflow-hidden rounded-2xl border border-danger/30 bg-white"><AlertList alerts={alerts} /></div>}
      {list.length === 0 ? <div className="rounded-2xl border border-line bg-white shadow-card"><Empty icon={CalendarDays}>You have no assignments today. Check My schedule for upcoming jobs.</Empty></div> : list.map((b) => <AssignmentCard key={b.id} booking={b} compact />)}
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
