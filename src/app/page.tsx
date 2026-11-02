"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

export default function Home() {
  const ready = useHydrated(); const me = useMe(); const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    router.replace(!me ? "/login" : me.role === "worker" ? "/today" : "/dashboard");
  }, [ready, me, router]);
  return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
}
