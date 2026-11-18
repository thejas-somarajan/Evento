import type { Booking, RentalCategory } from "./types";

export const rentalCategories: readonly RentalCategory[] = [
  "Furniture", "Lighting", "Audio", "Decor", "Linen", "Power", "Mixed equipment", "Other",
];

export const rentalCategoryLabel = (booking: Pick<Booking, "rentalCategory">) => booking.rentalCategory ?? "Uncategorized";
