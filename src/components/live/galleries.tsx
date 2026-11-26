"use client";
import { can } from "@/lib/permissions";
import { UserInputError } from "@/lib/errors";
import Link from "next/link";
import { GalleryView } from "@/components/GalleryView";
import {
  Images,
  ChevronRight,
  Check,
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  Eye,
  Copy,
} from "lucide-react";
import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  LinkButton,
  Card,
  Empty,
  Field,
  Input,
  NotAllowed,
  PageTitle,
  Select,
  StatusBadge,
} from "@/components/ui";
import { apiUrl, ApiError, getData } from "@/lib/api/client";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { uploadImages, type SelectedImage } from "@/lib/api/media";
import type {
  BookingDetail,
  Gallery,
  GalleryRow,
  GuestGallery,
  Photo,
} from "@/lib/api/types";
import { fmtDate } from "@/lib/time";
import { Action, Failure, Form, More, Search, State } from "./common";
import { FilePicker, PrivateImage } from "./media";
export function GalleriesPage() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const q = usePages<GalleryRow>(
    "/galleries",
    { q: search, publicationStatus: status },
    can(me, "galleries.view", me?.role !== "worker"),
  );
  if (!can(me, "galleries.view", me?.role !== "worker")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="Galleries" sub="Event photos and customer galleries." />
      <Search value={search} onChange={setSearch} />
      <Select
        aria-label="Publication status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
      >
        <option value="">All galleries</option>
        <option value="draft">Draft</option>
        <option value="published">Published</option>
      </Select>
      <State query={q}>
        <Card>
          <ul className="space-y-2 p-3">
            {q.data?.pages
              .flatMap((p) => p.data)
              .map((g) => (
                <li key={g.bookingId}>
                  <Link
                    href={`/galleries/${g.bookingId}`}
                    className="flex items-center gap-3 rounded-2xl bg-paper/70 px-4 py-4 hover:bg-peach-soft"
                  >
                    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-peach-soft text-peach-ink sm:size-16">
                      <Images size={23} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-semibold sm:text-base">
                        {g.title}
                      </h2>
                      <p className="text-xs text-muted">
                        {fmtDate(g.date)} · {g.photoCount} photos ·{" "}
                        {g.selectedCount} selected
                      </p>
                    </div>
                    <StatusBadge status={g.publicationStatus} />
                    <ChevronRight
                      size={19}
                      className="hidden shrink-0 text-faint sm:block"
                    />
                  </Link>
                </li>
              ))}
          </ul>
          {!q.data?.pages[0].data.length && (
            <Empty>No completed event galleries.</Empty>
          )}
        </Card>
        <More query={q} />
      </State>
    </>
  );
}
export function GalleryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const me = useMe();
  const [preview, setPreview] = useState(false);
  const q = useApi<BookingDetail>(
    `/bookings/${id}`,
    {},
    can(me, "galleries.view", me?.role !== "worker"),
  );
  const gallery = useApi<Gallery>(
    `/bookings/${id}/gallery`,
    {},
    can(me, "galleries.view", me?.role !== "worker") &&
      q.data?.booking.type === "event" &&
      q.data.booking.status === "completed",
  );
  if (!can(me, "galleries.view", me?.role !== "worker")) return <NotAllowed />;
  return (
    <>
      <Link
        href="/galleries"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted"
      >
        <ArrowLeft size={19} />
        Galleries
      </Link>
      <State query={q}>
        {q.data &&
          (q.data.booking.type !== "event" ||
          q.data.booking.status !== "completed" ? (
            <Card>
              <Empty>Completed event not found.</Empty>
            </Card>
          ) : preview ? (
            <>
              <Button variant="secondary" onClick={() => setPreview(false)}>
                <ArrowLeft size={19} />
                Back to gallery
              </Button>
              <State query={gallery}>
                {gallery.data && (
                  <GalleryView
                    privatePhotos
                    gallery={{
                      title: gallery.data.title,
                      date: gallery.data.date,
                      photos: gallery.data.photos
                        .filter((p) => p.selected)
                        .map((p) => ({ id: p.id, url: p.contentUrl })),
                    }}
                  />
                )}
              </State>
            </>
          ) : (
            <>
              <PageTitle
                title={q.data.booking.title}
                sub={fmtDate(q.data.booking.startAt)}
                action={
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => setPreview(true)}
                    >
                      <Eye size={18} aria-hidden="true" />
                      Preview selected photos
                    </Button>
                    <LinkButton variant="soft" href={`/bookings/${id}`}>
                      <CalendarDays size={18} aria-hidden="true" />
                      View booking
                    </LinkButton>
                  </>
                }
              />
              <BookingPhotos detail={q.data} />
            </>
          ))}
      </State>
    </>
  );
}
export function BookingPhotos({ detail }: { detail: BookingDetail }) {
  const { booking: b, capabilities: c } = detail;
  const me = useMe();
  const office = can(me, "galleries.view", me?.role !== "worker");
  const [kind, setKind] = useState<"gallery" | "work" | "damage">("gallery");
  const q = usePages<Photo>(`/bookings/${b.id}/photos`, { kind });
  const [images, setImages] = useState<SelectedImage[]>([]);
  const a = useWrite();
  return (
    <div className="space-y-4">
      {office && b.type === "event" && b.status === "completed" && (
        <Publication id={b.id} />
      )}
      <Card title="Booking photos">
        <div className="space-y-4 p-4">
          <Select
            aria-label="Photo kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            <option value="gallery">Event collection</option>
            {(office || c.canDispatch) && (
              <>
                <option value="work">Work photos</option>
                <option value="damage">Return evidence</option>
              </>
            )}
          </Select>
          <State query={q}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {q.data?.pages
                .flatMap((p) => p.data)
                .map((photo) => (
                  <div key={photo.id} className="space-y-2">
                    <PrivateImage
                      src={photo.contentUrl}
                      alt={
                        kind === "gallery"
                          ? "Event photo"
                          : kind === "work"
                            ? "Work photo"
                            : "Damage evidence"
                      }
                    />
                    {office && kind !== "damage" && (
                      <Action
                        method="DELETE"
                        path={`/bookings/${b.id}/photos/${photo.id}`}
                        danger
                      >
                        Delete photo
                      </Action>
                    )}
                  </div>
                ))}
            </div>
            {!q.data?.pages[0].data.length && (
              <Empty>No photos in this collection.</Empty>
            )}
            <More query={q} />
          </State>
          {((kind === "gallery" && c.canUploadGallery && b.type === "event") ||
            (kind === "work" && (office || c.canDispatch))) && (
            <Form
              permission={
                kind === "gallery" ? "galleries.upload" : "galleries.work"
              }
              submit="Upload photos"
              onSubmit={async () => {
                if (!images.length)
                  throw new UserInputError(
                    "Choose at least one photo before saving.",
                  );
                const photoIds = await uploadImages(images, {
                  purpose: kind === "gallery" ? "gallery" : "work",
                  bookingId: b.id,
                });
                await a.write("POST", `/bookings/${b.id}/photos`, {
                  kind,
                  photoIds,
                });
                setImages([]);
              }}
            >
              <FilePicker multiple value={images} onChange={setImages} />
            </Form>
          )}
        </div>
      </Card>
    </div>
  );
}
function Publication({ id }: { id: string }) {
  const q = useApi<Gallery>(`/bookings/${id}/gallery`);
  const [copied, setCopied] = useState("");
  return (
    <Card title="Customer gallery">
      <State query={q}>
        {q.data && (
          <div className="space-y-4 p-4">
            <p className="text-sm text-muted">
              Select the event photos customers can see. Clearing the selection
              revokes the active link.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {q.data.photos.map((photo) => (
                <div key={photo.id} className="space-y-2">
                  <PrivateImage
                    src={photo.contentUrl}
                    alt="Gallery selection"
                  />
                  <Action
                    method="PUT"
                    path={`/bookings/${id}/gallery/selection`}
                    body={{
                      photoIds: q
                        .data!.photos.filter((p) =>
                          p.id === photo.id ? !p.selected : p.selected,
                        )
                        .map((p) => p.id),
                    }}
                  >
                    {photo.selected && <Check size={17} />}
                    {photo.selected ? "Deselect" : "Select"}
                  </Action>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Action
                path={`/bookings/${id}/gallery/publication`}
                body={{ action: "publish", selection: "selected" }}
              >
                Publish selected
              </Action>
              <Action
                path={`/bookings/${id}/gallery/publication`}
                body={{ action: "publish", selection: "all" }}
              >
                Publish all
              </Action>
              {q.data.publication && (
                <>
                  <Action
                    path={`/bookings/${id}/gallery/publication`}
                    body={{ action: "rotate", selection: "selected" }}
                  >
                    Rotate link
                  </Action>
                  <Action
                    method="DELETE"
                    path={`/bookings/${id}/gallery/publication`}
                    danger
                  >
                    Revoke link
                  </Action>
                </>
              )}
            </div>
            {q.data.publication?.shareUrl && (
              <div className="space-y-2">
                <Field label="Guest gallery link">
                  <Input readOnly value={q.data.publication.shareUrl} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          q.data!.publication!.shareUrl,
                        );
                        setCopied("");
                      } catch {
                        setCopied("Select and copy the link above.");
                        throw new UserInputError(
                          "We couldn’t copy automatically. Select and copy the link above.",
                        );
                      }
                    }}
                  >
                    <Copy size={17} aria-hidden="true" />
                    Copy link
                  </Button>
                  <LinkButton
                    variant="soft"
                    href={q.data.publication.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={18} aria-hidden="true" />
                    Open share link
                  </LinkButton>
                  <LinkButton
                    variant="soft"
                    href={new URL(q.data.publication.shareUrl).pathname}
                  >
                    <Eye size={18} aria-hidden="true" />
                    Preview in this app
                  </LinkButton>
                </div>
                <p role="status" className="text-xs text-muted">
                  {copied}
                </p>
              </div>
            )}
          </div>
        )}
      </State>
    </Card>
  );
}
export function GuestGalleryPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const q = useQuery({
    queryKey: ["public-gallery", token],
    queryFn: ({ signal }) =>
      getData<GuestGallery>(
        `/public/galleries/${encodeURIComponent(token)}`,
        signal,
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: "always",
  });
  if (
    q.error instanceof ApiError &&
    (q.error.status === 404 || q.error.status === 410)
  )
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">This gallery isn't available</h1>
        <p className="mt-2 text-sm text-muted">
          The link may have been turned off. Please ask for a new one.
        </p>
      </div>
    );
  return (
    <main>
      <State query={q}>{q.data && <GalleryView gallery={q.data} />}</State>
    </main>
  );
}
