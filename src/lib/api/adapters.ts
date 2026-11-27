import { ApiError } from "./client";
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** Lightweight runtime checks complement the generated compile-time response types. */
export function validateScreenData(path: string, value: unknown): void {
  const route = path.split("?")[0];
  const require = (valid: boolean) => {
    if (!valid)
      throw new ApiError(
        502,
        "INVALID_RESPONSE",
        "The screen data did not match the verified API contract.",
      );
  };
  if (route === "/bookings/form-options") {
    const slots = object(value) && object(value.slots) ? value.slots : {};
    const time = (v: unknown) =>
      typeof v === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
    require(
      object(value) &&
        typeof value.timeZone === "string" &&
        ["breakfast", "lunch", "dinner"].every((k) => {
          const slot = slots[k];
          return object(slot) && time(slot.start) && time(slot.end);
        }),
    );
  }
  if (route === "/dashboard")
    require(
      object(value) &&
        Array.isArray(value.bookings) &&
        typeof value.checkedInCount === "number" &&
        typeof value.stockOutUnitCount === "number",
    );
  if (route === "/calendar")
    require(
      object(value) &&
        Array.isArray(value.bookings) &&
        Array.isArray(value.approvedLeave),
    );
  if (route === "/me/today")
    require(
      object(value) &&
        Array.isArray(value.assignments) &&
        Array.isArray(value.checkInChoices) &&
        typeof value.canCheckIn === "boolean" &&
        "openAttendance" in value,
    );
  if (/\/return-checklist$/.test(route))
    require(
      object(value) &&
        typeof value.state === "string" &&
        Array.isArray(value.allocations) &&
        "checklist" in value,
    );
  if (/^\/bookings\/[^/]+\/gallery$/.test(route))
    require(
      object(value) && Array.isArray(value.photos) && "publication" in value,
    );
  if (/^\/public\/galleries\/[^/]+$/.test(route))
    require(
      object(value) &&
        typeof value.title === "string" &&
        typeof value.date === "string" &&
        Array.isArray(value.photos),
    );
  if (route === "/reports/finance")
    require(
      object(value) &&
        object(value.totals) &&
        Array.isArray(value.trend) &&
        Array.isArray(value.categories),
    );
}
