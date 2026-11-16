"use client";
import { ArrowLeft, ClipboardCheck, Image as ImageIcon, Truck } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { AssignmentCard } from "@/components/AssignmentCard";
import { EventPhotos } from "@/components/EventPhotos";
import { LedgerFormModal } from "@/components/LedgerForm";
import { ChecklistPanel, DispatchList, InternalPhotosPanel } from "@/components/panels";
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
  const eventPhotos = can(db, me, "gallery.upload", raw);
  const tabs = [
    { id: "items" as const, label: lead ? "1. Dispatch" : "Items", icon: Truck },
    ...(lead ? [{ id: "checklist" as const, label: "2. Return checklist", icon: ClipboardCheck }] : []),
    ...(lead || eventPhotos ? [{ id: "photos" as const, label: "Photos", icon: ImageIcon }] : []),
  ];
  const activeTab = tabs.some(({ id }) => id === tab) ? tab : "items";
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/today" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={20} />Today</Link>
      <AssignmentCard booking={booking} link={false} />
      {can(db, me, "ledger.field") && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setLog("Petrol")}>Log petrol</Button>
          <Button variant="secondary" onClick={() => setLog("Event expense")}>Log event expense</Button>
        </div>
      )}
      {tabs.length > 1 && <Tabs tabs={tabs} active={activeTab} onChange={setTab} />}
      {activeTab === "items" && <Card title={lead ? "Tick lines as the vehicle is loaded" : "Item list"}><DispatchList booking={booking} /></Card>}
      {activeTab === "checklist" && <ChecklistPanel booking={booking} />}
      {activeTab === "photos" && <div className="space-y-4">
        {eventPhotos && <EventPhotos bookingId={id} />}
        {lead && <InternalPhotosPanel booking={booking} />}
      </div>}
      {log && <LedgerFormModal initial={log} categories={["Petrol", "Event expense"]} bookingId={log === "Event expense" ? id : undefined} onClose={() => setLog(null)} />}
    </div>
  );
}
