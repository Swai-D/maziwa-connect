import { describe, expect, it } from "vitest";
import { guardChange, validatePassword, validateUser } from "./rules";

const base = { name: "Neema Joseph", email: "Neema@Example.com ", role: "OPERATOR", centerId: "c1", locale: "sw" };

describe("user input", () => {
  it("cleans the email and keeps the centre for centre roles", () => {
    expect(validateUser(base, true)).toEqual({ ok: true, value: { name: "Neema Joseph", email: "neema@example.com", role: "OPERATOR", centerId: "c1", locale: "sw" } });
  });
  it("needs a centre for managers and operators, and drops it for others", () => {
    expect(validateUser({ ...base, centerId: "" }, true)).toMatchObject({ ok: false, error: "settings.users.err.center" });
    expect(validateUser({ ...base, role: "BANK_OFFICER" }, true)).toMatchObject({ ok: true, value: { centerId: null } });
  });
  it("rejects bad names, emails, roles and languages", () => {
    expect(validateUser({ ...base, name: "A" }, true)).toMatchObject({ ok: false, error: "settings.users.err.name" });
    expect(validateUser({ ...base, email: "nope" }, true)).toMatchObject({ ok: false, error: "settings.users.err.email" });
    expect(validateUser({ ...base, role: "ROOT" }, true)).toMatchObject({ ok: false, error: "settings.users.err.role" });
    expect(validateUser({ ...base, locale: "fr" }, true)).toMatchObject({ ok: false, error: "settings.users.err.locale" });
  });
  it("does not ask for an email when editing", () => {
    expect(validateUser({ ...base, email: undefined }, false)).toMatchObject({ ok: true });
  });
  it("needs a password of at least 10 characters", () => {
    expect(validatePassword("short")).toBe("settings.users.err.password");
    expect(validatePassword("x".repeat(12))).toBeNull();
  });
});

describe("not locking everyone out", () => {
  const a = { actorId: "me", targetId: "other", targetRole: "ADMIN" as const, targetActive: true, newRole: "ADMIN" as const, newActive: true, activeAdmins: 2 };
  it("allows ordinary changes", () => {
    expect(guardChange(a)).toBeNull();
    expect(guardChange({ ...a, newActive: false })).toBeNull();
  });
  it("stops you stopping or demoting yourself", () => {
    expect(guardChange({ ...a, targetId: "me", newActive: false })).toBe("settings.users.err.self");
    expect(guardChange({ ...a, targetId: "me", newRole: "OPERATOR" })).toBe("settings.users.err.self");
    expect(guardChange({ ...a, targetId: "me" })).toBeNull(); // editing your own name or language is fine
  });
  it("keeps at least one active administrator", () => {
    expect(guardChange({ ...a, activeAdmins: 1, newActive: false })).toBe("settings.users.err.lastAdmin");
    expect(guardChange({ ...a, activeAdmins: 1, newRole: "CENTER_MANAGER" })).toBe("settings.users.err.lastAdmin");
    expect(guardChange({ ...a, targetRole: "OPERATOR", activeAdmins: 1, newActive: false })).toBeNull();
  });
});

describe("platform role", () => {
  it("a shop can never hand out PLATFORM_ADMIN", () => {
    const r = validateUser({ name: "Mallory", email: "m@example.com", role: "PLATFORM_ADMIN", centerId: null, locale: null }, true);
    expect(r).toEqual({ ok: false, error: "settings.users.err.role" });
  });
});
