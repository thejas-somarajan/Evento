export type AppearanceTone = "mint" | "lavender" | "apricot";

/** Presentation only: route eligibility and destinations remain in permissions/nav. */
export function appearanceForPath(path: string): {
  tone: AppearanceTone;
  label: string;
} {
  const module = path.split("/")[1];
  const labels: Record<string, string> = {
    approvals: "Payment approvals",
    dashboard: "Your workspace",
    today: "Your day",
    calendar: "Bookings calendar",
    schedule: "Your schedule",
    bookings: "Bookings",
    assignment: "Your assignment",
    stock: "Stock",
    rentals: "Rentals",
    staff: "Your team",
    attendance: "Attendance & leave",
    infrastructure: "Vehicles & assets",
    accounts: "Accounts",
    expenses: "Expenses",
    reports: "Reports",
    galleries: "Galleries",
    me: "Your account",
    settings: "Settings",
    more: "Explore",
  };
  return {
    tone: [
      "approvals",
      "accounts",
      "expenses",
      "reports",
      "galleries",
      "g",
    ].includes(module)
      ? "apricot"
      : [
            "dashboard",
            "today",
            "calendar",
            "schedule",
            "bookings",
            "assignment",
          ].includes(module)
        ? "lavender"
        : "mint",
    label: labels[module] || "Golden Leaf",
  };
}
