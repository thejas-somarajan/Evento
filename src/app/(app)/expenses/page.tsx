"use client";
import { useState } from "react";
import { LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { TempExpenses } from "@/components/TempExpenses";
import { Button, Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { ledgerForUser } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import type { LedgerCategory } from "@/lib/types";

export default function ExpensesPage() {
  const db = useDb(); const me = useMe()!; const [log, setLog] = useState<LedgerCategory | null>(null);
  const fieldExpenses = can(db, me, "ledger.field");
  const worker = me.role === "worker" && me.workerType === "permanent" && me.status === "active";
  if (!fieldExpenses && !worker) return <NotAllowed />;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="My expenses" />
      {worker && <TempExpenses />}
      {fieldExpenses && <>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setLog("Petrol")}>Log petrol</Button>
          <Button onClick={() => setLog("Event expense")}>Log event expense</Button>
        </div>
        <Card title="My entries" hint="Use Temp expenses to settle purchases made with issued cash. Other entries can be edited for 24 hours.">
          <LedgerList entries={ledgerForUser(db, me)} />
        </Card>
      </>}
      {log && <LedgerFormModal initial={log} categories={["Petrol", "Event expense"]} onClose={() => setLog(null)} />}
    </div>
  );
}
