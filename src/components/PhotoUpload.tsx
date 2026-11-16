"use client";

import { useState } from "react";
import { Button, ErrorBox, PhotoPicker, useAction } from "@/components/ui";
import type { Result } from "@/lib/types";

export function PhotoUpload({ onSave, sampleLabel, saveLabel = "Upload photos" }: {
  onSave: (photos: string[]) => Result;
  sampleLabel: string;
  saveLabel?: string;
}) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { error, handle, clear } = useAction();
  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (!busy && photos.length) handle(onSave(photos), () => setPhotos([]));
    }}>
      <PhotoPicker label="Choose photos" multiple value={photos} sampleLabel={sampleLabel} onBusyChange={setBusy} onChange={(next) => {
        setPhotos(next);
        clear();
      }} />
      <ErrorBox>{error}</ErrorBox>
      {photos.length > 0 && <Button type="submit" disabled={busy}>{saveLabel}</Button>}
    </form>
  );
}
