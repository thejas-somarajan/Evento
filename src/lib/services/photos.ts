import { uid } from "../format";
import { can } from "../policy";
import type { Db, Result, User } from "../types";
import { denied, fail, audit } from "./util";

export function addPhoto(db: Db, actor: User, bookingId: string, kind: "gallery" | "work", src: string): Result {
  const b = db.bookings.find((x) => x.id === bookingId);
  if (!b) return fail("Booking not found.");
  if (!can(db, actor, "photo.upload", b)) return denied();
  db.photos.push({ id: uid("ph"), bookingId, kind, src, uploadedBy: actor.id, selected: false, createdAt: new Date().toISOString() });
  return { ok: true };
}

export function toggleSelected(db: Db, actor: User, photoId: string): Result {
  if (!can(db, actor, "gallery.manage")) return denied();
  const p = db.photos.find((x) => x.id === photoId);
  if (!p || p.kind !== "gallery") return fail("Only gallery photos can be selected.");
  p.selected = !p.selected;
  return { ok: true };
}

export function deletePhoto(db: Db, actor: User, photoId: string): Result {
  const p = db.photos.find((x) => x.id === photoId);
  const b = p && db.bookings.find((x) => x.id === p.bookingId);
  if (!p || !b) return fail("Photo not found.");
  if (!can(db, actor, "photo.upload", b)) return denied();
  db.photos = db.photos.filter((x) => x.id !== photoId);
  return { ok: true };
}

const newToken = () => Array.from({ length: 22 }, () => "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 55)]).join("");

/** PHOTO-03, PHOTO-05 */
export function setGallery(db: Db, actor: User, bookingId: string, action: "on" | "off" | "regenerate"): Result {
  if (!can(db, actor, "gallery.manage")) return denied();
  let link = db.galleryLinks.find((g) => g.bookingId === bookingId);
  if (!link) { link = { bookingId, token: newToken(), enabled: false }; db.galleryLinks.push(link); }
  if (action === "on") link.enabled = true;
  if (action === "off") link.enabled = false;
  if (action === "regenerate") { link.token = newToken(); link.enabled = true; }
  audit(db, actor, `gallery_${action}`, "gallery_link", bookingId, `Gallery link ${action}`);
  return { ok: true };
}

export function galleryByToken(db: Db, token: string) {
  const link = db.galleryLinks.find((g) => g.token === token && g.enabled);
  const b = link && db.bookings.find((x) => x.id === link.bookingId);
  if (!b) return null;
  // PHOTO-04: selected photos, booking title and date only.
  return { title: b.title, date: b.startAt, photos: db.photos.filter((p) => p.bookingId === b.id && p.kind === "gallery" && p.selected).map((p) => ({ id: p.id, src: p.src })) };
}
