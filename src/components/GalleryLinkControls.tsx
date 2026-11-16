"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button, ErrorBox, Input, useAction } from "@/components/ui";
import { can } from "@/lib/policy";
import { collectionPhotos, setGallery, type GalleryAction } from "@/lib/services/photos";
import { useDb, useMe, useStore } from "@/lib/store";

export function GalleryLinkControls({ bookingId, onPreview, allowPublishAll = false }: {
  bookingId: string;
  onPreview?: () => void;
  allowPublishAll?: boolean;
}) {
  const db = useDb();
  const me = useMe();
  const run = useStore((state) => state.run);
  const [copyStatus, setCopyStatus] = useState("");
  const { error, handle } = useAction();
  if (!me || !can(db, me, "gallery.manage")) return null;

  const photos = collectionPhotos(db, bookingId);
  const selected = photos.filter((photo) => photo.selected).length;
  const link = db.galleryLinks.find((entry) => entry.bookingId === bookingId && entry.enabled);
  const path = link ? `/g/${link.token}` : "";
  const url = path && typeof window !== "undefined" ? new URL(path, window.location.origin).href : "";
  const publishAll = allowPublishAll && selected === 0 && photos.length > 0;
  const changeLink = (action: GalleryAction) => {
    setCopyStatus("");
    handle(run((draft) => setGallery(draft, me, bookingId, action), { requireStorage: true }));
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {selected > 0 ? `${selected} ${selected === 1 ? "photo" : "photos"} selected for the customer.`
          : publishAll ? "Publish all event photos or choose which ones to share in Manage photos."
          : "Select at least one photo to publish."}
      </p>
      {link && (
        <div className="space-y-2">
          <Input aria-label="Customer gallery link" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          <p className="text-xs text-muted">This demo link works in this browser profile at this app address.</p>
        </div>
      )}
      <ErrorBox>{error}</ErrorBox>
      <div className="flex flex-wrap gap-2">
        {onPreview && <Button variant="secondary" disabled={!selected} onClick={onPreview}>Preview</Button>}
        {link ? <>
          <Button onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopyStatus("Link copied.");
            } catch {
              setCopyStatus("Select and copy the link above.");
            }
          }}>Copy link</Button>
          <a href={path} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-paper">Open link <ExternalLink size={16} /></a>
          <Button variant="secondary" onClick={() => changeLink("regenerate")}>Replace link</Button>
          <Button variant="danger" onClick={() => changeLink("off")}>Turn off</Button>
        </> : (
          <Button disabled={!selected && !publishAll} onClick={() => changeLink(publishAll ? "publish-all" : "on")}>
            {publishAll ? `Publish all ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : "Publish gallery"}
          </Button>
        )}
      </div>
      {link && copyStatus && <p role="status" className="text-sm text-muted">{copyStatus}</p>}
    </div>
  );
}
