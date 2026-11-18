import type { LedgerCategory, LedgerType } from "./types";

export const ledgerCategories: Record<LedgerType, readonly LedgerCategory[]> = {
  income: ["Rental", "Event management", "Event advance", "Damage payment"],
  expense: ["Purchase", "Petrol", "Salary", "Temp wage", "Advance", "Event expense", "Temp expense", "Other"],
};

export const categoryLabel = (category: LedgerCategory) => category === "Advance" ? "Staff advance" : category;
