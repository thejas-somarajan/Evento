"use client";

import { ChevronRight, Images } from "lucide-react";
import Link from "next/link";
import { Badge, Card, Empty, NotAllowed, PageTitle, Rows } from "@/components/ui";
import { can } from "@/lib/policy";
import { collectionPhotos } from "@/lib/services/photos";
import { useDb, useMe } from "@/lib/store";
import { fmtDate } from "@/lib/time";

export default function GalleriesPage() {
  const db = useDb();
  const me = useMe();
  if (!can(db, me, "gallery.manage")) return <NotAllowed />;

  const events = db.bookings.filter((booking) => booking.type === "event" && booking.status === "completed")
    .sort((first, second) => second.startAt.localeCompare(first.startAt));

  return (
    <>
      <PageTitle title="Galleries" sub="Review photos and share collections from completed events." />
      <Card>
        {events.length === 0 ? <Empty icon={Images}>No completed events yet.</Empty> : (
          <Rows>
            {events.map((event) => {
              const photos = collectionPhotos(db, event.id);
              const cover = photos.find((photo) => photo.selected) ?? photos[0];
              const published = db.galleryLinks.some((link) => link.bookingId === event.id && link.enabled);
              return (
                <li key={event.id}>
                  <Link href={`/galleries/${event.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover.src} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg object-cover sm:size-16" />
                    ) : (
                      <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-paper text-faint sm:size-16"><Images size={23} /></span>
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-bold sm:text-base">{event.title}</h2>
                      <p className="text-xs text-muted">{fmtDate(event.startAt)} · {photos.length} {photos.length === 1 ? "photo" : "photos"}</p>
                    </div>
                    <Badge tone={published ? "ok" : "neutral"}>{published ? "Published" : "Draft"}</Badge>
                    <ChevronRight size={19} className="hidden shrink-0 text-faint sm:block" />
                  </Link>
                </li>
              );
            })}
          </Rows>
        )}
      </Card>
    </>
  );
}
