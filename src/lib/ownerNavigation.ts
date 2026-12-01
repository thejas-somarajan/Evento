import {
  canOperate,
  companyBookings,
  supportsWorkerPolicy,
  canReviewPayments,
} from "@/lib/permissions";
import { routeAllowed, supportsAccess, type AccessUser } from "./permissions";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  Images,
  Package,
  PackagePlus,
  Settings,
  Truck,
  Users,
  UserRound,
  CalendarPlus,
} from "lucide-react";
type Role = "owner" | "manager" | "worker";

export const ownerMoreItems = [
  {
    href: "/staff",
    label: "Staff",
    icon: Users,
    description: "People, assignments and payments",
  },
  {
    href: "/stock",
    label: "Stock",
    icon: Package,
    description: "Inventory, availability and repairs",
  },
  {
    href: "/attendance",
    label: "Attendance",
    icon: ClipboardList,
    description: "Active staff, attendance and leave",
  },
  {
    href: "/infrastructure",
    label: "Infrastructure",
    icon: Building2,
    description: "Vehicles and company assets",
  },
  {
    href: "/galleries",
    label: "Galleries",
    icon: Images,
    description: "Event photos and customer galleries",
  },
  {
    href: "/reports",
    label: "Reports",
    icon: BarChart3,
    description: "Income, expenses and stock history",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    description: "Users and company settings",
  },
  {
    href: "/me",
    label: "Me",
    icon: UserRound,
    description: "Your account and password",
  },
] as const;

export const moreItemsFor = (viewer: Role | AccessUser) => {
  const role = typeof viewer === "string" ? viewer : viewer.role;
  if (typeof viewer !== "string" && supportsAccess(viewer))
    return [
      ...(role === "manager" && supportsWorkerPolicy(viewer)
        ? [
            ...(canReviewPayments(viewer)
              ? [
                  {
                    href: "/approvals",
                    label: "Approvals",
                    icon: ClipboardList,
                    description: "Requests and money handovers",
                  },
                ]
              : []),
            {
              href: "/expenses",
              label: "Expenses",
              icon: UserRound,
              description: "Your own expenses and cash",
            },
          ]
        : []),
      ...(role === "worker"
        ? [
            ...(canOperate(viewer, "bookings.create")
              ? [
                  {
                    href: "/bookings/new",
                    label: "New booking",
                    icon: CalendarPlus,
                    description: "Create an event booking",
                  },
                  {
                    href: "/bookings/new?type=rental",
                    label: "New rental",
                    icon: Truck,
                    description: "Create a rental booking",
                  },
                ]
              : []),
            ...(canOperate(viewer, "finance.view")
              ? [
                  {
                    href: "/accounts",
                    label: "Accounts",
                    icon: UserRound,
                    description: "Permitted accounts and payroll",
                  },
                ]
              : []),
            {
              href: "/calendar",
              label: "Calendar",
              icon: CalendarDays,
              description: companyBookings(viewer)
                ? "Company bookings by date"
                : "Your assigned jobs by date",
            },
            {
              href: "/rentals",
              label: "Rentals",
              icon: Truck,
              description: companyBookings(viewer)
                ? "Company rental bookings"
                : "Your assigned rental jobs",
            },
          ]
        : []),
      {
        href: "/stock/new",
        label: "Add stock item",
        icon: PackagePlus,
        description: "New items, starting quantities and photos",
      },
      ...ownerMoreItems,
    ].filter((item) => routeAllowed(viewer, item.href.split("?")[0]));
  return role === "worker"
    ? []
    : ownerMoreItems.filter(
        ({ href }) =>
          role === "owner" || (href !== "/reports" && href !== "/settings"),
      );
};
export const isMorePath = (path: string, viewer: Role | AccessUser) =>
  path === "/more" ||
  path.startsWith("/more/") ||
  moreItemsFor(viewer).some(
    ({ href }) => path === href || path.startsWith(`${href}/`),
  );
