import { describe, expect, it } from "vitest";
import { roomFor, usageFor } from "./limit-check";

function client(o: { plan?: { maxUsers: number | null; maxFarmers: number | null } | null; org?: { limitUsers: number | null; limitFarmers: number | null }; users: number; farmers: number }) {
  return {
    organization: { findFirst: async () => ({ plan: "standard", limitUsers: null, limitFarmers: null, ...o.org }) },
    subscriptionPlan: { findUnique: async () => (o.plan === undefined ? { maxUsers: 3, maxFarmers: 5 } : o.plan) },
    user: { count: async () => o.users },
    farmer: { count: async () => o.farmers },
  } as never;
}

describe("plan limits", () => {
  it("allows adding while under the limit and refuses at it", async () => {
    expect(await roomFor(client({ users: 2, farmers: 0 }), "o1", "users")).toBeNull();
    expect(await roomFor(client({ users: 3, farmers: 0 }), "o1", "users")).toBe("limits.users");
    expect(await roomFor(client({ users: 0, farmers: 5 }), "o1", "farmers")).toBe("limits.farmers");
  });
  it("a shop's own limit replaces the plan's", async () => {
    expect(await roomFor(client({ users: 3, farmers: 0, org: { limitUsers: 10, limitFarmers: null } }), "o1", "users")).toBeNull();
    expect(await roomFor(client({ users: 3, farmers: 0, org: { limitUsers: 2, limitFarmers: null } }), "o1", "users")).toBe("limits.users");
  });
  it("no plan row or a null limit means unlimited", async () => {
    expect(await roomFor(client({ users: 999, farmers: 999, plan: null }), "o1", "farmers")).toBeNull();
    expect((await usageFor(client({ users: 1, farmers: 1, plan: { maxUsers: null, maxFarmers: null } }), "o1")).limits).toEqual({ users: null, farmers: null });
  });
});
