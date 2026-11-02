"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, ErrorBox, Field, Input, PhotoPicker } from "@/components/ui";
import { signupTemp } from "@/lib/services/people";
import { useStore } from "@/lib/store";

export default function SignupPage() {
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [pin, setPin] = useState(""); const [photo, setPhoto] = useState<string[]>([]);
  const [error, setError] = useState("");
  const run = useStore((s) => s.run); const setSession = useStore((s) => s.setSession); const router = useRouter();
  return (
    <AuthLayout>
      <form className="space-y-3 rounded-2xl border border-line bg-white p-5 shadow-card" onSubmit={(e) => {
        e.preventDefault();
        const r = run((db) => signupTemp(db, name, phone, pin));
        if (r.ok) { setSession(r.id!); router.replace("/today"); } else setError(r.error);
      }}>
        <div><h1 className="text-xl font-bold">Sign up as a temporary worker</h1><p className="text-sm text-muted">The Owner or Manager approves you once. Approval stays valid until your account is deactivated.</p></div>
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Phone number"><Input inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit number" /></Field>
        <Field label="Choose a 4-digit PIN"><Input type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} /></Field>
        <div><div className="mb-1 text-sm font-semibold">Photo (optional)</div><PhotoPicker value={photo} onChange={setPhoto} sampleLabel="Profile" /></div>
        <ErrorBox>{error}</ErrorBox>
        <Button type="submit" className="w-full">Sign up</Button>
        <p className="text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-brand underline">Log in</Link></p>
      </form>
    </AuthLayout>
  );
}
