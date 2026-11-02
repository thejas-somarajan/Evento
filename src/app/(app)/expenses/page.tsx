"use client";
import { useState } from "react";
import { LedgerFormModal } from "@/components/LedgerForm";
import { LedgerList } from "@/components/LedgerList";
import { Button, Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { ledgerForUser } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import type { LedgerCategory } from "@/lib/types";

export default function ExpensesPage() {
  const db = useDb(); const me = useMe()!; const [log, setLog] = useState<LedgerCategory | null>(null);
  if (!can(db, me, "ledger.field")) return <NotAllowed />;
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="My expenses" sub="You can edit or delete an entry for 24 hours after adding it." />
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Button onClick={() => setLog("Petrol")}>Log petrol</Button>
        <Button onClick={() => setLog("Event expense")}>Log event expense</Button>
      </div>
      <Card title="My entries"><LedgerList entries={ledgerForUser(db, me)} /></Card>
      {log && <LedgerFormModal initial={log} categories={["Petrol", "Event expense"]} onClose={() => setLog(null)} />}
    </div>
  );
}
