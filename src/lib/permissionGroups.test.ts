import { describe, expect, it } from "vitest";
import { permissionGroupState, setPermissionGroup } from "./permissionGroups";
import {
  permissionRegistry,
  validateOverrides,
  type PermissionOverride,
} from "./permissions";

const worker = { role: "worker", workerType: "permanent" } as const;
const now = Date.parse("2026-11-26T06:00:00Z");
const stock = permissionRegistry
  .filter((p) => p.group === "Stock")
  .map((p) => p.key);
const override = (
  key: string,
  mode: "on" | "off" = "on",
): PermissionOverride => ({ key, mode, startsAt: null, endsAt: null });

describe("permission section switches", () => {
  it("enables all stock functions together and keeps unrelated choices intact", () => {
    const other = {
      ...override("bookings.view"),
      endsAt: "2026-12-01T00:00:00Z",
    };
    const result = setPermissionGroup("Stock", true, [other], {}, worker);
    expect(result.filter((o) => o.key.startsWith("stock."))).toEqual(
      stock.map((key) => override(key)),
    );
    expect(result.find((o) => o.key === other.key)).toEqual(other);
    expect(validateOverrides(result, {}, worker)).toEqual([]);
    expect(
      permissionGroupState("Stock", result, {}, worker, now),
    ).toMatchObject({ allOn: true, count: 5, total: 5, label: "All on" });
  });
  it("off overrides enabled role defaults and removes scheduled or expired grants", () => {
    const defaults = Object.fromEntries(stock.map((key) => [key, true]));
    const scheduled = [
      {
        ...override("stock.create"),
        startsAt: "2026-12-01T00:00:00Z",
        endsAt: "2026-12-02T00:00:00Z",
      },
    ];
    const result = setPermissionGroup(
      "Stock",
      false,
      scheduled,
      defaults,
      worker,
    );
    expect(result).toEqual(stock.map((key) => override(key, "off")));
    expect(
      permissionGroupState("Stock", result, defaults, worker, now),
    ).toMatchObject({ allOn: false, count: 0, label: "Off" });
  });
  it("enables prerequisites across sections without adding office-only grants", () => {
    const result = setPermissionGroup(
      "Bookings and Rentals",
      true,
      [],
      {},
      worker,
    );
    expect(result).toContainEqual(override("stock.view"));
    expect(result.some((o) => o.key === "bookings.create")).toBe(false);
    expect(validateOverrides(result, {}, worker)).toEqual([]);
    expect(
      permissionGroupState("Bookings and Rentals", result, {}, worker, now)
        .allOn,
    ).toBe(true);
  });
  it("extends a timed prerequisite to cover the complete section grant", () => {
    const result = setPermissionGroup(
      "Bookings and Rentals",
      true,
      [{ ...override("stock.view"), endsAt: "2026-11-27T00:00:00Z" }],
      {},
      worker,
    );
    expect(result.find((o) => o.key === "stock.view")).toEqual(
      override("stock.view"),
    );
    expect(validateOverrides(result, {}, worker)).toEqual([]);
  });
  it("shows partial, scheduled and blocked sections instead of claiming all on", () => {
    expect(
      permissionGroupState("Stock", [override("stock.view")], {}, worker, now)
        .label,
    ).toBe("Some on");
    expect(
      permissionGroupState(
        "Stock",
        [
          {
            ...override("stock.view"),
            startsAt: "2026-12-01T00:00:00Z",
            endsAt: "2026-12-02T00:00:00Z",
          },
        ],
        {},
        worker,
        now,
      ).label,
    ).toBe("Scheduled");
    expect(
      permissionGroupState("Stock", [override("stock.create")], {}, worker, now)
        .label,
    ).toBe("Blocked");
  });
  it("does not delete other section grants when their stock prerequisite is disabled", () => {
    const draft = setPermissionGroup(
      "Bookings and Rentals",
      true,
      [],
      {},
      worker,
    );
    const result = setPermissionGroup("Stock", false, draft, {}, worker);
    expect(result.find((o) => o.key === "bookings.items")?.mode).toBe("on");
    expect(
      permissionGroupState("Bookings and Rentals", result, {}, worker, now)
        .allOn,
    ).toBe(false);
    expect(validateOverrides(result, {}, worker)).toEqual([]);
  });
  it("never enables ineligible permissions for any supported staff type", () => {
    for (const user of [
      worker,
      { role: "worker", workerType: "temporary" },
      { role: "manager", workerType: null },
    ] as const)
      for (const group of new Set(permissionRegistry.map((p) => p.group))) {
        const result = setPermissionGroup(group, true, [], {}, user);
        expect(
          validateOverrides(result, {}, user),
          `${user.role}/${user.workerType}/${group}`,
        ).toEqual([]);
      }
    const temp = { role: "worker", workerType: "temporary" } as const;
    expect(setPermissionGroup("Cash and Expenses", true, [], {}, temp)).toEqual(
      [],
    );
    expect(
      permissionGroupState("Cash and Expenses", [], {}, temp, now),
    ).toMatchObject({ total: 0, allOn: false, label: "Unavailable" });
  });
});
