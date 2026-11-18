"use client";
import { produce } from "immer";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { uid } from "./format";
import { buildSeed, refreshDemoPhotos } from "./seed";
import { istYmd } from "./time";
import type { Db, Result, User } from "./types";

interface Store {
  db: Db;
  sessionUserId: string | null;
  /** Runs a service as one transaction: a failed result discards every change, like a rollback. */
  run: (fn: (db: Db) => Result, options?: { requireStorage: boolean }) => Result;
  setSession: (id: string | null) => void;
  raiseConflict: (bookingId: string, message: string) => void;
  dismissAlert: (id: string) => void;
  resetDemo: () => void;
}

const storageKey = "evento-demo-v2";
const storageVersion = 1;
type PersistedStore = Pick<Store, "db" | "sessionUserId">;
const snapshot = ({ db, sessionUserId }: PersistedStore) => ({ db, sessionUserId });

const safeStorage = createJSONStorage<PersistedStore>(() => ({
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => {
    try { localStorage.setItem(k, v); }
    catch { window.dispatchEvent(new CustomEvent("evento:storage-full")); }
  },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
}));

export const useStore = create<Store>()(
  persist<Store, [], [], PersistedStore>(
    (set, get) => ({
      db: buildSeed(),
      sessionUserId: null,
      run: (fn, options) => {
        let result = { ok: false, error: "Not run" } as Result;
        const next = produce(get().db, (draft) => {
          result = fn(draft as Db);
          if (!result.ok) return undefined;
        });
        if (!result.ok) return result;
        if (options?.requireStorage) {
          // Persist before notifying subscribers so a quota failure leaves the current state intact.
          try {
            localStorage.setItem(storageKey, JSON.stringify({
              state: snapshot({ db: next, sessionUserId: get().sessionUserId }),
              version: storageVersion,
            }));
          } catch {
            return { ok: false, error: "Couldn’t save to this browser. Free some space or remove photos and try again." };
          }
        }
        set({ db: next });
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
      name: storageKey,
      version: storageVersion,
      storage: safeStorage,
      partialize: snapshot,
      // The seed is relative to today, so a saved copy from an earlier day is replaced to keep the demo current.
      merge: (saved, current) => {
        const s = saved as Partial<Store> | undefined;
        if (!s?.db || s.db.seedDay !== istYmd()) return current;
        return { ...current, ...s, db: refreshDemoPhotos({
          ...s.db, companyAssets: s.db.companyAssets ?? [], tempExpenses: s.db.tempExpenses ?? [], workerTasks: s.db.workerTasks ?? [],
        }) };
      },
    },
  ),
);

export const useDb = () => useStore((s) => s.db);
export const useMe = (): User | undefined => useStore((s) => s.db.users.find((u) => u.id === s.sessionUserId));
