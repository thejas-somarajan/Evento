"use client";

import { Suspense } from "react";
import { CalendarView } from "@/components/CalendarView";
import { LinkButton, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { useDb, useMe } from "@/lib/store";

export default function CalendarPage() {
  const db = useDb(); const me = useMe()!;
  if (!can(db, me, "booking.viewAll")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="Calendar" action={<div className="hidden sm:block"><LinkButton href="/bookings/new">+ New booking</LinkButton></div>} />
      <Suspense fallback={<div className="h-96 rounded-xl border border-line bg-white" />}>
        <CalendarView canCreate={can(db, me, "booking.edit")} />
      </Suspense>
    </>
  );
}
