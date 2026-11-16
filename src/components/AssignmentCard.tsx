"use client";
import { CalendarClock, ChevronRight, ExternalLink, MapPin, Package, Star, UserRound, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Badge, StatusBadge, TypeBadge } from "@/components/ui";
import { can, isLeadOf } from "@/lib/policy";
import type { WorkerBooking } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import { fmtDate, fmtRange } from "@/lib/time";

const Row = ({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) => (
  <div className="flex gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-paper text-muted"><Icon size={20} /></span>
    <div className="min-w-0"><div className="text-xs font-semibold text-muted">{label}</div><div className="text-sm">{children}</div></div>
  </div>
);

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
    <article className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <TypeBadge type={booking.type} />
        {booking.status === "completed" && <StatusBadge status="completed" />}
        {amLead && <Badge tone="gold"><Star size={14} className="mr-1 fill-current" />You are the lead</Badge>}
      </div>
      <div className="space-y-3">
        <Row icon={CalendarClock} label="When"><span className="font-bold">{fmtDate(booking.startAt)} · {fmtRange(booking.startAt, booking.endAt)}</span></Row>
        <Row icon={MapPin} label="Where">
          {booking.venueAddress}
          {booking.mapUrl && <a href={booking.mapUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1 font-semibold text-brand underline">Open map <ExternalLink size={16} /></a>}
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row icon={Wrench} label="Your job">{role?.name ?? "Not set"}</Row>
          <Row icon={UserRound} label="Team lead">{amLead ? "You" : leadName ?? "None"}</Row>
        </div>
        {items.length > 0 && <Row icon={Package} label="Items to bring back">{items.join(" · ")}</Row>}
      </div>
      {link && (
        <Link href={`/assignment/${booking.id}`} className={`mt-4 flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-semibold transition-colors ${amLead ? "bg-brand text-white hover:bg-brand-dark" : "border border-line hover:bg-paper"}`}>
          {amLead ? "Open: dispatch, checklist, photos" : can(db, me, "gallery.upload", full) ? "Open: items and photos" : "View assignment"}<ChevronRight size={19} />
        </Link>
      )}
    </article>
  );
}
