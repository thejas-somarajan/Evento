"use client";
import { accountDisplayName } from "@/lib/branding";
import {
  canOperate,
  companyBookings,
  supportsWorkerPolicy,
  canReviewPayments,
} from "@/lib/permissions";
import clsx from "clsx";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BookCheck,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Home,
  Images,
  Menu,
  Package,
  Receipt,
  Settings,
  Truck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Brand } from "./Brand";
import { Avatar } from "./ui";
import { useApi, useMe, usePages, useSession } from "@/lib/api/hooks";
import type { Alert, BookingDetail } from "@/lib/api/types";
import { can, routeAllowed, supportsAccess } from "@/lib/permissions";
import { NotAllowed } from "./ui";
import { roleLabel } from "@/lib/format";
import { fmtDate, istYmd } from "@/lib/time";
import { isMorePath } from "@/lib/ownerNavigation";
import { destination, Logout } from "./live/auth";
import { Failure, Loading } from "./live/common";
import { Alerts } from "./live/operations";
import { appearanceForPath } from "@/lib/appearance";
type NavItem = { href: string; label: string; icon: LucideIcon };
const office: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/stock", label: "Stock", icon: Package },
  { href: "/rentals", label: "Rentals", icon: Truck },
  { href: "/staff", label: "Staff", icon: Users },
  { href: "/accounts", label: "Accounts", icon: Wallet },
];
export function Shell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const me = useMe();
  const router = useRouter();
  const path = usePathname();
  const appearance = appearanceForPath(path);
  const matchedBooking = path.match(/^\/bookings\/([^/]+)$/)?.[1];
  const bookingId = matchedBooking === "new" ? undefined : matchedBooking;
  const booking = useApi<BookingDetail>(
    `/bookings/${bookingId}`,
    {},
    !!bookingId && companyBookings(me),
  );
  useEffect(() => {
    if (
      session.isSuccess &&
      (!me || me.status !== "active" || me.mustChangePassword)
    )
      router.replace(destination(session.data));
  }, [session.isSuccess, session.data, me, router]);
  if (session.isError)
    return <Failure error={session.error} retry={() => session.refetch()} />;
  if (!me || me.status !== "active" || me.mustChangePassword)
    return <Loading fullscreen />;
  const baseNav: NavItem[] =
    me.role === "worker"
      ? [
          { href: "/today", label: "Today", icon: BookCheck },
          { href: "/schedule", label: "Schedule", icon: CalendarClock },
          ...(me.workerType === "permanent"
            ? [{ href: "/expenses", label: "Expenses", icon: Receipt }]
            : []),
          { href: "/me", label: "Me", icon: UserRound },
        ]
      : [
          ...office,
          ...(me.role === "owner"
            ? [{ href: "/reports", label: "Reports", icon: BarChart3 }]
            : []),
        ];
  const baseMore: NavItem[] =
    me.role === "worker"
      ? []
      : [
          { href: "/galleries", label: "Galleries", icon: Images },
          { href: "/attendance", label: "Attendance", icon: ClipboardList },
          { href: "/infrastructure", label: "Infrastructure", icon: Building2 },
          ...(me.role === "owner"
            ? [{ href: "/settings", label: "Settings", icon: Settings }]
            : []),
        ];
  const nav = [
    ...baseNav,
    ...(supportsWorkerPolicy(me) && me.role === "manager"
      ? [
          ...(canReviewPayments(me)
            ? [{ href: "/approvals", label: "Approvals", icon: ClipboardList }]
            : []),
          { href: "/expenses", label: "Expenses", icon: Receipt },
        ]
      : []),
    ...(me.role === "manager" &&
    supportsAccess(me) &&
    !can(me, "finance.view") &&
    can(me, "cash.view")
      ? [{ href: "/expenses", label: "Event cash", icon: Receipt }]
      : []),
    ...(me.role === "worker" && supportsAccess(me)
      ? office.filter(
          (n) =>
            n.href !== "/dashboard" &&
            (n.href !== "/staff" || canOperate(me, "staff.view")) &&
            (n.href !== "/accounts" || canOperate(me, "finance.view")),
        )
      : []),
  ].filter((n) => routeAllowed(me, n.href));
  const more = (
    me.role === "worker" && supportsAccess(me)
      ? [
          { href: "/galleries", label: "Galleries", icon: Images },
          { href: "/attendance", label: "Attendance", icon: ClipboardList },
          { href: "/infrastructure", label: "Infrastructure", icon: Building2 },
        ]
      : baseMore
  ).filter((n) => routeAllowed(me, n.href));
  const mobileNav: NavItem[] =
    me.role === "worker"
      ? [
          ...nav.filter((n) =>
            ["/today", "/schedule", "/expenses", "/me"].includes(n.href),
          ),
          ...(supportsAccess(me)
            ? [{ href: "/more", label: "More", icon: Menu }]
            : []),
        ]
      : [
          ...nav.filter((n) =>
            (supportsWorkerPolicy(me) && me.role === "manager"
              ? ["/dashboard", "/calendar", "/rentals", "/approvals"]
              : [
                  "/dashboard",
                  "/calendar",
                  "/rentals",
                  "/accounts",
                  "/expenses",
                ]
            ).includes(n.href),
          ),
          { href: "/more", label: "More", icon: Menu },
        ];
  const active = (href: string) =>
    path === href ||
    path.startsWith(`${href}/`) ||
    (href === "/more" &&
      isMorePath(path, me) &&
      !mobileNav.some(
        (n) =>
          n.href !== "/more" &&
          (path === n.href || path.startsWith(`${n.href}/`)),
      )) ||
    (path.startsWith("/bookings/") &&
      href ===
        (booking.data?.booking?.type === "rental"
          ? "/rentals"
          : "/calendar")) ||
    (href === "/today" && path.startsWith("/assignment/"));
  const sideLink = (n: NavItem) => (
    <Link
      key={n.href}
      href={n.href}
      aria-current={active(n.href) ? "page" : undefined}
      className={clsx(
        "side-link flex items-center gap-3 px-4 text-sm font-medium transition-colors",
        active(n.href)
          ? "bg-ink text-white shadow-sm"
          : "text-muted hover:bg-brand-soft hover:text-brand",
      )}
    >
      <n.icon size={23} />
      {n.label}
    </Link>
  );
  return (
    <div className="app-shell" data-tone={appearance.tone} data-ui="app-shell">
      <aside className="app-sidebar glass-surface fixed bottom-4 left-4 top-4 z-40 hidden w-60 flex-col lg:flex">
        <Link href="/" className="px-5 py-5">
          <Brand />
        </Link>
        <nav
          aria-label="Main"
          className="flex-1 space-y-1 overflow-y-auto px-3 pb-4"
        >
          {nav.map(sideLink)}
          {more.length > 0 && <div className="my-3 border-t border-line" />}
          {more.map(sideLink)}
        </nav>
        <div className="m-3 rounded-2xl bg-white/70 p-3">
          <Link href="/me" className="flex items-center gap-2.5">
            <Avatar name={accountDisplayName(me.name)} size="sm" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold text-ink">
                {accountDisplayName(me.name)}
              </span>
              <span className="block truncate text-xs text-muted">
                {roleLabel(me)}
              </span>
            </span>
          </Link>
          <Logout className="mt-2 w-full text-muted hover:bg-brand-soft hover:text-brand" />
        </div>
      </aside>
      <header className="app-topbar glass-surface sticky top-4 z-30 mx-5 mt-4 flex items-center justify-between gap-2 px-4 lg:mx-8 lg:px-5">
        <Link
          href="/"
          aria-label="Golden Leaf home"
          className="flex min-h-11 items-center max-[360px]:[&_img]:hidden lg:hidden"
        >
          <Brand />
        </Link>
        <div className="hidden lg:block">
          <p className="text-sm font-medium">{appearance.label}</p>
          <p className="text-xs text-muted">{fmtDate(istYmd())}</p>
        </div>
        <div className="flex items-center gap-0.5">
          <AlertBell />
          <Link
            href="/me"
            aria-label="Your account"
            className="hidden min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-white lg:flex"
          >
            <Avatar name={accountDisplayName(me.name)} />
          </Link>
          <span className="lg:hidden">
            <Logout iconOnly className="size-11 px-0" />
          </span>
        </div>
      </header>
      <main className="app-content mx-auto w-full max-w-6xl">
        {routeAllowed(me, path) ? children : <NotAllowed />}
      </main>
      <nav
        aria-label="Mobile navigation"
        className="mobile-dock glass-surface z-30 lg:hidden"
      >
        {mobileNav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n.href) ? "page" : undefined}
            className={clsx(
              "dock-link",
              active(n.href) ? "text-brand" : "text-muted",
            )}
          >
            <span className={clsx("dock-icon")}>
              <n.icon size={22} />
            </span>
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
function AlertBell() {
  const q = usePages<Alert>("/alerts");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const count = q.data?.pages.reduce((n, p) => n + p.data.length, 0) ?? 0;
  return (
    <div ref={ref} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={`Alerts: ${count}${q.hasNextPage ? "+" : ""}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex size-11 items-center justify-center rounded-full bg-white/70 hover:bg-white"
      >
        <Bell size={24} />
        {count > 0 && (
          <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[13px] font-semibold text-white">
            {count}
            {q.hasNextPage ? "+" : ""}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-24 z-40 max-h-[70dvh] overflow-y-auto rounded-3xl bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <Alerts title="What needs attention" />
        </div>
      )}
    </div>
  );
}
