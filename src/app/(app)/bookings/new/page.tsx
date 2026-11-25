"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookingForm } from "@/components/BookingForm";
import { Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/permissions";
import { useMe } from "@/lib/api/hooks";
function Inner() {
  const me = useMe();
  const router = useRouter();
  const search = useSearchParams();
  if (!can(me, "bookings.create", me?.role !== "worker")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="New booking" />
      <Card>
        <div className="p-4">
          <BookingForm
            date={search.get("date") || undefined}
            initialType={search.get("type") === "rental" ? "rental" : "event"}
            onDone={(id) => router.push(`/bookings/${id}`)}
          />
        </div>
      </Card>
    </>
  );
}
export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
