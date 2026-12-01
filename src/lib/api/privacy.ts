import {
  can,
  canInvoice,
  canMaintainStockPrices,
  supportsWorkerPolicy,
  type AccessUser,
} from "../permissions";
import { invoiceContractResponse } from "./invoiceContract";

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export class PolicyResponseError extends Error {
  constructor(
    message: string,
    public kind: "access" | "contract" = "access",
  ) {
    super(message);
  }
}

/** Defense in depth before caching. The backend must enforce the same scopes. */
export function policyResponse(
  path: string,
  value: unknown,
  user?: AccessUser,
): unknown {
  const invoicePath = new URL(path, "https://local.invalid").pathname.replace(
    /^\/api\/v1/,
    "",
  );
  if (/^\/(pricing|invoices)(?:\/|$)/.test(invoicePath)) {
    const permitted = /^\/pricing\/stock-items\/[^/]+$/.test(invoicePath)
      ? canMaintainStockPrices(user)
      : canInvoice(user);
    if (!permitted)
      throw new PolicyResponseError("Invoice access is unavailable.");
    try {
      if (!object(value)) throw new Error("Missing response envelope.");
      return {
        data: invoiceContractResponse(path, value.data),
        ...(Array.isArray(value.data)
          ? {
              nextCursor:
                typeof value.nextCursor === "string" ? value.nextCursor : null,
            }
          : {}),
      };
    } catch {
      throw new PolicyResponseError(
        "The invoice response did not match the verified contract. Refresh before sharing.",
        "contract",
      );
    }
  }
  if (
    !supportsWorkerPolicy(user) ||
    !user ||
    user.role === "owner" ||
    !object(value)
  )
    return value;
  const parsedUrl = new URL(path, "https://local.invalid");
  const route = parsedUrl.pathname.replace(/^\/api\/v1/, "");
  let data = value.data;
  const ownLedger = (row: unknown) =>
    object(row) &&
    row.createdBy === user.id &&
    row.type === "expense" &&
    ["petrol", "event_expense", "other"].includes(String(row.category));
  if (route.startsWith("/ledger/entries")) {
    if (Array.isArray(data)) data = data.filter(ownLedger);
    else if (object(data) && !ownLedger(data))
      throw new PolicyResponseError(
        "The ledger response contained another account's entry.",
      );
  }
  const reviewCash =
    user.role === "manager" &&
    (can(user, "cash.issue") || can(user, "cash.approve"));
  if (
    route.startsWith("/temp-expenses") &&
    (!reviewCash || parsedUrl.searchParams.get("workerId") === user.id)
  ) {
    if (Array.isArray(data))
      data = data.filter((row) => object(row) && row.workerId === user.id);
    else if (object(data) && data.workerId !== user.id)
      throw new PolicyResponseError(
        "The cash response was outside your personal scope.",
      );
  }
  if (/^\/salary-advances(?:\/|$)/.test(route)) {
    const fields = new Set([
      "id",
      "revision",
      "userId",
      "workerName",
      "payrollMonth",
      "amountPaise",
      "reason",
      "status",
      "createdAt",
      "decisionNote",
      "paidAt",
      "ledgerEntryId",
      "capabilities",
    ]);
    const request = (row: unknown): unknown =>
      object(row)
        ? Object.fromEntries(
            Object.entries(row)
              .filter(([key]) => fields.has(key))
              .map(([key, val]) => [
                key,
                key === "capabilities" && object(val)
                  ? Object.fromEntries(
                      Object.entries(val).filter(([k]) =>
                        [
                          "canApprove",
                          "canReject",
                          "canPay",
                          "canCancel",
                        ].includes(k),
                      ),
                    )
                  : val,
              ]),
          )
        : row;
    data = Array.isArray(data) ? data.map(request) : request(data);
  }
  if (route === "/alerts" && Array.isArray(data))
    data = data.filter((row) => {
      if (!object(row) || !object(row.target)) return false;
      if (row.target.type === "payroll" || row.kind === "salary_due")
        return user.role === "worker" && row.target.id === user.id;
      if (
        ["pending_salary_advances", "approved_salary_advances"].includes(
          String(row.kind),
        )
      )
        return user.role === "manager"
          ? can(user, "salary_advances.manage")
          : row.target.id === user.id;
      if (
        ["pending_cash_requests", "pending_cash_settlements"].includes(
          String(row.kind),
        )
      )
        return reviewCash || row.target.id === user.id;
      return true;
    });
  if (
    /^\/(staff|stock|vehicles|infrastructure|bookings|calendar|rentals|dashboard|me\/today|me\/assignments)(\/|$)/.test(
      route,
    )
  ) {
    const strip = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(strip)
        : object(v)
          ? Object.fromEntries(
              Object.entries(v)
                .filter(
                  ([key]) =>
                    !key.endsWith("Paise") &&
                    ![
                      "salaryHistory",
                      "purchaseLines",
                      "financials",
                      "accounts",
                    ].includes(key),
                )
                .map(([key, val]) => [
                  key,
                  [
                    "canViewAccounts",
                    "canRecordAdvance",
                    "canRecordEventAdvance",
                    "canRecordIncome",
                    "canRecordDamagePayment",
                  ].includes(key)
                    ? false
                    : strip(val),
                ]),
            )
          : v;
    data = strip(data);
  }
  return { ...value, data };
}
