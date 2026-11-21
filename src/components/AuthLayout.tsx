import { CalendarDays, ClipboardCheck, Wallet } from "lucide-react";
import { Brand } from "@/components/Brand";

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

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-night p-10 text-white lg:flex">
        <div
          aria-hidden
          className="absolute -right-24 -top-24 size-80 rounded-full bg-brand/60 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-24 -left-16 size-72 rounded-full bg-spark/20 blur-3xl"
        />
        <div className="relative">
          <Brand dark tag />
        </div>
        <div className="relative">
          <h2 className="max-w-sm text-4xl font-extrabold leading-tight tracking-tight">
            Run every event from one place.
          </h2>
          <ul className="mt-8 space-y-5">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-spark">
                  <p.icon size={24} />
                </span>
                <span>
                  <span className="block text-sm font-bold">{p.title}</span>
                  <span className="block text-sm text-white/70">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">Built by Rhevez LLP</p>
      </aside>
      <main className="flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg">
          <div className="mb-6 flex justify-center lg:hidden">
            <Brand tag />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
