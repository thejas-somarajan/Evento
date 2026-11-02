"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Badge, StatusBadge, TypeBadge } from "@/components/ui";
import { isLeadOf } from "@/lib/policy";
import type { WorkerBooking } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import { fmtDate, fmtRange } from "@/lib/time";

/** STAFF-05: date, time, venue, map, role, lead name, item list. No customer name, phone or amounts. */
export function AssignmentCard({ booking, link = true }: { booking: WorkerBooking; link?: boolean }) {
  const db = useDb(); const me = useMe()!;
  const mine = db.bookingStaff.find((s) => s.bookingId === booking.id && s.userId === me.id);
  const role = db.assignmentRoles.find((r) => r.id === mine?.assignmentRoleId);
  const lead = db.bookingStaff.find((s) => s.bookingId === booking.id && s.isLead);
  const leadName = db.users.find((u) => u.id === lead?.userId)?.name;
  const items = db.bookingItems.filter((l) => l.bookingId === booking.id).map((l) => `${db.stockItems.find((i) => i.id === l.stockItemId)?.name} ${l.qty}`);
  const full = db.bookings.find((b) => b.id === booking.id)!;
  const amLead = isLeadOf(db, me, full);
  return (
    <article className="rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-center gap-2"><TypeBadge type={booking.type} />{booking.status === "completed" && <StatusBadge status="completed" />}{amLead && <Badge tone="gold">You are the lead</Badge>}</div>
      <h2 className="mt-2 font-bold">{fmtDate(booking.startAt)} · {fmtRange(booking.startAt, booking.endAt)}</h2>
      <p className="mt-1 text-sm">{booking.venueAddress}</p>
      {booking.mapUrl && <a href={booking.mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand underline">Open map <ExternalLink size={13} /></a>}
      <dl className="mt-1 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-xs font-semibold text-muted">Your role</dt><dd>{role?.name ?? "Not set"}</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Lead</dt><dd>{amLead ? "You" : leadName ?? "None"}</dd></div>
      </dl>
      {items.length > 0 && <p className="mt-3 text-sm"><span className="text-xs font-semibold text-muted">Items to bring back: </span>{items.join(" · ")}</p>}
      {link && <Link href={`/assignment/${booking.id}`} className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-line text-sm font-semibold hover:bg-paper">{amLead ? "Open: dispatch, checklist, photos" : "View assignment"}</Link>}
    </article>
  );
}
