"use client";
import { use } from "react";
import { Brand } from "@/components/Brand";
import { galleryByToken } from "@/lib/services/photos";
import { useDb } from "@/lib/store";
import { fmtDate } from "@/lib/time";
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
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6 text-center">
        <div className="mb-3 flex justify-center"><Brand /></div>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{g.title}</h1>
        <p className="mt-1 text-sm text-muted">{fmtDate(g.date)}</p>
      </header>
      {g.photos.length === 0 ? <p className="text-center text-sm text-muted">Photos will appear here soon.</p> : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {g.photos.map((p, i) => <img key={p.id} src={p.src} alt={`Photo ${i + 1} from ${g.title}`} className="aspect-[4/3] w-full rounded-2xl object-cover shadow-card" />)}
        </div>
      )}
    </div>
  );
}
