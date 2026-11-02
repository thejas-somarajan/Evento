"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BookingForm } from "@/components/BookingForm";
import { Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { useDb, useMe } from "@/lib/store";

function Inner() {
  const db = useDb(); const me = useMe()!; const router = useRouter(); const date = useSearchParams().get("date") ?? undefined;
  if (!can(db, me, "booking.edit")) return <NotAllowed />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="New booking" />
      <Card className="p-4"><BookingForm date={date} onDone={(id) => router.replace(`/bookings/${id}?tab=stock`)} /></Card>
    </div>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
