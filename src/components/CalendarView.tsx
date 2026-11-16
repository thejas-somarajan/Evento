"use client";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MobileCalendar } from "@/components/MobileCalendar";
import { SLOT_LABEL } from "@/lib/format";
import { useDb } from "@/lib/store";
import { addDays, isoToInput } from "@/lib/time";

const COLORS = { event: "#4338ca", rental: "#0f766e" };

export function CalendarView({ canCreate }: { canCreate: boolean }) {
  const search = useSearchParams();
  const [phone, setPhone] = useState<boolean | null>(null);
  useEffect(() => {
    const viewport = window.matchMedia("(width < 40rem)");
    const update = () => setPhone(viewport.matches);
    update();
    viewport.addEventListener("change", update);
    return () => viewport.removeEventListener("change", update);
  }, []);

  const requested = search.get("date");
  const parsed = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) ? new Date(`${requested}T00:00:00Z`) : null;
  const date = parsed && Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === requested ? requested : undefined;

  if (phone === null) return <div className="h-96 rounded-xl border border-line bg-white" />;
  return phone ? <MobileCalendar canCreate={canCreate} initialDate={date} /> : <DesktopCalendar canCreate={canCreate} initialDate={date} />;
}

function DesktopCalendar({ canCreate, initialDate }: { canCreate: boolean; initialDate?: string }) {
  const db = useDb();
  const router = useRouter();

  const events = useMemo(() => [
    ...db.bookings.filter((b) => b.status !== "cancelled").map((b) => ({
      id: b.id,
      title: `${b.type === "event" ? "EVENT" : "RENTAL"} · ${SLOT_LABEL[b.slot]} · ${b.title}${b.status === "tentative" ? " (Tentative)" : ""}`,
      start: isoToInput(b.startAt), end: isoToInput(b.endAt),
      classNames: [`st-${b.status}`], extendedProps: { color: COLORS[b.type], kind: "booking" },
    })),
    ...db.leave.filter((l) => l.status === "approved").map((l) => ({
      id: l.id, title: `Leave: ${db.users.find((u) => u.id === l.userId)?.name ?? ""}`,
      start: l.fromDate, end: addDays(l.toDate, 1), allDay: true, classNames: ["st-leave"], extendedProps: { kind: "leave" },
    })),
  ], [db.bookings, db.leave, db.users]);

  return (
    <div className="rounded-2xl border border-line bg-white p-2 shadow-card sm:p-4">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        initialDate={initialDate}
        headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" }}
        buttonText={{ today: "Today", month: "Month", week: "Week", day: "Day" }}
        events={events}
        height="auto"
        firstDay={0}
        dayMaxEvents={3}
        nowIndicator
        allDaySlot
        slotMinTime="05:00:00"
        slotMaxTime="24:00:00"
        slotDuration="01:00:00"
        eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
        eventDisplay="block"
        views={{ dayGridMonth: { displayEventTime: false } }}
        eventDidMount={(info) => { if (info.event.extendedProps.color) info.el.style.setProperty("--ev", info.event.extendedProps.color); }}
        eventClick={(info) => { if (info.event.extendedProps.kind === "booking") router.push(`/bookings/${info.event.id}`); }}
        dateClick={canCreate ? (info) => router.push(`/bookings/new?date=${info.dateStr.slice(0, 10)}`) : undefined}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-1 pt-3 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm border-[1.5px] border-dashed border-brand" />Tentative</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-brand" />Confirmed event</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-rental" />Confirmed rental</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-[#e3e5ec]" />Completed</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-gold-soft ring-1 ring-[#f6dfb5]" />Approved leave</span>
      </div>
    </div>
  );
}
