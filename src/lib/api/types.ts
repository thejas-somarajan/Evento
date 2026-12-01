import type { components, paths } from "../api-schema";
export type Schema<K extends keyof components["schemas"]> =
  components["schemas"][K];
export type { paths };
/** Published backend session flags include employeeAccessV3 and invoicingV1. */
export type Session = Schema<"Session">;
export type Person = Schema<"Staff">;
export type Booking = Schema<"Booking">;
export type BookingSummary = Schema<"BookingSummary">;
export type WorkerBooking = Schema<"WorkerBooking">;
export type Assignment = Schema<"Assignment">;
export type Allocation = Schema<"Allocation">;
export type Photo = Schema<"Photo">;
export type StockItem = Schema<"StockItem">;
export type Unit = Schema<"Unit">;
export type LedgerEntry = Schema<"LedgerEntry">;
export type Capabilities = Schema<"Capabilities">;
export type Page<T> = { data: T[]; nextCursor: string | null };
export type Response<T> = { data: T };
export type BookingDetail =
  paths["/bookings/{bookingId}"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type Dashboard = Schema<"DashboardResponse">["data"];
export type CalendarData = Schema<"CalendarResponse">["data"];
export type Today = Schema<"MeTodayResponse">["data"];
export type Alert = Schema<"AlertView">;
export type ReturnView = Schema<"GetReturnChecklistResponse">["data"];
export type Gallery = Schema<"BookingGalleryResponse">["data"];
export type GalleryRow = Schema<"GalleryListItem">;
export type GuestGallery = Schema<"PublicGalleryMetadataResponse">["data"];
export type Finance = Schema<"FinanceReportResponse">["data"];
export type RentalRow = Schema<"RentalCard">;
/** Report tables enumerate columns at runtime; row fields still come from the contract. */
export type ReportRow = (
  | Schema<"BookingsReportRow">
  | Schema<"StockReportRow">
  | Schema<"AttendanceReportRow">
  | Schema<"VehicleFuelReportRow">
) &
  Record<string, unknown>;
