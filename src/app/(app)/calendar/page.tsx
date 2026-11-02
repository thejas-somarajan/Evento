"use client";
import { CalendarView } from "@/components/CalendarView";
import { LinkButton, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { useDb, useMe } from "@/lib/store";

export default function CalendarPage() {
  const db = useDb(); const me = useMe()!;
  if (!can(db, me, "booking.viewAll")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="Calendar" sub="Tap a date to start a booking." action={<LinkButton href="/bookings/new">+ New booking</LinkButton>} />
      <CalendarView canCreate={can(db, me, "booking.edit")} />
    </>
  );
}
