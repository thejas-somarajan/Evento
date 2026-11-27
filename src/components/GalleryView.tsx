"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { PrivateImage } from "./live/media";
import type { GuestGallery } from "@/lib/api/types";
import { apiUrl } from "@/lib/api/client";
import { fmtDate } from "@/lib/time";
import styles from "./GalleryView.module.css";
import { AtmosphereMark } from "./Atmosphere";
import { Logo } from "./Brand";

export function GalleryView({
  gallery,
  privatePhotos = false,
}: {
  gallery: GuestGallery;
  privatePhotos?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const id = useId();
  const { title, date } = gallery;
  const photos = gallery.photos.map((photo) => ({
    id: photo.id,
    src: apiUrl(photo.url),
  }));
  const demo = false;
  const active = photos[index];
  const move = (offset: number) =>
    setIndex((current) => (current + offset + photos.length) % photos.length);
  const topId = `${id}-top`,
    collectionId = `${id}-photos`,
    detailsId = `${id}-details`;
  const closeMenu = () => {
    if (menu.current) menu.current.open = false;
  };

  useEffect(() => {
    if (!viewerOpen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [viewerOpen]);

  return (
    <article className={styles.page} id={topId} data-tone="apricot">
      <div className={styles.canvas}>
        <header className={styles.header}>
          <a
            href={`#${topId}`}
            className={styles.wordmark}
            aria-label="Golden Leaf gallery"
          >
            <Logo className="size-8" />
            Golden Leaf
          </a>
          <time dateTime={date} className={styles.headerDate}>
            {fmtDate(date)}
          </time>
          <nav aria-label="Gallery navigation" className={styles.navigation}>
            <a href={`#${collectionId}`}>Gallery</a>
            <a href={`#${detailsId}`}>Event details</a>
            <details
              ref={menu}
              className={styles.menu}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeMenu();
                  menu.current?.querySelector("summary")?.focus();
                }
              }}
              onBlur={(event) => {
                if (
                  !event.currentTarget.contains(
                    event.relatedTarget as Node | null,
                  )
                )
                  closeMenu();
              }}
            >
              <summary className={styles.menuTrigger} aria-label="Gallery menu">
                <Menu size={23} strokeWidth={1.3} />
              </summary>
              <div className={styles.menuLinks}>
                <a href={`#${collectionId}`} onClick={closeMenu}>
                  Gallery
                </a>
                <a href={`#${detailsId}`} onClick={closeMenu}>
                  Event details
                </a>
              </div>
            </details>
          </nav>
        </header>

        <div className={styles.intro}>
          <AtmosphereMark />
          <span className={styles.eyebrow}>
            {demo ? "Sample collection" : "Our stories"}
          </span>
          <div className={styles.introRow}>
            <h1 className={styles.title}>Photo Gallery</h1>
            <p className={styles.description}>
              Captured moments from{" "}
              <span className={styles.eventTitle}>{title}</span>
            </p>
          </div>
        </div>

        <section
          id={collectionId}
          aria-label="Collection photos"
          className={styles.collection}
        >
          {photos.length ? (
            <div className={styles.grid}>
              {photos.map((photo, position) => {
                // Repeat the reference's wide/portrait mosaic and fill any final partial row.
                const spans = [2, 1, 1, 1, 1, 1, 2];
                const lastSpans: Record<number, number> = {
                  1: 3,
                  3: 3,
                  4: 2,
                  6: 3,
                };
                const span =
                  position === photos.length - 1
                    ? (lastSpans[photos.length % 7] ?? spans[position % 7])
                    : spans[position % 7];
                return (
                  <button
                    key={photo.id}
                    type="button"
                    aria-label={`View photo ${position + 1} of ${photos.length}`}
                    className={styles.photo}
                    style={{ "--gallery-span": span } as CSSProperties}
                    onClick={() => {
                      setIndex(position);
                      setViewerOpen(true);
                      dialog.current?.showModal();
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {privatePhotos ? (
                      <PrivateImage
                        src={photo.src}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={photo.src}
                        alt=""
                        loading={position === 0 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className={styles.empty}>Photos will appear here soon.</p>
          )}
        </section>

        <footer id={detailsId} className={styles.footer}>
          <div>
            <h2 className={styles.footerTitle}>{title}</h2>
            <p className={styles.footerDetails}>
              {fmtDate(date)} · {photos.length}{" "}
              {photos.length === 1 ? "photograph" : "photographs"}
            </p>
            {demo && (
              <p className={styles.sampleNote}>
                Generated sample imagery. Shown for illustration.
              </p>
            )}
          </div>
          <a href={`#${topId}`}>
            Back to top <ArrowUpRight size={14} className="inline" />
          </a>
        </footer>
      </div>

      <dialog
        ref={dialog}
        aria-label="Photo viewer"
        className={styles.viewer}
        onClose={() => setViewerOpen(false)}
        onKeyDown={(event) => {
          if (photos.length < 2) return;
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            move(-1);
          }
          if (event.key === "ArrowRight") {
            event.preventDefault();
            move(1);
          }
        }}
      >
        {active && (
          <div className={styles.viewerContent}>
            <header className={styles.viewerHeader}>
              <p aria-live="polite">
                {index + 1} / {photos.length}
              </p>
              <button
                type="button"
                aria-label="Close photo viewer"
                className={styles.viewerButton}
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            <div className={styles.viewerImage}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {privatePhotos ? (
                <PrivateImage
                  src={active.src}
                  alt={`Photo ${index + 1} from ${title}`}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <img
                  src={active.src}
                  alt={`Photo ${index + 1} from ${title}`}
                />
              )}
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    className={`${styles.viewerButton} ${styles.previous}`}
                    onClick={() => move(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    className={`${styles.viewerButton} ${styles.next}`}
                    onClick={() => move(1)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </dialog>
    </article>
  );
}
