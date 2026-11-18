import { afterEach, expect, it, vi } from "vitest";

import { saveItem } from "./services/stock";
import { buildSeed } from "./seed";
import { approveTempSettlement, issueTempCash, submitTempSettlement } from "./services/tempExpenses";
import { createWorkerTask, setWorkerTaskCompleted } from "./services/workerTasks";
import { istYmd } from "./time";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("preserves same-day legacy data and rolls back a failed Temp expense approval", async () => {
  const now = new Date();
  const today = istYmd(now);
  const { companyAssets: _assets, tempExpenses: _cash, workerTasks: _tasks, ...legacy } = buildSeed(now);
  legacy.vehicles[0].name = "Existing dispatch van";
  let saved = JSON.stringify({ state: { db: legacy, sessionUserId: "u-owner" }, version: 1 });
  let storageFull = false;
  vi.stubGlobal("localStorage", {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      if (storageFull) throw new DOMException("Storage is full", "QuotaExceededError");
      saved = value;
    },
  });
  const { useStore } = await import("./store");
  const { run, db } = useStore.getState();
  expect(db.vehicles[0].name).toBe("Existing dispatch van");
  expect(db.companyAssets).toEqual([]);
  expect(db.tempExpenses).toEqual([]);
  expect(db.workerTasks).toEqual([]);
  const owner = db.users.find((user) => user.id === "u-owner")!;
  const worker = db.users.find((user) => user.id === "u-anil")!;
  const persistence = { requireStorage: true };
  const issue = run((draft) => issueTempCash(draft, owner, {
    bookingId: "bk-today", workerId: worker.id, amountPaise: 1200, reason: "Event supplies", issuedOn: today,
  }, now), persistence);
  if (!issue.ok || !issue.id) throw new Error("Could not issue upfront cash");
  const id = issue.id;
  expect(run((draft) => submitTempSettlement(draft, worker, id, {
    spentPaise: 1200, returnedPaise: 0, spentOn: today, receipts: [],
  }, now), persistence).ok).toBe(true);
  const pending = useStore.getState().db;
  const persistedReview = saved;
  const approve = () => run((draft) => approveTempSettlement(draft, owner, id, now), persistence);
  storageFull = true;
  expect(approve().ok).toBe(false);
  expect(useStore.getState().db).toBe(pending);
  expect(saved).toBe(persistedReview);
  storageFull = false;
  expect(approve().ok).toBe(true);
  await useStore.persist.rehydrate();
  expect(useStore.getState().db.tempExpenses[0].status).toBe("settled");
  expect(useStore.getState().db.ledger.filter((entry) => entry.tempExpenseId === id)).toHaveLength(1);
});

it("keeps the previous saved state on a photo quota failure and permits retry", async () => {
  const records = new Map<string, string>();
  let storageFull = false;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (storageFull) throw new DOMException("Storage is full", "QuotaExceededError");
      records.set(key, value);
    },
    removeItem: (key: string) => records.delete(key),
  });

  const { useStore } = await import("./store");
  const { db, run, setSession } = useStore.getState();
  const owner = db.users.find((user) => user.role === "owner")!;
  setSession(owner.id);
  const originalSnapshot = records.get("evento-demo-v2");
  const input = { name: "Backdrop", category: "Decor", unit: "pcs", isSerialised: false, lowStockThreshold: 0, openingQty: 2, photos: ["photo"] };
  const save = () => run((draft) => saveItem(draft, owner, input), { requireStorage: true });

  storageFull = true;
  expect(save()).toMatchObject({ ok: false, error: expect.stringContaining("Couldn’t save") });
  expect(useStore.getState().db).toBe(db);
  expect(records.get("evento-demo-v2")).toBe(originalSnapshot);

  storageFull = false;
  const retry = save();
  expect(retry.ok).toBe(true);
  if (!retry.ok) throw new Error("Retry failed");
  await useStore.persist.rehydrate();
  const saved = useStore.getState().db;
  expect(saved.stockItems.filter((item) => item.name === "Backdrop")).toHaveLength(1);
  expect(saved.stockItems.find((item) => item.id === retry.id)?.photos).toEqual(["photo"]);
  expect(saved.movements.filter((movement) => movement.stockItemId === retry.id)).toHaveLength(1);
});

it("rolls back worker task writes and audits on storage failures, persists retries and keeps the daily reset", async () => {
  let saved: string | null = null;
  let storageFull = false;
  vi.stubGlobal("localStorage", {
    getItem: () => saved,
    setItem: (_key: string, value: string) => { if (storageFull) throw new DOMException("Full", "QuotaExceededError"); saved = value; },
  });
  const { useStore } = await import("./store");
  const { run, db } = useStore.getState();
  const owner = db.users.find((user) => user.id === "u-owner")!;
  const worker = db.users.find((user) => user.id === "u-rahul")!;
  const persistence = { requireStorage: true };
  storageFull = true;
  expect(run((draft) => createWorkerTask(draft, owner, { bookingId: "bk-today", workerId: worker.id, text: "Set out plates" }), persistence).ok).toBe(false);
  expect(useStore.getState().db).toBe(db);
  storageFull = false;
  const created = run((draft) => createWorkerTask(draft, owner, { bookingId: "bk-today", workerId: worker.id, text: "Set out plates" }), persistence);
  if (!created.ok || !created.id) throw new Error("Task creation failed");
  const id = created.id;
  const before = useStore.getState().db;
  const beforeSaved = saved;
  storageFull = true;
  expect(run((draft) => setWorkerTaskCompleted(draft, worker, id, true), persistence).ok).toBe(false);
  expect(useStore.getState().db).toBe(before);
  expect(saved).toBe(beforeSaved);
  storageFull = false;
  expect(run((draft) => setWorkerTaskCompleted(draft, worker, id, true), persistence).ok).toBe(true);
  await useStore.persist.rehydrate();
  expect(useStore.getState().db.workerTasks[0].completedBy).toBe(worker.id);
  const auditCount = useStore.getState().db.audit.length;
  expect(run((draft) => setWorkerTaskCompleted(draft, worker, id, true), persistence).ok).toBe(true);
  expect(useStore.getState().db.audit).toHaveLength(auditCount);
  const previousDay = JSON.parse(saved!);
  previousDay.state.db.seedDay = "2000-01-01";
  saved = JSON.stringify(previousDay);
  vi.resetModules(); // A fresh page load replaces the previous day's saved demo.
  const reloaded = (await import("./store")).useStore;
  expect(reloaded.getState().db.seedDay).toBe(istYmd());
  expect(reloaded.getState().db.workerTasks).toEqual([]);
});
