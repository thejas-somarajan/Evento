"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { PhotoUpload } from "@/components/PhotoUpload";
import { Badge, Card, Empty, ErrorBox, useAction } from "@/components/ui";
import { can } from "@/lib/policy";
import { addPhotos, collectionPhotos, deletePhoto, toggleSelected } from "@/lib/services/photos";
import { useDb, useMe, useStore } from "@/lib/store";

export function EventPhotos({ bookingId }: { bookingId: string }) {
  const db = useDb();
  const me = useMe();
  const run = useStore((s) => s.run);
  const { error, handle } = useAction();
  const booking = db.bookings.find((entry) => entry.id === bookingId);
  const manage = can(db, me, "gallery.manage");
  const upload = can(db, me, "gallery.upload", booking);
  if (!booking || !me || (!manage && !upload)) return null;

  const photos = collectionPhotos(db, bookingId).filter((photo) => manage || photo.uploadedBy === me.id);

  return (
    <Card icon={ImagePlus} title={manage ? "Event photos" : "Your event photos"}
      hint={manage ? "Select the photos to include in the customer gallery." : "The owner or manager reviews these photos before sharing them."}>
      {upload && <div className="border-b border-line p-4">
        <PhotoUpload sampleLabel="Event moment" onSave={(sources) => run(
          (draft) => addPhotos(draft, me, bookingId, "gallery", sources), { requireStorage: true },
        )} />
      </div>}
      {error && <div className="px-4 pt-4"><ErrorBox>{error}</ErrorBox></div>}
      {photos.length === 0 ? <Empty icon={ImagePlus}>No event photos yet.</Empty> : (
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4">
          {photos.map((photo, index) => (
            <figure key={photo.id} className="overflow-hidden rounded-xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.src} alt={`Event photo ${index + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
              {manage && <figcaption className="px-2 py-1">
                <div className="truncate px-1 pt-1 text-xs text-muted">
                  {db.users.find((user) => user.id === photo.uploadedBy)?.name ?? "Staff"}
                </div>
                <div className="flex flex-wrap items-center justify-between">
                  <label className="flex min-h-11 items-center gap-1.5 px-1 text-xs font-semibold">
                    <input type="checkbox" aria-label={`Include event photo ${index + 1}`} checked={photo.selected}
                      className="size-4 accent-[#4338ca]" onChange={() => handle(run(
                        (draft) => toggleSelected(draft, me, photo.id), { requireStorage: true },
                      ))} />
                    {photo.selected ? <Badge tone="brand">Included</Badge> : "Include"}
                  </label>
                  <button type="button" aria-label={`Remove event photo ${index + 1}`}
                    className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                    onClick={() => handle(run((draft) => deletePhoto(draft, me, photo.id), { requireStorage: true }))}>
                    <Trash2 size={18} />
                  </button>
                </div>
              </figcaption>}
            </figure>
          ))}
        </div>
      )}
    </Card>
  );
}
