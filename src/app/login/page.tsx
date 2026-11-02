"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { DEMO_PIN } from "@/lib/seed";
import { login } from "@/lib/services/people";
import { useStore } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

const DEMO = [
  { phone: "9000000001", label: "Owner", who: "Rasheed: everything" },
  { phone: "9000000002", label: "Manager", who: "Shaji: runs day-to-day" },
  { phone: "9000000003", label: "Team lead", who: "Anil: permanent, leads today's event" },
  { phone: "9000000004", label: "Permanent worker", who: "Biju: not a lead" },
  { phone: "9000000006", label: "Temporary worker", who: "Rahul: schedule and check-in" },
  { phone: "9000000010", label: "Pending temp", who: "Akhil: waiting for approval" },
];

export default function LoginPage() {
  const ready = useHydrated();
  const [phone, setPhone] = useState(""); const [pin, setPin] = useState(""); const [error, setError] = useState("");
  const setSession = useStore((s) => s.setSession); const router = useRouter();

  const attempt = (p: string, code: string) => {
    let uid: string | undefined; let err = "";
    // Failed tries must persist for the lockout, so this writes outside the all-or-nothing wrapper's failure path.
    const state = useStore.getState();
    const clone = structuredClone(state.db);
    const r = login(clone, p, code);
    useStore.setState({ db: clone });
    if (r.ok) uid = r.id; else err = r.error;
    if (uid) { setSession(uid); router.replace("/"); } else setError(err);
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="mx-auto size-14" />
          <h1 className="mt-3 text-2xl font-extrabold">Kaifan Events</h1>
          <p className="text-sm text-muted">Log in with your phone number and PIN</p>
        </div>
        <form className="space-y-3 rounded-2xl border border-line bg-white p-5" onSubmit={(e) => { e.preventDefault(); attempt(phone, pin); }}>
          <Field label="Phone number"><Input inputMode="numeric" autoComplete="off" name="demo-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit number" /></Field>
          <Field label="PIN"><Input type="password" inputMode="numeric" autoComplete="off" name="demo-pin" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="4 digits" /></Field>
          <ErrorBox>{error}</ErrorBox>
          <Button type="submit" className="w-full" disabled={!ready}>Log in</Button>
          <p className="text-center text-sm text-muted">New temporary worker? <Link href="/signup" className="font-semibold text-brand underline">Sign up</Link></p>
        </form>
        <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft p-4">
          <h2 className="text-sm font-bold">Prototype: log in as</h2>
          <p className="mb-2 text-xs text-muted">Sample data. Every demo account uses PIN {DEMO_PIN}.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {DEMO.map((d) => (
              <button key={d.phone} type="button" disabled={!ready} onClick={() => attempt(d.phone, DEMO_PIN)} className="min-h-11 rounded-lg border border-line bg-white px-3 py-2 text-left hover:border-brand">
                <span className="block text-sm font-semibold">{d.label}</span><span className="block text-xs text-muted">{d.who}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
