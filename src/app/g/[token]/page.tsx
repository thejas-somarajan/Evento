"use client";
import { use } from "react";
import { GalleryView } from "@/components/GalleryView";
import { galleryByToken } from "@/lib/services/photos";
import { useDb } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

export default function GalleryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const ready = useHydrated(); const db = useDb();
  if (!ready) return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
  const g = galleryByToken(db, token);
  if (!g) return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div><h1 className="text-lg font-bold">This gallery isn&apos;t available</h1><p className="mt-1 text-sm text-muted">The link may have been turned off. Please ask for a new one.</p></div>
    </div>
  );
  return <GalleryView gallery={g} />;
}
