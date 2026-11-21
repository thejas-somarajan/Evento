import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { destination } from "./session";
import { clearPrivateCache } from "./hooks";
import type { Session } from "./types";
const session = (overrides: Partial<Session["user"]> = {}): Session => ({
  user: {
    id: "u",
    name: "Test",
    phone: "+919999999999",
    role: "worker",
    workerType: "permanent",
    status: "active",
    mustChangePassword: false,
    ...overrides,
  },
  expiresAt: "2030-01-01T00:00:00Z",
});
describe("session routing and isolation", () => {
  it("routes missing and inactive sessions to login", () => {
    expect(destination(null)).toBe("/login");
    expect(destination(session({ status: "inactive" }))).toBe("/login");
  });
  it("requires a password change before allowing operational access", () => {
    expect(destination(session({ mustChangePassword: true }))).toBe(
      "/change-password",
    );
  });
  it("keeps pending self-signups outside the app", () => {
    expect(destination(session({ status: "pending" }))).toBe("/pending");
  });
  it("routes office staff and workers to their role home", () => {
    expect(destination(session({ role: "owner" }))).toBe("/dashboard");
    expect(destination(session({ role: "manager" }))).toBe("/dashboard");
    expect(destination(session())).toBe("/today");
  });
  it("removes private data for every user without removing public gallery data", async () => {
    const q = new QueryClient();
    q.setQueryData(["session"], session());
    q.setQueryData(["api", "owner", "/ledger/entries", {}], {
      data: [{ amountPaise: 10000 }],
    });
    q.setQueryData(["api", "worker", "/me/today", {}], {});
    q.setQueryData(["public-gallery", "token"], { title: "Guest" });
    await clearPrivateCache(q);
    expect(q.getQueriesData({ queryKey: ["api"] })).toEqual([]);
    expect(q.getQueryData(["public-gallery", "token"])).toEqual({
      title: "Guest",
    });
    q.clear();
  });
});
