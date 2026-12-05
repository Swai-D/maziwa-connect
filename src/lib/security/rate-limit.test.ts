import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { checkLimit, clearFailures, forIp, memoryStore, POLICIES, recordFailure, worstLimit, type Store } from "./rate-limit";

const T0 = 1_000_000;

describe("failed-attempt limiter", () => {
  it("blocks after the maximum and recovers when the window ends", async () => {
    const s = memoryStore();
    const p = POLICIES.trackOrder;
    for (let i = 0; i < p.max; i++) {
      expect(await checkLimit("k", p, s, T0)).toBe("ok");
      await recordFailure("k", p, s, T0);
    }
    expect(await checkLimit("k", p, s, T0)).toBe("limited");
    expect(await checkLimit("k", p, s, T0 + p.windowMs + 1)).toBe("ok");
  });

  it("keeps keys apart and lets a success clear one", async () => {
    const s = memoryStore();
    const p = { max: 2, windowMs: 1000 };
    await recordFailure("a", p, s, T0);
    await recordFailure("a", p, s, T0);
    expect(await checkLimit("a", p, s, T0)).toBe("limited");
    expect(await checkLimit("b", p, s, T0)).toBe("ok");
    await clearFailures("a", s);
    expect(await checkLimit("a", p, s, T0)).toBe("ok");
  });

  it("starts a fresh window after the old one ended", async () => {
    const s = memoryStore();
    const p = { max: 2, windowMs: 1000 };
    await recordFailure("a", p, s, T0);
    await recordFailure("a", p, s, T0);
    await recordFailure("a", p, s, T0 + 2000);
    expect(await checkLimit("a", p, s, T0 + 2000)).toBe("ok");
  });

  it("refuses when the store cannot be read, and says so instead of pretending it is a limit", async () => {
    const broken: Store = { count: async () => { throw new Error("down"); }, add: async () => { throw new Error("down"); }, remove: async () => { throw new Error("down"); } };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await checkLimit("a", POLICIES.loginAccount, broken)).toBe("unavailable");
    await expect(recordFailure("a", POLICIES.loginAccount, broken)).resolves.toBeUndefined();
    await expect(clearFailures("a", broken)).resolves.toBeUndefined();
    quiet.mockRestore();
  });

  it("takes the worst of several checks", () => {
    expect(worstLimit(["ok", "ok"])).toBe("ok");
    expect(worstLimit(["ok", "unavailable"])).toBe("unavailable");
    expect(worstLimit(["unavailable", "limited"])).toBe("limited");
  });
});

describe("login policy: changing address no longer helps a guesser", () => {
  it("locks the account after 8 wrong passwords even when every try comes from a different address", async () => {
    const s = memoryStore();
    const acct = "login|acct|admin@shop.test";
    for (let i = 0; i < POLICIES.loginAccount.max; i++) {
      const ipKey = `login|ip|203.0.113.${i + 1}`; // a new address each time, as a forged header would give
      expect(await checkLimit(acct, POLICIES.loginAccount, s, T0)).toBe("ok");
      await recordFailure(acct, POLICIES.loginAccount, s, T0);
      await recordFailure(ipKey, POLICIES.loginIp, s, T0);
    }
    expect(await checkLimit(acct, POLICIES.loginAccount, s, T0)).toBe("limited");
  });

  it("limits one address that tries many accounts", async () => {
    const s = memoryStore();
    const ipKey = "login|ip|203.0.113.50";
    for (let i = 0; i < POLICIES.loginIp.max; i++) await recordFailure(ipKey, POLICIES.loginIp, s, T0);
    expect(await checkLimit(ipKey, POLICIES.loginIp, s, T0)).toBe("limited");
  });

  it("widens the shared bucket only when the address is unknown", () => {
    expect(forIp(POLICIES.loginIp, "203.0.113.1").max).toBe(POLICIES.loginIp.max);
    expect(forIp(POLICIES.loginIp, "unknown").max).toBe(POLICIES.loginIp.max * 10);
  });
});
