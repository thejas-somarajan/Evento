"use client";
import { CalendarClock, ChevronRight, ExternalLink, MapPin, Package, Star, UserRound, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Badge, StatusBadge, TypeBadge } from "@/components/ui";
import { can, isLeadOf } from "@/lib/policy";
import { assignmentItemsForWorker, type WorkerBooking } from "@/lib/serializers";
import { useDb, useMe } from "@/lib/store";
import { fmtDate, fmtRange } from "@/lib/time";

const Row = ({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) => (
  <div className="flex gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-paper text-muted"><Icon size={20} /></span>
    <div className="min-w-0"><div className="text-xs font-semibold text-muted">{label}</div><div className="text-sm">{children}</div></div>
  </div>
);

/** STAFF-05: date, time, venue, map, role, lead name, item list. No customer name, phone or amounts. */
export function AssignmentCard({ booking, link = true, compact = false }: { booking: WorkerBooking; link?: boolean; compact?: boolean }) {
  const db = useDb(); const me = useMe()!;
  const mine = db.bookingStaff.find((s) => s.bookingId === booking.id && s.userId === me.id);
  const role = db.assignmentRoles.find((r) => r.id === mine?.assignmentRoleId);
  const lead = db.bookingStaff.find((s) => s.bookingId === booking.id && s.isLead);
  const leadName = db.users.find((u) => u.id === lead?.userId)?.name;
  const full = db.bookings.find((b) => b.id === booking.id)!;
  const amLead = isLeadOf(db, me, full);
  if (compact && link) return (
    <Link href={`/assignment/${booking.id}`} aria-label={`View ${booking.title}`}
      className={`flex items-center gap-3 rounded-2xl border border-line border-l-[3px] bg-white p-3 shadow-card transition-colors hover:bg-paper ${booking.type === "rental" ? "border-l-rental" : "border-l-brand"}`}>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <TypeBadge type={booking.type} />
          {amLead && <Badge tone="gold"><Star size={13} className="mr-1 fill-current" />You are the lead</Badge>}
        </div>
        <h2 className="break-words text-sm font-bold">{booking.venueName || booking.title}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1"><CalendarClock size={15} aria-hidden className="shrink-0" />{fmtRange(booking.startAt, booking.endAt)}</span>
          <span>· {role?.name ?? "Role not set"}</span>
        </p>
      </div>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-brand" />
    </Link>
  );
  if (me.role === "worker" && me.workerType === "temporary") return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="mb-4 flex flex-wrap items-center gap-1.5"><TypeBadge type={booking.type} />
        {(booking.status === "completed" || booking.status === "cancelled") && <StatusBadge status={booking.status} />}</div>
      <div className="space-y-3">
        <div className="rounded-xl bg-brand-soft p-3"><p className="text-xs font-semibold text-brand">Team lead</p><h2 className="text-lg font-bold">{leadName ?? "Team lead not assigned"}</h2></div>
        <Row icon={MapPin} label="Where">{booking.venueAddress || booking.venueName}
          {booking.mapUrl && <a href={booking.mapUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1 font-semibold text-brand underline">Open map <ExternalLink size={16} /></a>}
        </Row>
        <Row icon={CalendarClock} label="When"><span className="font-bold">{fmtDate(booking.startAt)} · {fmtRange(booking.startAt, booking.endAt)}</span></Row>
        <Row icon={Wrench} label="Your job">{role?.name ?? "Not set"}</Row>
      </div>
      {link && <Link href={`/assignment/${booking.id}`} className="mt-4 flex min-h-11 items-center justify-center gap-1 rounded-xl border border-line text-sm font-semibold hover:bg-paper">View tasks<ChevronRight size={19} /></Link>}
    </article>
  );
  const items = assignmentItemsForWorker(db, me, booking.id).map((l) => `${db.stockItems.find((i) => i.id === l.stockItemId)?.name} ${l.qty}`);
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
