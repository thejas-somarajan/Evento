import { uid } from "../format";
import { can } from "../policy";
import type { Booking, Db, Result, User } from "../types";
import { denied, fail, audit } from "./util";

export function addPhotos(db: Db, actor: User, bookingId: string, kind: "gallery" | "work", sources: string[]): Result {
  const booking = db.bookings.find((entry) => entry.id === bookingId);
  if (!booking) return fail("Booking not found.");
  if (!can(db, actor, kind === "gallery" ? "gallery.upload" : "photo.upload", booking)) return denied();
  if (!sources.length || sources.some((source) => !source)) return fail("Choose at least one photo.");
  const createdAt = new Date().toISOString();
  for (const src of sources) {
    db.photos.push({ id: uid("ph"), bookingId, kind, src, uploadedBy: actor.id, selected: false, createdAt });
  }
  return { ok: true };
}

export function collectionPhotos(db: Db, bookingId: string) {
  return db.photos.filter((photo) => photo.bookingId === bookingId && photo.kind === "gallery");
}

function turnOffEmptyGallery(db: Db, bookingId: string) {
  const link = db.galleryLinks.find((entry) => entry.bookingId === bookingId && entry.enabled);
  if (link && !collectionPhotos(db, bookingId).some((photo) => photo.selected)) link.enabled = false;
}

export function toggleSelected(db: Db, actor: User, photoId: string): Result {
  if (!can(db, actor, "gallery.manage")) return denied();
  const photo = db.photos.find((entry) => entry.id === photoId);
  if (photo?.kind !== "gallery" || !photo.bookingId) return fail("Only gallery photos can be selected.");
  photo.selected = !photo.selected;
  if (!photo.selected) turnOffEmptyGallery(db, photo.bookingId);
  return { ok: true };
}

export function deletePhoto(db: Db, actor: User, photoId: string): Result {
  const photo = db.photos.find((entry) => entry.id === photoId);
  const booking = photo && db.bookings.find((entry) => entry.id === photo.bookingId);
  if (!photo || !booking) return fail("Photo not found.");
  if (photo.kind !== "gallery" && photo.kind !== "work") return fail("This photo is part of an operational record.");
  if (!can(db, actor, photo.kind === "gallery" ? "gallery.manage" : "photo.upload", booking)) return denied();
  db.photos = db.photos.filter((entry) => entry.id !== photoId);
  if (photo.kind === "gallery" && photo.selected) turnOffEmptyGallery(db, booking.id);
  return { ok: true };
}

export type GalleryAction = "on" | "off" | "regenerate" | "publish-all";

export function setGallery(db: Db, actor: User, bookingId: string, action: GalleryAction): Result {
  if (!can(db, actor, "gallery.manage")) return denied();
  const booking = db.bookings.find((entry) => entry.id === bookingId);
  if (!booking) return fail("Booking not found.");
  const link = db.galleryLinks.find((entry) => entry.bookingId === bookingId);
  if (action === "off") {
    if (link) link.enabled = false;
  } else {
    if (booking.type !== "event" || booking.status !== "completed") return fail("Complete the event before publishing its gallery.");
    const photos = collectionPhotos(db, bookingId);
    if (action === "publish-all") {
      if (!photos.length) return fail("Add event photos before publishing.");
      for (const photo of photos) photo.selected = true;
    } else if (!photos.some((photo) => photo.selected)) {
      return fail("Select at least one photo before publishing.");
    }
    if (action === "regenerate" || !link?.enabled) {
      const token = crypto.randomUUID();
      if (link) Object.assign(link, { token, enabled: true });
      else db.galleryLinks.push({ bookingId, token, enabled: true });
    }
  }
  audit(db, actor, `gallery_${action}`, "gallery_link", bookingId, `Gallery link ${action}`);
  return { ok: true };
}

export function galleryPreview(db: Db, booking: Booking) {
  return {
    title: booking.title,
    date: booking.startAt,
    photos: collectionPhotos(db, booking.id).filter((photo) => photo.selected).map(({ id, src }) => ({ id, src })),
  };
}

export function galleryByToken(db: Db, token: string) {
  const link = db.galleryLinks.find((entry) => entry.token === token && entry.enabled);
  const booking = link && db.bookings.find((entry) => entry.id === link.bookingId);
  return booking ? galleryPreview(db, booking) : null;
}
