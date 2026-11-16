"use client";
import clsx from "clsx";
import { BarChart3, Bell, BookCheck, CalendarClock, CalendarDays, ChevronRight, ClipboardList, Clock, Home, Images, LogOut, Package, PackageX, Receipt, Settings, TriangleAlert, Truck, User as UserIcon, UserCheck, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Brand } from "@/components/Brand";
import { Avatar } from "@/components/ui";
import { roleLabel } from "@/lib/format";
import { alertsFor, type AlertView } from "@/lib/services/alerts";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDate, istYmd } from "@/lib/time";
import type { User } from "@/lib/types";
import { useHydrated } from "@/lib/useHydrated";

type NavItem = { href: string; label: string; icon: LucideIcon };

function navFor(u: User): NavItem[] {
  // Section 5.2. Owner and Manager also land on the dashboards in the 5.1 screen flow.
  if (u.role === "owner") return [
    { href: "/dashboard", label: "Home", icon: Home }, { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/stock", label: "Stock", icon: Package }, { href: "/rentals", label: "Rentals", icon: Truck },
    { href: "/staff", label: "Staff", icon: Users },
    { href: "/accounts", label: "Accounts", icon: Wallet }, { href: "/reports", label: "Reports", icon: BarChart3 },
  ];
  if (u.role === "manager") return [
    { href: "/dashboard", label: "Home", icon: Home }, { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/stock", label: "Stock", icon: Package }, { href: "/rentals", label: "Rentals", icon: Truck },
    { href: "/staff", label: "Staff", icon: Users },
    { href: "/accounts", label: "Entries", icon: Receipt },
  ];
  if (u.workerType === "permanent") return [
    { href: "/today", label: "Today", icon: BookCheck }, { href: "/schedule", label: "Schedule", icon: CalendarClock },
    { href: "/expenses", label: "Expenses", icon: Receipt }, { href: "/me", label: "Me", icon: UserIcon },
  ];
  return [
    { href: "/today", label: "Today", icon: BookCheck }, { href: "/schedule", label: "Schedule", icon: CalendarClock },
    { href: "/me", label: "Me", icon: UserIcon },
  ];
}

/** Extra sidebar links. On phones these are reached from Home, Staff and the header. */
function moreFor(u: User): NavItem[] {
  if (u.role === "worker") return [];
  return [
    { href: "/galleries", label: "Galleries", icon: Images },
    { href: "/attendance", label: "Attendance", icon: ClipboardList },
    ...(u.role === "owner" ? [{ href: "/settings", label: "Settings", icon: Settings }] : []),
  ];
}

export function Shell({ children }: { children: React.ReactNode }) {
  const ready = useHydrated();
  const me = useMe();
  const sessionId = useStore((s) => s.sessionUserId);
  const setSession = useStore((s) => s.setSession);
  const router = useRouter();
  const path = usePathname();
  const bookingId = path.match(/^\/bookings\/([^/]+)$/)?.[1];
  const rentalBooking = useStore((state) => state.db.bookings.some((booking) => booking.id === bookingId && booking.type === "rental"));

  useEffect(() => {
    if (!ready) return;
    if (!me) { if (sessionId) setSession(null); router.replace("/login"); return; }
    if (me.status === "inactive") { setSession(null); router.replace("/login"); } // AUTH-06: sessions end at once
  }, [ready, me, sessionId, router, setSession]);

  if (!ready || !me || me.status === "inactive") return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
  const logout = () => { setSession(null); router.replace("/login"); };
  if (me.status === "pending") return <Pending name={me.name} onLogout={logout} />;

  const nav = navFor(me), more = moreFor(me);
  const mobileNav = nav.filter((item) => item.href !== "/reports");
  const galleries = more.find((item) => item.href === "/galleries");
  const active = (href: string) => path === href || path.startsWith(`${href}/`) ||
    (path.startsWith("/bookings/") && href === (rentalBooking ? "/rentals" : "/calendar")) ||
    (href === "/today" && path.startsWith("/assignment"));
  const SideLink = ({ n }: { n: NavItem }) => (
    <Link href={n.href} className={clsx("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors", active(n.href) ? "bg-white text-night shadow-sm" : "text-white/70 hover:bg-white/10 hover:text-white")}>
      <n.icon size={23} />{n.label}
    </Link>
  );
  return (
    <div className="min-h-dvh pb-20 lg:pb-0 lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-night lg:flex">
        <Link href="/" className="px-5 py-5"><Brand dark tag /></Link>
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3">
          {nav.map((n) => <SideLink key={n.href} n={n} />)}
          {more.length > 0 && <div className="my-3 border-t border-white/10" />}
          {more.map((n) => <SideLink key={n.href} n={n} />)}
        </nav>
        <div className="m-3 rounded-xl bg-white/10 p-3">
          <Link href="/me" className="flex items-center gap-2.5">
            <Avatar name={me.name} size="sm" />
            <span className="min-w-0 leading-tight"><span className="block truncate text-sm font-semibold text-white">{me.name}</span><span className="block truncate text-xs text-white/60">{roleLabel(me)}</span></span>
          </Link>
          <button type="button" onClick={logout} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"><LogOut size={19} />Log out</button>
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-white/95 px-4 backdrop-blur max-[360px]:gap-1 max-[360px]:px-2">
        <Link href="/" aria-label="Evento home" className="flex min-h-11 items-center max-[360px]:[&_img]:hidden lg:hidden"><Brand /></Link>
        <p className="hidden text-sm font-semibold text-muted lg:block">{fmtDate(istYmd())}</p>
        <div className="flex items-center gap-0.5">
          {galleries && <Link href={galleries.href}
            aria-current={active("/galleries") ? "page" : undefined}
            className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-semibold hover:bg-black/5 lg:hidden">
            <galleries.icon size={19} className="hidden min-[420px]:block" />{galleries.label}
          </Link>}
          <AlertBell user={me} />
          {me.role === "owner" && <Link aria-label="Settings" href="/settings" className="flex size-11 items-center justify-center rounded-xl hover:bg-black/5 lg:hidden"><Settings size={24} /></Link>}
          <button type="button" aria-label="Log out" title="Log out" onClick={logout} className="flex size-11 items-center justify-center rounded-xl hover:bg-black/5 lg:hidden"><LogOut size={23} /></button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-5 lg:px-6 lg:py-6">{children}</main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobileNav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className={clsx("flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold tracking-tight max-[360px]:text-[11px]", active(n.href) ? "text-brand" : "text-muted")}>
            <span className={clsx("flex h-8 w-12 items-center justify-center rounded-full", active(n.href) && "bg-brand-soft")}><n.icon size={24} /></span><span>{n.label}</span>
          </Link>
        ))}
      </nav>
      <StorageWarning />
    </div>
  );
}

function AlertBell({ user }: { user: User }) {
  const db = useDb();
  const alerts = useMemo(() => alertsFor(db, user), [db, user]);
  const [open, setOpen] = useState(false);
  const dismiss = useStore((s) => s.dismissAlert);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="relative">
      <button type="button" aria-label={`Alerts: ${alerts.length}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="relative flex size-11 items-center justify-center rounded-xl hover:bg-black/5">
        <Bell size={24} />
        {alerts.length > 0 && <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[13px] font-bold text-white">{alerts.length}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-14 z-40 max-h-[70dvh] overflow-y-auto rounded-2xl border border-line bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="border-b border-line px-4 py-3 text-sm font-bold">What needs attention</div>
          <AlertList alerts={alerts} onDismiss={dismiss} />
        </div>
      )}
    </div>
  );
}

const ALERT_ICON: Record<string, LucideIcon> = { "Not returned": TriangleAlert, "Stock conflict": TriangleAlert, "Low stock": PackageX, "Open check-in": Clock, Approval: UserCheck };

export function AlertList({ alerts, onDismiss }: { alerts: AlertView[]; onDismiss?: (id: string) => void }) {
  if (!alerts.length) return <p className="px-4 py-8 text-center text-sm text-muted">All clear. Nothing needs attention.</p>;
  return (
    <ul className="divide-y divide-line">
      {alerts.map((a) => {
        const Icon = ALERT_ICON[a.kind] ?? Bell;
        return (
          <li key={a.id} className="flex items-center gap-1 pr-2">
            <Link href={a.href} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-paper">
              <span className={clsx("flex size-9 shrink-0 items-center justify-center rounded-xl", a.level === "warn" ? "bg-danger-soft text-danger" : "bg-info-soft text-info")}><Icon size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{a.message}</span>
                <span className="mt-0.5 flex items-center gap-0.5 text-xs font-semibold text-brand">{a.action}<ChevronRight size={16} /></span>
              </span>
            </Link>
            {a.dismissable && onDismiss && <button type="button" onClick={() => onDismiss(a.id)} className="min-h-11 shrink-0 px-2 text-xs font-semibold text-muted underline">Dismiss</button>}
          </li>
        );
      })}
    </ul>
  );
}

function Pending({ name, onLogout }: { name: string; onLogout: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-sm rounded-2xl border border-line bg-white p-6 text-center shadow-card">
        <div className="mb-4 flex justify-center"><Brand /></div>
        <h1 className="text-lg font-bold">Approval pending</h1>
        <p className="mt-2 text-sm text-muted">Thanks, {name}. The Owner or Manager needs to approve your sign-up. You can use the app as soon as they do.</p>
        <button type="button" onClick={onLogout} className="mt-4 min-h-11 text-sm font-semibold text-brand underline">Log out</button>
      </div>
    </div>
  );
}

function StorageWarning() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(true);
    window.addEventListener("evento:storage-full", on);
    return () => window.removeEventListener("evento:storage-full", on);
  }, []);
  if (!full) return null;
  return <div role="alert" className="fixed inset-x-3 bottom-20 z-50 rounded-xl bg-ink px-4 py-3 text-sm text-white lg:left-64">This browser&apos;s demo storage is full, so recent changes won&apos;t survive a reload. Use Reset demo in Settings, or upload fewer photos.</div>;
}
