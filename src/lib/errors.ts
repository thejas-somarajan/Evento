/** Only messages written for the UI should be displayed directly. */
export class UserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserInputError";
  }
}

export const GENERIC_ERROR = "We couldn’t complete that. Please try again.";

type ApiFailure = {
  status: number;
  code: string;
  fields: Record<string, string>;
  retryAfter?: string;
  requestPath?: string;
};

const messages: Record<string, string> = {
  INVALID_CREDENTIALS:
    "The phone number or password doesn’t match. Check both and try again.",
  INVALID_PASSWORD: "That password doesn’t match. Check it and try again.",
  CURRENT_PASSWORD_INCORRECT:
    "Your current password doesn’t match. Check it and try again.",
  PASSWORD_REUSE:
    "Choose a new password that is different from your current password.",
  MUST_CHANGE_PASSWORD:
    "Please change your temporary password before continuing.",
  PASSWORD_CHANGE_REQUIRED:
    "Please change your temporary password before continuing.",
  ACCOUNT_INACTIVE:
    "Your account has been turned off. Ask the owner or a manager for help.",
  ACCOUNT_PENDING:
    "Your account is waiting for approval. Please check with the owner or a manager.",
  PHONE_ALREADY_EXISTS:
    "This phone number already has an account. Log in, or ask the owner to help you reset the password.",
  PHONE_IN_USE:
    "This phone number already has an account. Log in, or ask the owner to help you reset the password.",
  STOCK_CONFLICT:
    "There isn’t enough stock for this booking. Check the quantities below and reduce them, or choose another time.",
  INSUFFICIENT_STOCK:
    "There isn’t enough stock for this booking. Check the quantities below and reduce them, or choose another time.",
  SUBMISSION_PENDING: "This is still being saved. Please wait a moment.",
  IDEMPOTENCY_CONFLICT:
    "An earlier save is still being processed. Refresh the page to check whether it was saved before trying again.",
  IDEMPOTENCY_KEY_REUSED:
    "An earlier save is still being processed. Refresh the page to check whether it was saved before trying again.",
  UPLOAD_EXPIRED:
    "This photo upload took too long. Choose the photo again and retry.",
  UPLOAD_NOT_READY:
    "The photo hasn’t finished uploading. Please wait a moment and try again.",
  FILE_TOO_LARGE: "This photo is too large. Choose a photo up to 10 MB.",
  UNSUPPORTED_MEDIA_TYPE:
    "This photo format isn’t supported. Choose a JPEG, PNG, WebP, or GIF photo.",
  RETURN_WINDOW_NOT_OPEN:
    "You can record returns after the booking has ended and the items have been sent out.",
  EDIT_WINDOW_CLOSED:
    "This entry can no longer be edited. Ask the owner or a manager for help.",
  ALREADY_SUBMITTED:
    "This has already been submitted. Refresh the page to see its latest status.",
  NETWORK_ERROR:
    "We couldn’t connect to Golden Leaf. Check your internet connection and try again.",
  INVALID_RESPONSE:
    "We couldn’t load this information. Please try again in a moment.",
  INVALID_CURSOR:
    "We couldn’t load the next page. Refresh the page and try again.",
};

const fieldLabels: Record<string, string> = {
  name: "Name",
  title: "Booking title",
  phone: "Phone number",
  password: "Password",
  currentPassword: "Current password",
  newPassword: "New password",
  temporaryPassword: "Temporary password",
  customerName: "Customer name",
  customerPhone: "Customer phone number",
  headcount: "Number of guests",
  venueName: "Venue name",
  venueAddress: "Venue address",
  mapUrl: "Map link",
  startAt: "Start time",
  endAt: "End time",
  from: "Start date",
  to: "End date",
  date: "Date",
  fromDate: "Start date",
  toDate: "End date",
  checkInAt: "Check-in time",
  checkOutAt: "Check-out time",
  entryDate: "Entry date",
  spentOn: "Date spent",
  issuedOn: "Date issued",
  month: "Month",
  payrollMonth: "Payroll month",
  effectiveMonth: "Salary start month",
  bookingId: "Booking",
  stockItemId: "Stock item",
  vehicleId: "Vehicle",
  userId: "Staff member",
  staffUserId: "Staff member",
  workerId: "Staff member",
  assignmentRoleId: "Job role",
  amountPaise: "Amount",
  spentPaise: "Amount spent",
  returnedPaise: "Amount returned",
  monthlySalaryPaise: "Monthly salary",
  qty: "Quantity",
  openingQty: "Opening quantity",
  returnedQty: "Returned quantity",
  damagedQty: "Damaged quantity",
  missingQty: "Missing quantity",
  lowStockThreshold: "Low-stock reminder",
  notReturnedHours: "Return reminder",
  category: "Category",
  rentalCategory: "Rental category",
  slot: "Time slot",
  type: "Type",
  status: "Status",
  role: "Account type",
  workerType: "Worker type",
  unit: "Unit of measure",
  unitIds: "Individual items",
  label: "Label",
  identifier: "Item label",
  regNumber: "Registration number",
  location: "Location",
  note: "Note",
  notes: "Notes",
  reason: "Reason",
  text: "Task instructions",
  billPhotoId: "Bill photo",
  receiptPhotoIds: "Receipt photos",
  photoIds: "Photos",
  evidencePhotoIds: "Supporting photos",
  lines: "Item quantities",
  purchaseLines: "Purchased items",
  fileName: "Photo",
  contentType: "Photo format",
  byteSize: "Photo size",
};

function fieldMessage(path: string, value: unknown): string {
  const key =
    path
      .split(/[.\[\]]/)
      .filter(Boolean)
      .at(-1) || "";
  const label = fieldLabels[key];
  if (typeof label !== "string")
    return "Check the information you entered and try again.";
  const detail = typeof value === "string" ? value : "";
  let instruction = "Check this value and try again.";
  if (/password/i.test(key)) {
    instruction =
      key === "currentPassword"
        ? "Check your current password."
        : "Use a password between 12 and 128 characters.";
  } else if (/phone/i.test(key)) {
    instruction =
      "Enter a 10-digit number, or include the country code, such as +91.";
  } else if (key === "mapUrl") {
    instruction = "Paste a complete map link starting with https://.";
  } else if (/Paise$/.test(key)) {
    instruction = "Enter a valid amount in rupees.";
  } else if (
    /^(qty|openingQty|returnedQty|damagedQty|missingQty|headcount|lowStockThreshold)$/.test(
      key,
    )
  ) {
    instruction = "Enter a whole number of zero or more.";
    if (/positive|greater than 0|>=1|at least 1/i.test(detail))
      instruction = "Enter a whole number of one or more.";
  } else if (
    /^(from|to|date|fromDate|toDate|entryDate|spentOn|issuedOn)$/.test(key)
  ) {
    instruction = /93/.test(detail)
      ? "Choose a date range of 93 days or less."
      : "Choose a valid date and check the start and end dates.";
  } else if (/^(startAt|endAt|checkInAt|checkOutAt)$/.test(key)) {
    instruction =
      "Choose a valid date and time. The end must be after the start.";
  } else if (/month/i.test(key)) {
    instruction = "Choose a valid month.";
  } else if (
    /Id$|Ids$/.test(key) ||
    [
      "category",
      "rentalCategory",
      "slot",
      "type",
      "status",
      "role",
      "workerType",
    ].includes(key)
  ) {
    instruction = "Choose an available option and try again.";
  } else if (/required|at least 1|>=1|non.?empty/i.test(detail)) {
    instruction = "Please fill this in.";
  } else {
    const max = detail.match(
      /(?:at most|at most <=|<=|maximum(?: of)?|no more than)\s*(\d+)\s*(?:characters?|character\(s\))?/i,
    );
    if (
      max &&
      [
        "name",
        "title",
        "note",
        "notes",
        "reason",
        "text",
        "venueName",
        "venueAddress",
      ].includes(key)
    )
      instruction = `Use ${max[1]} characters or fewer.`;
  }
  return `${label}: ${instruction}`;
}

function waitMessage(retryAfter?: string): string {
  if (!retryAfter) return "Please wait a moment before trying again.";
  const numeric = Number(retryAfter);
  const seconds = Number.isFinite(numeric)
    ? numeric
    : (Date.parse(retryAfter) - Date.now()) / 1000;
  if (!Number.isFinite(seconds) || seconds <= 0)
    return "Please wait a moment before trying again.";
  const count = Math.ceil(seconds < 60 ? seconds : seconds / 60);
  const unit = seconds < 60 ? "second" : "minute";
  return `Please try again in ${count} ${unit}${count === 1 ? "" : "s"}.`;
}

/** Backend messages, field names, codes and request IDs stay on the error for debugging. */
export function friendlyApiError(error: ApiFailure): string {
  if (error.status === 429)
    return `There have been too many attempts. ${waitMessage(error.retryAfter)}`;
  if (error.status >= 500)
    return "Golden Leaf is having trouble right now. Please try again in a few minutes.";
  if (
    error.code === "INVALID_CREDENTIALS" &&
    error.requestPath === "/auth/password/change"
  )
    return messages.CURRENT_PASSWORD_INCORRECT;
  if (typeof messages[error.code] === "string") return messages[error.code];
  if (error.status === 0) return messages.NETWORK_ERROR;
  if (error.status === 401)
    return error.requestPath === "/auth/login"
      ? messages.INVALID_CREDENTIALS
      : "Please log in again to continue.";
  if (error.status === 403)
    return "You don’t have permission to do this. Ask the owner or a manager for help.";
  if (error.status === 404 || error.status === 410)
    return "This is no longer available. It may have been removed. Go back and refresh the page.";
  if (error.status === 413) return messages.FILE_TOO_LARGE;
  if (error.status === 415) return messages.UNSUPPORTED_MEDIA_TYPE;
  if (error.status === 409)
    return "This can’t be changed right now. Refresh the page to see the latest information, then try again.";
  if (error.status === 400 || error.status === 422) {
    const fields =
      error.fields &&
      typeof error.fields === "object" &&
      !Array.isArray(error.fields)
        ? Object.entries(error.fields)
        : [];
    const details = [
      ...new Set(fields.map(([key, value]) => fieldMessage(key, value))),
    ].slice(0, 4);
    return ["Please check the information you entered.", ...details].join(" ");
  }
  return GENERIC_ERROR;
}
