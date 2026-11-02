"use client";
import { AssignmentCard } from "@/components/AssignmentCard";
import { PageTitle } from "@/components/ui";
import { assignedBookings } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import { istYmd } from "@/lib/time";

export default function SchedulePage() {
  const db = useDb(); const me = useMe()!; const today = istYmd();
  const all = assignedBookings(db, me);
  const upcoming = all.filter((b) => istYmd(b.endAt) >= today && b.status !== "completed");
  const earlier = all.filter((b) => !upcoming.includes(b)).reverse();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="My schedule" sub="Only the jobs you are assigned to." />
      {upcoming.length === 0 ? <p className="rounded-2xl border border-line bg-white p-6 shadow-card text-center text-sm text-muted">Nothing coming up.</p> : upcoming.map((b) => <AssignmentCard key={b.id} booking={b} />)}
      {earlier.length > 0 && <><h2 className="pt-2 text-sm font-bold text-muted">Earlier</h2>{earlier.map((b) => <AssignmentCard key={b.id} booking={b} />)}</>}
    </div>
  );
}
