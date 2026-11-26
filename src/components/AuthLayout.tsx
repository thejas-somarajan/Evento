import { CalendarDays, ClipboardCheck, Wallet } from "lucide-react";
import { Brand } from "@/components/Brand";
import { AtmosphereMark, CategoryIcon, PageHero } from "./Atmosphere";

const POINTS = [
  {
    icon: CalendarDays,
    title: "Every booking on one calendar",
    body: "See what is on, and what each booking needs next.",
  },
  {
    icon: ClipboardCheck,
    title: "Stock that adds up",
    body: "Know what is free, what is out and what came back.",
  },
  {
    icon: Wallet,
    title: "Staff and money together",
    body: "Attendance, expenses and pay, shown only to the right people.",
  },
];

export function AuthLayout({
  children,
  title,
  sub,
}: {
  children: React.ReactNode;
  title: string;
  sub?: string;
}) {
  return (
    <div
      className="auth-layout lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      data-tone="mint"
    >
      <aside className="relative hidden flex-col justify-between overflow-hidden p-10 text-ink lg:flex xl:p-14">
        <AtmosphereMark className="left-1/2 top-24 -translate-x-1/2" />
        <div className="relative">
          <Brand tag />
        </div>
        <div className="relative py-10">
          <p className="mb-4 text-xs font-medium uppercase tracking-[.14em] text-muted">
            A little more clarity, every day
          </p>
          <h2 className="max-w-sm text-[40px] font-medium leading-tight tracking-tight">
            Run every event from one place.
          </h2>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p, i) => (
              <li
                key={p.title}
                className="glass-surface flex gap-3 rounded-2xl p-4"
              >
                <CategoryIcon
                  icon={p.icon}
                  tone={i === 0 ? "violet" : i === 1 ? "mint" : "peach"}
                />
                <span>
                  <span className="block text-sm font-semibold">{p.title}</span>
                  <span className="block text-xs text-muted">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-muted">Built by Rhevez LLP</p>
      </aside>
      <main className="flex justify-center px-5 pb-12 pt-6 lg:px-10 lg:py-8">
        <div className="auth-content">
          <div className="flex justify-center lg:hidden">
            <Brand tag />
          </div>
          <PageHero title={title} sub={sub} />
          {children}
        </div>
      </main>
    </div>
  );
}
