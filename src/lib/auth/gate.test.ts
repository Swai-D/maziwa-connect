import { describe, expect, it } from "vitest";
import { gateFor, PAGE_OPTIONS, PASSWORD_PAGE, SECURITY_PAGE, type Gate } from "./gate";

const ROLES = ["ADMIN", "BANK_OFFICER", "PLATFORM_ADMIN", "CENTER_MANAGER", "OPERATOR"];
const ENV = { MFA_REQUIRED_ROLES: "ADMIN,BANK_OFFICER,PLATFORM_ADMIN" };

/** Follow the redirects from an ordinary page. Returns the pages visited, or throws on a loop. */
function walk(g: Gate): string[] {
  const seen: string[] = [];
  let here: string | null = gateFor(g, {}, ENV);
  while (here) {
    if (seen.includes(here)) throw new Error(`loop: ${[...seen, here].join(" -> ")}`);
    seen.push(here);
    here = gateFor(g, PAGE_OPTIONS[here], ENV);
  }
  return seen;
}

describe("gateFor", () => {
  it("lets an ordinary signed-in person through", () => {
    expect(gateFor({ role: "OPERATOR", mustChangePassword: false, totpEnabledAt: null }, {}, ENV)).toBeNull();
    expect(gateFor({ role: "ADMIN", mustChangePassword: false, totpEnabledAt: new Date() }, {}, ENV)).toBeNull();
  });
  it("sends a temporary password to the password page first, then the required step", () => {
    expect(gateFor({ role: "ADMIN", mustChangePassword: true, totpEnabledAt: null }, {}, ENV)).toBe(PASSWORD_PAGE);
    expect(gateFor({ role: "ADMIN", mustChangePassword: false, totpEnabledAt: null }, {}, ENV)).toBe(SECURITY_PAGE);
    expect(gateFor({ role: "OPERATOR", mustChangePassword: true, totpEnabledAt: null }, {}, ENV)).toBe(PASSWORD_PAGE);
  });
  it("never sends anyone round in a circle, for any role and any state", () => {
    for (const role of ROLES) for (const mustChangePassword of [true, false]) for (const enabled of [true, false]) {
      const path = walk({ role, mustChangePassword, totpEnabledAt: enabled ? new Date() : null });
      expect(path.length, `${role} ${mustChangePassword} ${enabled}`).toBeLessThanOrEqual(2);
    }
  });
  it("walks an admin with a temporary password through password, then set-up, in that order", () => {
    // Visiting the password page is allowed while the second step is still open (it is dealt with after the password changes).
    expect(walk({ role: "ADMIN", mustChangePassword: true, totpEnabledAt: null })).toEqual([PASSWORD_PAGE]);
    expect(walk({ role: "ADMIN", mustChangePassword: false, totpEnabledAt: null })).toEqual([SECURITY_PAGE]);
  });
  it("lets the set-up page be reached by someone whose password is already their own", () => {
    expect(gateFor({ role: "BANK_OFFICER", mustChangePassword: false, totpEnabledAt: null }, PAGE_OPTIONS[SECURITY_PAGE], ENV)).toBeNull();
  });
  it("switches the second step off when the setting is empty (demos)", () => {
    expect(gateFor({ role: "ADMIN", mustChangePassword: false, totpEnabledAt: null }, {}, { MFA_REQUIRED_ROLES: "" })).toBeNull();
  });
});
