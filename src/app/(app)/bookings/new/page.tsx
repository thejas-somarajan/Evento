"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BookingForm } from "@/components/BookingForm";
import { Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { useDb, useMe } from "@/lib/store";

function Inner() {
  const db = useDb(); const me = useMe()!; const router = useRouter(); const params = useSearchParams();
  const date = params.get("date") ?? undefined;
  const rental = params.get("type") === "rental";
  if (!can(db, me, "booking.edit")) return <NotAllowed />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title={rental ? "New rental" : "New booking"} />
      <Card className="p-4"><BookingForm date={date} initialType={rental ? "rental" : "event"}
        onDone={(id) => router.replace(`/bookings/${id}?tab=stock${rental ? "&from=rentals" : ""}`)} /></Card>
    </div>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
