import { describe, expect, it } from "vitest";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";
import { readSession, signSession, type Session } from "./session";
import {
  NAV_ITEMS,
  ROLES,
  canAccess,
  canManageGrading,
  canManagePrices,
  homeFor,
  navFor,
  sectionForPath,
  type Role,
} from "./permissions";
import { safeNext } from "./redirect";

const SECRET = "test-secret-test-secret-test-secret";
const session: Session = {
  userId: "u1",
  organizationId: "o1",
  centerId: "c1",
  name: "Asha",
  email: "asha@agrismart.local",
  role: "OPERATOR",
};

describe("password", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash).not.toContain("correct horse");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("DUMMY_HASH is a well-formed bcrypt hash that matches nothing", async () => {
    expect(await verifyPassword("anything", DUMMY_HASH)).toBe(false);
  });
});

describe("session", () => {
  it("round-trips a signed session", async () => {
    const token = await signSession(session, SECRET);
    expect(await readSession(token, SECRET)).toEqual(session);
  });

  it("rejects a tampered token, a wrong secret and a missing token", async () => {
    const token = await signSession(session, SECRET);
    const [h, p, s] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ ...session, role: "ADMIN" }),
    ).toString("base64url");
    expect(await readSession(`${h}.${forgedPayload}.${s}`, SECRET)).toBeNull();
    expect(await readSession(token, "another-secret-another-secret-123")).toBeNull();
    expect(await readSession(undefined, SECRET)).toBeNull();
    expect(await readSession("garbage", SECRET)).toBeNull();
    expect(p).toBeTruthy();
  });

  it("keeps a valid language and drops an unknown one", async () => {
    const sw = await signSession({ ...session, locale: "sw" }, SECRET);
    expect((await readSession(sw, SECRET))?.locale).toBe("sw");
    const bad = await signSession({ ...session, locale: "xx" as never }, SECRET);
    expect((await readSession(bad, SECRET))?.locale).toBeUndefined();
  });

  it("refuses a weak secret", async () => {
    await expect(signSession(session, "change-me")).rejects.toThrow(/AUTH_SECRET/);
  });
});

describe("permissions", () => {
  it("every role has at least one section and a home page", () => {
    for (const role of ROLES) {
      expect(navFor(role).length).toBeGreaterThan(0);
      expect(homeFor(role)).toMatch(/^\//);
    }
  });

  it("separates duties between roles", () => {
    expect(canAccess("OPERATOR", "new-delivery")).toBe(true);
    expect(canAccess("OPERATOR", "approvals")).toBe(false);
    expect(canAccess("CENTER_MANAGER", "approvals")).toBe(true);
    expect(canAccess("CENTER_MANAGER", "new-delivery")).toBe(false);
    expect(canAccess("BANK_OFFICER", "farmers")).toBe(false);
    expect(canAccess("BANK_OFFICER", "payments")).toBe(true);
    expect(canAccess("ADMIN", "settings")).toBe(true);
    expect(canAccess("ADMIN", "logs")).toBe(true);
    for (const role of ["OPERATOR", "CENTER_MANAGER", "BANK_OFFICER"] as Role[]) expect(canAccess(role, "logs")).toBe(false);
    for (const role of ["OPERATOR", "CENTER_MANAGER", "BANK_OFFICER"] as Role[]) {
      expect(canAccess(role, "settings")).toBe(false);
    }
  });

  it("maps paths to sections", () => {
    expect(sectionForPath("/approvals")).toBe("approvals");
    expect(sectionForPath("/farmers/abc")).toBe("farmers");
    expect(sectionForPath("/login")).toBeNull();
    expect(NAV_ITEMS.every((i) => sectionForPath(i.href) === i.section)).toBe(true);
  });

  it("lets only administrators and center managers change prices and grading", () => {
    for (const role of ["ADMIN", "CENTER_MANAGER"] as Role[]) {
      expect(canManagePrices(role)).toBe(true);
      expect(canManageGrading(role)).toBe(true);
    }
    for (const role of ["OPERATOR", "BANK_OFFICER"] as Role[]) {
      expect(canManagePrices(role)).toBe(false);
      expect(canManageGrading(role)).toBe(false);
    }
  });
});

describe("safeNext", () => {
  it("allows in-app paths the role may open", () => {
    expect(safeNext("/farmers", "OPERATOR")).toBe("/farmers");
    expect(safeNext("/farmers/abc", "OPERATOR")).toBe("/farmers/abc");
  });
  it("rejects other roles' pages, outside links and junk", () => {
    expect(safeNext("/approvals", "OPERATOR")).toBeNull();
    expect(safeNext("//evil.com", "ADMIN")).toBeNull();
    expect(safeNext("https://evil.com", "ADMIN")).toBeNull();
    expect(safeNext("/farmers?x=<script>", "ADMIN")).toBeNull();
    expect(safeNext(undefined, "ADMIN")).toBeNull();
    expect(safeNext("/", "ADMIN")).toBeNull();
  });
});

describe("session version in the cookie", () => {
  const secret = "k".repeat(40);
  const base = { userId: "u1", organizationId: "o1", centerId: null, name: "A", email: "a@x.co", role: "OPERATOR" as const };
  it("travels in the signed cookie", async () => {
    const t = await signSession({ ...base, sv: 4 }, secret);
    expect((await readSession(t, secret))?.sv).toBe(4);
  });
  it("is simply absent in an older cookie", async () => {
    const t = await signSession(base, secret);
    expect((await readSession(t, secret))?.sv).toBeUndefined();
  });
});
