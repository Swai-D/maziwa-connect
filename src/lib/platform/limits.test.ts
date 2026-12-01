import { describe, expect, it } from "vitest";
import { effectiveLimits, hasRoom, parseLimit } from "./limits";

describe("limits", () => {
  const plan = { maxUsers: 10, maxFarmers: 500 };
  it("follows the plan unless the shop has its own", () => {
    expect(effectiveLimits(plan, { limitUsers: null, limitFarmers: null })).toEqual({ users: 10, farmers: 500 });
    expect(effectiveLimits(plan, { limitUsers: 25, limitFarmers: null })).toEqual({ users: 25, farmers: 500 });
    expect(effectiveLimits(null, { limitUsers: null, limitFarmers: null })).toEqual({ users: null, farmers: null });
  });
  it("an override of 0 is a real limit, not 'unset'", () => {
    expect(effectiveLimits(plan, { limitUsers: 0, limitFarmers: null }).users).toBe(0);
  });
  it("has room until the limit is reached", () => {
    expect(hasRoom(null, 1_000_000)).toBe(true);
    expect(hasRoom(10, 9)).toBe(true);
    expect(hasRoom(10, 10)).toBe(false);
  });
  it("parses form fields", () => {
    expect(parseLimit("")).toBeNull();
    expect(parseLimit("12")).toBe(12);
    expect(parseLimit("-1")).toBe("bad");
    expect(parseLimit("1.5")).toBe("bad");
  });
});
