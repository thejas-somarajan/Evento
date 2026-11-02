"use client";
import { ChevronRight, ClipboardList, Crown, HardHat, Hourglass, Star, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { DEMO_PIN } from "@/lib/seed";
import { login } from "@/lib/services/people";
import { useStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

const DEMO = [
  { phone: "9000000001", label: "Owner", who: "Sees everything", icon: Crown },
  { phone: "9000000002", label: "Manager", who: "Runs the day-to-day", icon: ClipboardList },
  { phone: "9000000003", label: "Team lead", who: "Leads today's event", icon: Star },
  { phone: "9000000004", label: "Permanent worker", who: "Schedule and expenses", icon: HardHat },
  { phone: "9000000006", label: "Temporary worker", who: "Schedule and check-in", icon: UserRound },
  { phone: "9000000010", label: "Pending temp", who: "Waiting for approval", icon: Hourglass },
];

export default function LoginPage() {
  const ready = useHydrated();
  const [phone, setPhone] = useState(""); const [pin, setPin] = useState(""); const [error, setError] = useState("");
  const setSession = useStore((s) => s.setSession); const router = useRouter();

  const attempt = (p: string, code: string) => {
    // Failed tries must persist for the lockout, so this writes outside the all-or-nothing wrapper's failure path.
    const clone = structuredClone(useStore.getState().db);
    const r = login(clone, p, code);
    useStore.setState({ db: clone });
    if (r.ok) { setSession(r.id!); router.replace("/"); } else setError(r.error);
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-extrabold tracking-tight">Welcome to Evento</h1>
      <p className="mb-4 text-sm text-muted">Log in with your phone number and PIN or password.</p>
      <form className="space-y-3 rounded-2xl border border-line bg-white p-5 shadow-card" onSubmit={(e) => { e.preventDefault(); attempt(phone, pin); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Phone number"><Input inputMode="numeric" autoComplete="off" name="demo-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit number" /></Field>
          <Field label="PIN or password"><Input type="password" autoComplete="off" name="demo-pin" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Yours, or the one you were given" /></Field>
        </div>
        <ErrorBox>{error}</ErrorBox>
        <Button type="submit" className="w-full" disabled={!ready}>Log in</Button>
        <p className="text-center text-sm text-muted">New temporary worker? <Link href="/signup" className="font-semibold text-brand underline">Sign up</Link></p>
      </form>
      <h2 className="mt-6 text-sm font-bold">Or try the prototype as</h2>
      <p className="mb-2 text-xs text-muted">One tap, no typing. Sample data only. Every demo account uses PIN {DEMO_PIN}.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {DEMO.map((d) => (
          <button key={d.phone} type="button" disabled={!ready} onClick={() => attempt(d.phone, DEMO_PIN)} className="group flex min-h-14 items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-left transition-colors hover:border-brand">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"><d.icon size={17} /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{d.label}</span><span className="block text-xs text-muted">{d.who}</span></span>
            <ChevronRight size={15} className="shrink-0 text-faint group-hover:text-brand" />
          </button>
        ))}
      </div>
    </AuthLayout>
  );
}
