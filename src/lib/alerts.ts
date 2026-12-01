import { supportsWorkerPolicy, type AccessUser } from "./permissions";
import type { Alert } from "./api/types";
import { validMonth } from "./time";

export function alertHref(alert: Alert, user?: AccessUser) {
  const target = alert.target;
  if (
    supportsWorkerPolicy(user) &&
    user?.role === "manager" &&
    ["salary_advances", "temp_expenses"].includes(target.type)
  )
    return "/approvals";
  const id = encodeURIComponent(target.id || "");
  switch (target.type) {
    case "stock_item":
      return `/stock/${id}`;
    case "booking":
      return `/bookings/${id}`;
    case "assignment":
      return `/assignment/${id}`;
    case "signup_review":
      return "/staff";
    case "attendance":
      return "/attendance";
    case "leave_review":
      return "/attendance?tab=leave";
    case "temp_expenses":
      return "/accounts/temp-expenses";
    case "salary_advances":
      return "/accounts/salaries#salary-advance-requests";
    case "payroll": {
      const query = new URLSearchParams();
      if (target.month && validMonth(target.month))
        query.set("month", target.month);
      if (target.id) query.set("staff", target.id);
      return `/accounts/salaries${query.size ? `?${query}` : ""}`;
    }
    default:
      return "/dashboard";
  }
}
