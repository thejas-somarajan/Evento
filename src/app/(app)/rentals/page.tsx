"use client";

import { ArrowRight, ClipboardCheck, Clock, Package, Truck } from "lucide-react";
import { useState } from "react";
import { Badge, Card, Empty, LinkButton, NotAllowed, PageTitle, StatusBadge, Tabs } from "@/components/ui";
import { can } from "@/lib/policy";
import { rentalCategoryLabel } from "@/lib/rentalCategories";
import { useDb, useMe } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";
import type { Booking, Db } from "@/lib/types";

type Tab = "out" | "upcoming" | "returned";

function rentalTab(booking: Booking, lines: Db["bookingItems"], now: number): Tab {
  if (booking.status === "completed") return "returned";
  return booking.status === "confirmed" && (Date.parse(booking.startAt) <= now || lines.some((line) => line.dispatchStatus === "dispatched")) ? "out" : "upcoming";
}

export default function RentalsPage() {
  const db = useDb();
  const me = useMe();
  const [tab, setTab] = useState<Tab>("out");
  if (!can(db, me, "booking.viewAll")) return <NotAllowed />;
  const now = Date.now();
  const rentals = db.bookings.filter((booking) => booking.type === "rental" && booking.status !== "cancelled")
    .map((booking) => {
      const lines = db.bookingItems.filter((line) => line.bookingId === booking.id);
      const returnedAt = db.checklists.find((checklist) => checklist.bookingId === booking.id)?.submittedAt;
      return { booking, lines, returnedAt, group: rentalTab(booking, lines, now) };
    });
  const rows = rentals.filter((rental) => rental.group === tab).sort((first, second) =>
    tab === "returned"
      ? (second.returnedAt ?? second.booking.endAt).localeCompare(first.returnedAt ?? first.booking.endAt)
      : first.booking.endAt.localeCompare(second.booking.endAt),
  );
  const empty = { out: "No rentals are out right now.", upcoming: "No upcoming rentals.", returned: "No returned rentals yet." };

  return (
    <>
      <PageTitle title="Rentals" action={<LinkButton href="/bookings/new?type=rental">+ New rental</LinkButton>} />
      <Tabs<Tab> tabs={[
        { id: "out", label: "Out now", icon: Truck, count: rentals.filter((rental) => rental.group === "out").length },
        { id: "upcoming", label: "Upcoming", icon: Clock, count: rentals.filter((rental) => rental.group === "upcoming").length },
        { id: "returned", label: "Returned", icon: ClipboardCheck, count: rentals.filter((rental) => rental.group === "returned").length },
      ]} active={tab} onChange={setTab} />
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        {rows.length === 0 && <Card><Empty icon={Truck}>{empty[tab]}</Empty></Card>}
        {rows.map(({ booking, lines, returnedAt }) => {
          const overdue = tab === "out" && Date.parse(booking.endAt) <= now;
          const stockHref = `/bookings/${booking.id}?tab=stock&from=rentals`;
          const returnHref = `/bookings/${booking.id}?tab=checklist&from=rentals`;
          return (
            <Card key={booking.id} title={booking.title} icon={Truck}
              hint={booking.customerName || booking.venueName} action={overdue ? <Badge tone="danger">Overdue</Badge> : <StatusBadge status={booking.status} />}>
              <div className="space-y-3 p-4">
                <div className="text-sm text-muted">
                  <p>Category · {rentalCategoryLabel(booking)}</p>
                  {tab === "upcoming" && <p>Pickup {fmtDateTime(booking.startAt)}</p>}
                  <p>Due {fmtDateTime(booking.endAt)}</p>
                  {returnedAt && <p>Returned {fmtDateTime(returnedAt)}</p>}
                </div>
                {lines.length === 0 ? <p className="text-sm text-muted">No stock allocated.</p> : (
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {lines.map((line) => {
                      const item = db.stockItems.find((entry) => entry.id === line.stockItemId);
                      const returned = db.returnLines.find((entry) => entry.bookingItemId === line.id);
                      const status = line.dispatchStatus === "dispatched" ? "Dispatched" : tab === "out" ? "Dispatch unmarked" : "Reserved";
                      return (
                        <li key={line.id} className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-semibold"><Package size={16} className="shrink-0 text-muted" />{item?.name ?? "Item"} × {line.qty}</span>
                          {tab !== "returned" && <Badge tone={line.dispatchStatus === "dispatched" ? "info" : "neutral"}>{booking.status === "tentative" ? "Tentative" : status}</Badge>}
                          {returned && returned.damagedQty + returned.missingQty > 0 && (
                            <Badge tone="danger">{returned.damagedQty} damaged · {returned.missingQty} missing</Badge>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <LinkButton variant="secondary" href={stockHref}>Open rental <ArrowRight size={17} /></LinkButton>
                  {tab !== "upcoming" && <LinkButton href={returnHref}>{tab === "returned" ? "View return" : "Collect return"}</LinkButton>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
