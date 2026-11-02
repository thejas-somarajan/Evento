"use client";
import { ArrowLeft, ClipboardCheck, Image as ImageIcon, Truck } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { AssignmentCard } from "@/components/AssignmentCard";
import { LedgerFormModal } from "@/components/LedgerForm";
import { ChecklistPanel, DispatchList, PhotosPanel } from "@/components/panels";
import { Button, Card, NotAllowed, Tabs } from "@/components/ui";
import { can, isAssigned, isLeadOf } from "@/lib/policy";
import { bookingForWorker } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import type { LedgerCategory } from "@/lib/types";

type Tab = "items" | "checklist" | "photos";

export default function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const db = useDb(); const me = useMe()!;
  const raw = db.bookings.find((b) => b.id === id);
  const [tab, setTab] = useState<Tab>("items"); const [log, setLog] = useState<LedgerCategory | null>(null);
  // Same response for "not yours" and "doesn't exist": an ID in a URL never reveals another booking.
  if (!raw || !isAssigned(db, me.id, id) || raw.status === "tentative" || raw.status === "cancelled") return <NotAllowed />;
  const booking = bookingForWorker(raw);
  const lead = isLeadOf(db, me, raw);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/today" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={16} />Today</Link>
      <AssignmentCard booking={booking} link={false} />
      {can(db, me, "ledger.field") && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setLog("Petrol")}>Log petrol</Button>
          <Button variant="secondary" onClick={() => setLog("Event expense")}>Log event expense</Button>
        </div>
      )}
      {lead ? (
        <>
          <Tabs tabs={[{ id: "items" as Tab, label: "1. Dispatch", icon: Truck }, { id: "checklist" as Tab, label: "2. Return checklist", icon: ClipboardCheck }, { id: "photos" as Tab, label: "Photos", icon: ImageIcon }]} active={tab} onChange={setTab} />
          {tab === "items" && <Card title="Tick lines as the vehicle is loaded"><DispatchList booking={booking} /></Card>}
          {tab === "checklist" && <ChecklistPanel booking={booking} />}
          {tab === "photos" && <PhotosPanel booking={booking} />}
        </>
      ) : <Card title="Item list"><DispatchList booking={booking} /></Card>}
      {log && <LedgerFormModal initial={log} categories={["Petrol", "Event expense"]} bookingId={log === "Event expense" ? id : undefined} onClose={() => setLog(null)} />}
    </div>
  );
}
