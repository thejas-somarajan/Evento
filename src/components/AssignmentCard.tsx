"use client";
import { accountDisplayName } from "@/lib/branding";
import {
  CalendarClock,
  ChevronRight,
  ExternalLink,
  MapPin,
  Package,
  Star,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { CategoryIcon } from "./Atmosphere";
import { Badge, StatusBadge, TypeBadge, LinkButton } from "@/components/ui";
import { useMe } from "@/lib/api/hooks";
import type { Schema } from "@/lib/api/types";
import { fmtDate, fmtRange } from "@/lib/time";
const Row = ({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) => (
  <div className="flex gap-3">
    <CategoryIcon icon={Icon} className="size-9" />
    <div className="min-w-0">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  </div>
);
export function AssignmentCard({
  view,
  link = true,
  compact = false,
}: {
  view: Schema<"WorkerAssignmentView">;
  link?: boolean;
  compact?: boolean;
}) {
  const me = useMe();
  const { booking: b, isLead, assignmentRoleName, leadName } = view;
  const badges = (
    <>
      <TypeBadge type={b.type} />
      {isLead && (
        <Badge tone="warm">
          <Star size={13} className="mr-1 fill-current" />
          You are the lead
        </Badge>
      )}
    </>
  );
  if (compact && link)
    return (
      <Link
        href={`/assignment/${b.id}`}
        aria-label={`View ${b.title}`}
        className={`flex items-center gap-3 rounded-2xl border border-white bg-white p-3 shadow-card transition-colors hover:bg-paper ${b.type === "rental" ? "border-l-rental" : "border-l-brand"}`}
      >
        <CategoryIcon
          icon={CalendarClock}
          tone={b.type === "rental" ? "mint" : "violet"}
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {badges}
          </div>
          <h2 className="break-words text-sm font-semibold">
            {b.venueName || b.title}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
            <CalendarClock size={15} />
            {fmtRange(b.startAt, b.endAt)} ·{" "}
            {assignmentRoleName || "Role not set"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {view.taskProgress.completedCount} / {view.taskProgress.totalCount}{" "}
            tasks complete
          </p>
        </div>
        <ChevronRight size={20} className="shrink-0 text-brand" />
      </Link>
    );
  const temporary = me?.workerType === "temporary";
  return (
    <article className="ui-card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {badges}
        {["completed", "cancelled"].includes(b.status) && (
          <StatusBadge status={b.status} />
        )}
      </div>
      {link ? (
        <h2 className="sr-only">{b.title}</h2>
      ) : (
        <h1 className="sr-only">{b.title}</h1>
      )}
      <div className="space-y-3">
        {temporary && (
          <div className="rounded-xl bg-brand-soft p-3">
            <p className="text-xs font-semibold text-brand">Team lead</p>
            <h2 className="text-lg font-semibold">
              {accountDisplayName(leadName) || "Team lead not assigned"}
            </h2>
          </div>
        )}
        <Row icon={CalendarClock} label="When">
          <strong>
            {fmtDate(b.startAt)} · {fmtRange(b.startAt, b.endAt)}
          </strong>
        </Row>
        <Row icon={MapPin} label="Where">
          {b.venueAddress || b.venueName}
          {b.mapUrl && /^https?:\/\//.test(b.mapUrl) && (
            <LinkButton
              variant="soft"
              size="compact"
              href={b.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2"
            >
              Open map
              <ExternalLink size={16} aria-hidden="true" />
            </LinkButton>
          )}
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row icon={Wrench} label="Your job">
            {assignmentRoleName || "Not set"}
          </Row>
          {!temporary && (
            <Row icon={UserRound} label="Team lead">
              {isLead ? "You" : accountDisplayName(leadName) || "None"}
            </Row>
          )}
        </div>
        {!temporary && !!view.items?.length && (
          <Row icon={Package} label="Items to bring back">
            {view.items.map((i) => `${i.name} ${i.qty}`).join(" · ")}
          </Row>
        )}
      </div>
      {link && (
        <LinkButton
          variant={isLead ? "primary" : "soft"}
          href={`/assignment/${b.id}`}
          className="mt-4 w-full"
        >
          {temporary
            ? "View tasks"
            : isLead
              ? "Open: dispatch, checklist, photos"
              : "View assignment"}
          <ChevronRight size={19} aria-hidden="true" />
        </LinkButton>
      )}
    </article>
  );
}
