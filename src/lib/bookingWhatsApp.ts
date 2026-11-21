import { fmtDate, istTime, istYmd } from "./time";
import type { Booking, Schema } from "./api/types";
type ShareData = {
  bookingItems: {
    bookingId: string;
    stockItemId: string;
    qty: number;
    releasedAt?: string;
  }[];
  stockItems: { id: string; name: string; unit: string }[];
};
type Viewer = Pick<Schema<"SessionUser">, "role" | "status">;

export function whatsappPhoneDigits(phone: string): string | null {
  const compact = phone.replace(/[\s().-]/g, "");
  if (/^[1-9]\d{9}$/.test(compact)) return `91${compact}`;
  if (/^\+91[1-9]\d{9}$/.test(compact)) return compact.slice(1);
  if (!compact.startsWith("+91") && /^\+[1-9]\d{7,14}$/.test(compact))
    return compact.slice(1);
  return null;
}

type BookingWhatsAppShare =
  | { ready: false; reason: string }
  | { ready: true; recipient: string; message: string; href: string };

function safeMapUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function bookingWhatsAppShare(
  db: ShareData,
  viewer: Viewer,
  booking: Booking,
): BookingWhatsAppShare | null {
  if (
    viewer.status !== "active" ||
    (viewer.role !== "owner" && viewer.role !== "manager") ||
    booking.type !== "event" ||
    (booking.status !== "tentative" && booking.status !== "confirmed")
  )
    return null;

  const recipient = whatsappPhoneDigits(booking.customerPhone ?? "");
  const materials = db.bookingItems.flatMap((line) => {
    if (line.bookingId !== booking.id || line.releasedAt) return [];
    const item = db.stockItems.find((entry) => entry.id === line.stockItemId);
    return item ? [`- ${item.name} × ${line.qty} ${item.unit}`.trim()] : [];
  });

  if (!recipient && !materials.length) {
    return {
      ready: false,
      reason:
        "Add a valid customer phone number and allocate stock to share this event.",
    };
  }
  if (!recipient)
    return {
      ready: false,
      reason: "Edit the booking to add a valid customer phone number.",
    };
  if (!materials.length)
    return {
      ready: false,
      reason: "Allocate at least one stock item to share this event.",
    };

  const sameDay = istYmd(booking.startAt) === istYmd(booking.endAt);
  const timing = sameDay
    ? [
        `Date: ${fmtDate(booking.startAt)}`,
        `Time: ${istTime(booking.startAt)}–${istTime(booking.endAt)} IST`,
      ]
    : [
        `Starts: ${fmtDate(booking.startAt)}, ${istTime(booking.startAt)} IST`,
        `Ends: ${fmtDate(booking.endAt)}, ${istTime(booking.endAt)} IST`,
      ];
  const map = safeMapUrl(booking.mapUrl ?? "");
  const message = [
    `Event details: ${booking.title}`,
    `Status: ${booking.status === "confirmed" ? "Confirmed" : "Tentative"}`,
    ...timing,
    ...((booking.venueName ?? "").trim()
      ? [`Venue: ${(booking.venueName ?? "").trim()}`]
      : []),
    ...((booking.venueAddress ?? "").trim()
      ? [`Address: ${(booking.venueAddress ?? "").trim()}`]
      : []),
    ...(map ? [`Map: ${map}`] : []),
    "",
    "Materials:",
    ...materials,
  ].join("\n");

  return {
    ready: true,
    recipient: `+${recipient}`,
    message,
    href: `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`,
  };
}
