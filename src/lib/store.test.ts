import { afterEach, expect, it, vi } from "vitest";

import { saveItem } from "./services/stock";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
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
