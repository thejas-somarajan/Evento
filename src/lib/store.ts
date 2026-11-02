"use client";
import { produce } from "immer";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { uid } from "./format";
import { buildSeed } from "./seed";
import { istYmd } from "./time";
import type { Db, Result, User } from "./types";

interface Store {
  db: Db;
  sessionUserId: string | null;
  /** Runs a service as one transaction: a failed result discards every change, like a rollback. */
  run: (fn: (db: Db) => Result) => Result;
  setSession: (id: string | null) => void;
  raiseConflict: (bookingId: string, message: string) => void;
  dismissAlert: (id: string) => void;
  resetDemo: () => void;
}

const safeStorage = createJSONStorage(() => ({
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => {
    try { localStorage.setItem(k, v); }
    catch { window.dispatchEvent(new CustomEvent("kaifan:storage-full")); }
  },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
}));

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      db: buildSeed(),
      sessionUserId: null,
      run: (fn) => {
        let result = { ok: false, error: "Not run" } as Result;
        const next = produce(get().db, (draft) => {
          result = fn(draft as Db);
          if (!result.ok) return undefined;
        });
        if (result.ok) set({ db: next });
        return result;
      },
      setSession: (id) => set({ sessionUserId: id }),
      raiseConflict: (bookingId, message) => set({
        db: produce(get().db, (d) => {
          const existing = d.alerts.find((a) => a.bookingId === bookingId && !a.resolvedAt);
          if (existing) existing.message = message;
          else d.alerts.push({ id: uid("al"), kind: "stock_conflict", bookingId, message, createdAt: new Date().toISOString() });
        }),
      }),
      dismissAlert: (id) => set({
        db: produce(get().db, (d) => { d.alerts.forEach((a) => { if (a.id === id) a.resolvedAt = new Date().toISOString(); }); }),
      }),
      resetDemo: () => set({ db: buildSeed() }),
    }),
    {
      name: "kaifan-event-demo",
      version: 1,
      storage: safeStorage,
      partialize: (s) => ({ db: s.db, sessionUserId: s.sessionUserId }) as Store,
      // The seed is relative to today, so a saved copy from an earlier day is replaced to keep the demo current.
      merge: (saved, current) => {
        const s = saved as Partial<Store> | undefined;
        return s?.db && s.db.seedDay === istYmd() ? { ...current, ...s } : current;
      },
    },
  ),
);

export const useDb = () => useStore((s) => s.db);
export const useMe = (): User | undefined => useStore((s) => s.db.users.find((u) => u.id === s.sessionUserId));
