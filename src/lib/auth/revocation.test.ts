import { describe, expect, it } from "vitest";
import { sessionProblem, type AccountNow } from "./revocation";

const account = (over: Partial<AccountNow> = {}): AccountNow => ({ active: true, role: "OPERATOR", organizationId: "org1", sessionVersion: 3, mustChangePassword: false, ...over });
const cookie = { role: "OPERATOR", organizationId: "org1", sv: 3 };

describe("sessionProblem", () => {
  it("accepts a cookie that matches the account", () => {
    expect(sessionProblem(cookie, account())).toBeNull();
  });
  it("refuses when the account is gone, stopped, or changed role or shop", () => {
    expect(sessionProblem(cookie, null)).toBe("gone");
    expect(sessionProblem(cookie, account({ active: false }))).toBe("inactive");
    expect(sessionProblem(cookie, account({ role: "ADMIN" }))).toBe("changed");
    expect(sessionProblem(cookie, account({ organizationId: "org2" }))).toBe("changed");
  });
  it("refuses a cookie made before the user signed out other devices or changed the password", () => {
    expect(sessionProblem({ ...cookie, sv: 2 }, account({ sessionVersion: 3 }))).toBe("revoked");
    expect(sessionProblem({ ...cookie, sv: 3 }, account({ sessionVersion: 4 }))).toBe("revoked");
  });
  it("treats a cookie from before session versions existed as version 0", () => {
    expect(sessionProblem({ role: "OPERATOR", organizationId: "org1" }, account({ sessionVersion: 0 }))).toBeNull();
    expect(sessionProblem({ role: "OPERATOR", organizationId: "org1" }, account({ sessionVersion: 1 }))).toBe("revoked");
  });
  it("never accepts a version from the future", () => {
    expect(sessionProblem({ ...cookie, sv: 9 }, account({ sessionVersion: 3 }))).toBe("revoked");
  });
});
