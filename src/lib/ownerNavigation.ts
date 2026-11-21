import {
  BarChart3,
  Building2,
  ClipboardList,
  Images,
  Package,
  Settings,
  Users,
  UserRound,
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

export const moreItemsFor = (role: Role) =>
  role === "worker"
    ? []
    : ownerMoreItems.filter(
        ({ href }) =>
          role === "owner" || (href !== "/reports" && href !== "/settings"),
      );

export const isMorePath = (path: string, role: Role) =>
  path === "/more" ||
  path.startsWith("/more/") ||
  moreItemsFor(role).some(
    ({ href }) => path === href || path.startsWith(`${href}/`),
  );
