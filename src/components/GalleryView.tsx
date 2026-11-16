"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import type { galleryPreview } from "@/lib/services/photos";
import { fmtDate } from "@/lib/time";

export function GalleryView({ gallery }: { gallery: ReturnType<typeof galleryPreview> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const { title, date, photos } = gallery;
  const cover = photos[0];
  const demo = photos.some((photo) => photo.src.startsWith("/demo/anniversary-"));
  const active = photos[index];
  const move = (offset: number) => setIndex((current) => (current + offset + photos.length) % photos.length);

  return (
    <article className="min-h-dvh bg-[#faf8f4] text-[#292721]">
      <header className="relative isolate flex min-h-64 items-end justify-center overflow-hidden bg-[#2d312c] px-5 pb-10 pt-16 text-center text-white sm:min-h-96 sm:pb-14">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover.src} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/50 to-black/20" />
        <div className="max-w-3xl">
          {demo && <p className="mb-3 text-xs font-semibold">Sample collection</p>}
          <p className="mb-3 text-xs font-semibold tracking-[0.2em] uppercase">{fmtDate(date)}</p>
          <h1 className="font-serif text-4xl leading-tight [overflow-wrap:anywhere] sm:text-6xl">{title}</h1>
        </div>
      </header>
      {photos.length ? (
        <section aria-label="Collection photos" className="mx-auto max-w-6xl px-3 py-5 sm:px-7 sm:py-9">
          <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3">
            {photos.map((photo, position) => (
              <button key={photo.id} type="button" aria-label={`View photo ${position + 1} of ${photos.length}`}
                className="group block overflow-hidden bg-[#ede9e1] focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => { setIndex(position); dialog.current?.showModal(); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.src} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />
              </button>
            ))}
          </div>
        </section>
      ) : <p className="px-4 py-12 text-center text-sm text-muted">Photos will appear here soon.</p>}
      <footer className="flex justify-center px-4 pb-8 pt-3"><Brand /></footer>
      <dialog ref={dialog} aria-label="Photo viewer" className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-[#171713] text-white"
        onKeyDown={(event) => {
          if (photos.length < 2) return;
          if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
          if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
        }}>
        {active && <div className="flex h-full flex-col">
          <header className="flex items-center justify-between px-4 py-2">
            <p aria-live="polite" className="text-sm">{index + 1} / {photos.length}</p>
            <button type="button" aria-label="Close photo viewer" className="grid size-11 place-items-center rounded-full hover:bg-white/15" onClick={() => dialog.current?.close()}><X /></button>
          </header>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-4 sm:px-14">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={active.src} alt={`Photo ${index + 1} from ${title}`} className="max-h-full max-w-full object-contain" />
            {photos.length > 1 && <>
              <button type="button" aria-label="Previous photo" className="absolute left-2 grid size-11 place-items-center rounded-full bg-black/70 hover:bg-black" onClick={() => move(-1)}><ChevronLeft /></button>
              <button type="button" aria-label="Next photo" className="absolute right-2 grid size-11 place-items-center rounded-full bg-black/70 hover:bg-black" onClick={() => move(1)}><ChevronRight /></button>
            </>}
          </div>
        </div>}
      </dialog>
    </article>
  );
}
