export const inr = (paise: number) =>
  `${paise < 0 ? "−" : ""}₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Math.abs(paise) / 100)}`;
export const toPaise = (rupees: string | number) =>
  Math.round(Number(rupees) * 100);
export const uid = (p = "id") =>
  `${p}-${Math.random().toString(36).slice(2, 10)}`;
export const SLOT_LABEL = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
} as const;
export const cap = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
export const roleLabel = (u: { role: string; workerType?: string | null }) =>
  u.role === "owner"
    ? "Owner"
    : u.role === "manager"
      ? "Manager"
      : u.workerType === "permanent"
        ? "Permanent worker"
        : "Temporary worker";
