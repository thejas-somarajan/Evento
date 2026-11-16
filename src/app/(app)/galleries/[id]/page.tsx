"use client";

import { ArrowLeft, Link2 } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { EventPhotos } from "@/components/EventPhotos";
import { GalleryLinkControls } from "@/components/GalleryLinkControls";
import { GalleryView } from "@/components/GalleryView";
import { Badge, Button, Card, Empty, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/policy";
import { galleryPreview } from "@/lib/services/photos";
import { useDb, useMe } from "@/lib/store";
import { fmtDate } from "@/lib/time";

export default function GalleryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const db = useDb();
  const me = useMe();
  const [preview, setPreview] = useState(false);
  if (!me || !can(db, me, "gallery.manage")) return <NotAllowed />;

  const booking = db.bookings.find((entry) => entry.id === id && entry.type === "event" && entry.status === "completed");
  const back = <Link href="/galleries" className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={19} />Galleries</Link>;
  if (!booking) return <>{back}<Card><Empty>Completed event not found.</Empty></Card></>;

  const gallery = galleryPreview(db, booking);
  const link = db.galleryLinks.find((entry) => entry.bookingId === id && entry.enabled);

  if (preview) return (
    <>
      <Button variant="secondary" className="mb-4" onClick={() => setPreview(false)}><ArrowLeft size={19} />Back to gallery</Button>
      <GalleryView gallery={gallery} />
    </>
  );

  return (
    <>
      {back}
      <PageTitle title={booking.title} sub={fmtDate(booking.startAt)} />
      <div className="space-y-4">
        <Card icon={Link2} title="Customer link" action={<Badge tone={link ? "ok" : "neutral"}>{link ? "Published" : "Draft"}</Badge>}>
          <div className="p-4"><GalleryLinkControls bookingId={id} onPreview={() => setPreview(true)} /></div>
        </Card>
        <EventPhotos bookingId={id} />
      </div>
    </>
  );
}
