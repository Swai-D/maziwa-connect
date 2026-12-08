import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PENDING_TTL_SECONDS, RECOVERY_COUNT, formatRecoveryCode, hashRecoveryCode, mfaRequiredFor, newRecoveryCodes, normalizeRecoveryCode, readPending, signPending } from "./mfa";

describe("who must use two-step verification", () => {
  it("is admins, bank officers and platform admins by default", () => {
    for (const r of ["ADMIN", "BANK_OFFICER", "PLATFORM_ADMIN"]) expect(mfaRequiredFor(r, {}), r).toBe(true);
    for (const r of ["OPERATOR", "CENTER_MANAGER"]) expect(mfaRequiredFor(r, {}), r).toBe(false);
  });
  it("can be changed or switched off with MFA_REQUIRED_ROLES", () => {
    expect(mfaRequiredFor("OPERATOR", { MFA_REQUIRED_ROLES: "ADMIN, OPERATOR" })).toBe(true);
    expect(mfaRequiredFor("ADMIN", { MFA_REQUIRED_ROLES: "OPERATOR" })).toBe(false);
    expect(mfaRequiredFor("ADMIN", { MFA_REQUIRED_ROLES: "" })).toBe(false);
  });
});

describe("recovery codes", () => {
  it("come as eight different codes of ten clear characters", () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_COUNT);
    for (const c of codes) expect(c).toMatch(/^[2-9A-HJKMNP-TV-Z]{10}$/);
  });
  it("are typed back in any way a person might write them", () => {
    const c = "K7Q2M9XD4R";
    expect(formatRecoveryCode(c)).toBe("K7Q2M-9XD4R");
    for (const typed of ["K7Q2M-9XD4R", "k7q2m9xd4r", " k7q2m 9xd4r "]) expect(normalizeRecoveryCode(typed)).toBe(c);
    for (const bad of ["", "K7Q2M9XD4", "123456", "K7Q2M9XD4RR"]) expect(normalizeRecoveryCode(bad), bad).toBeNull();
  });
  it("are stored only as a hash that differs for each person", () => {
    const h = hashRecoveryCode("user1", "K7Q2M9XD4R");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("K7Q2M");
    expect(hashRecoveryCode("user2", "K7Q2M9XD4R")).not.toBe(h);
    expect(hashRecoveryCode("user1", "K7Q2M9XD4R")).toBe(h);
  });
});

describe("the step between password and code", () => {
  const old = process.env.AUTH_SECRET;
  beforeEach(() => { process.env.AUTH_SECRET = "s".repeat(40); });
  afterEach(() => { process.env.AUTH_SECRET = old; });

  it("carries who and which session version, and the page to return to", async () => {
    expect(await readPending(await signPending({ userId: "u1", sv: 2, next: "/farmers" }))).toEqual({ userId: "u1", sv: 2, next: "/farmers" });
    expect(await readPending(await signPending({ userId: "u1", sv: 0 }))).toEqual({ userId: "u1", sv: 0 });
  });
  it("refuses nothing, junk, tampering and other secrets", async () => {
    expect(await readPending(undefined)).toBeNull();
    expect(await readPending("not.a.token")).toBeNull();
    const good = await signPending({ userId: "u1", sv: 1 });
    expect(await readPending(good.slice(0, -2) + "xx")).toBeNull();
    const other = await new SignJWT({ purpose: "mfa", sv: 1 }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setExpirationTime("5m").sign(new TextEncoder().encode("z".repeat(40)));
    expect(await readPending(other)).toBeNull();
  });
  it("is not a session, and an expired one is refused", async () => {
    const notMfa = await new SignJWT({ purpose: "session", sv: 1 }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setExpirationTime("5m").sign(new TextEncoder().encode("s".repeat(40)));
    expect(await readPending(notMfa)).toBeNull();
    const expired = await new SignJWT({ purpose: "mfa", sv: 1 }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setIssuedAt(Math.floor(Date.now() / 1000) - 2 * PENDING_TTL_SECONDS).setExpirationTime(Math.floor(Date.now() / 1000) - PENDING_TTL_SECONDS).sign(new TextEncoder().encode("s".repeat(40)));
    expect(await readPending(expired)).toBeNull();
  });
});
