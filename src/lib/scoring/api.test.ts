import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  farmerFindMany: vi.fn(),
  farmerFindFirst: vi.fn(),
  deliveryFindMany: vi.fn(),
  deliveryGroupBy: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    farmer: { findMany: m.farmerFindMany, findFirst: m.farmerFindFirst },
    delivery: { findMany: m.deliveryFindMany, groupBy: m.deliveryGroupBy },
    $transaction: async (fn: (tx: object) => unknown) => fn({}),
  },
}));
vi.mock("@/lib/audit", () => ({ recordAudit: m.audit }));
vi.mock("@/lib/bank/service", () => ({
  apiError: (status: number, code: string, message: string) => ({ status, body: { error: { code, message } }, note: code }),
}));

import { getCreditProfile, listCreditProfiles } from "./api";

const client = { id: "bank_1", organizationId: "org_1", name: "Test Bank" };
const body = (r: { body: unknown }) => r.body as Record<string, any>;

beforeEach(() => {
  vi.clearAllMocks();
  m.deliveryFindMany.mockResolvedValue([]);
  m.deliveryGroupBy.mockResolvedValue([]);
});

describe("credit-profile list", () => {
  it("only reads farmers of the bank's organisation who gave the credit-profile consent", async () => {
    m.farmerFindMany.mockResolvedValue([]);
    await listCreditProfiles(client, {});
    const where = m.farmerFindMany.mock.calls[0][0].where;
    expect(where).toEqual({ organizationId: "org_1", creditConsentAt: { not: null } });
  });

  it("rejects a bad limit before touching the database", async () => {
    for (const limit of ["0", "51", "abc", "2.5"]) {
      const r = await listCreditProfiles(client, { limit });
      expect(r.status).toBe(400);
    }
    expect(m.farmerFindMany).not.toHaveBeenCalled();
  });

  it("pages with a cursor and never exposes phone or payout details", async () => {
    m.farmerFindMany.mockResolvedValue([
      { id: "a", code: "FM-0001", fullName: "Asha" },
      { id: "b", code: "FM-0002", fullName: "Juma" },
      { id: "c", code: "FM-0003", fullName: "Neema" },
    ]);
    const r = await listCreditProfiles(client, { limit: "2" });
    expect(r.status).toBe(200);
    const b = body(r);
    expect(b.data).toHaveLength(2);
    expect(b.next_cursor).toBe("b");
    expect(Object.keys(b.data[0]).sort()).toEqual(["as_of", "band", "concerns", "confidence", "deliveries", "farmer_code", "history_months", "name", "score", "status"]);
    expect(b.data[0].status).toBe("NO_DATA");
  });
});

describe("credit-profile detail", () => {
  it("treats a farmer without consent exactly like a farmer that does not exist", async () => {
    m.farmerFindFirst.mockResolvedValue(null);
    const r = await getCreditProfile(client, "FM-0001", {});
    expect(r.status).toBe(404);
    expect(m.farmerFindFirst.mock.calls[0][0].where).toEqual({ organizationId: "org_1", code: "FM-0001", creditConsentAt: { not: null } });
    expect(m.audit).not.toHaveBeenCalled();
  });

  it("rejects odd codes without a database query", async () => {
    for (const code of ["", "a b", "x".repeat(41), "../etc"]) expect((await getCreditProfile(client, code, {})).status).toBe(404);
    expect(m.farmerFindFirst).not.toHaveBeenCalled();
  });

  it("needs both loan parameters, or neither, and sensible values", async () => {
    for (const q of [{ loanAmount: "100000" }, { termMonths: "12" }, { loanAmount: "-5", termMonths: "12" }, { loanAmount: "100000", termMonths: "0" }, { loanAmount: "100000", termMonths: "1.5" }, { loanAmount: "abc", termMonths: "12" }, { loanAmount: "100000", termMonths: "121" }]) {
      const r = await getCreditProfile(client, "FM-0001", q);
      expect(r.status, JSON.stringify(q)).toBe(400);
    }
    expect(m.farmerFindFirst).not.toHaveBeenCalled();
  });

  it("returns the profile, records who looked, and includes the disclaimer", async () => {
    m.farmerFindFirst.mockResolvedValue({ id: "f1", code: "FM-0001", fullName: "Asha", creditConsentAt: new Date("2026-11-01T10:00:00Z") });
    const r = await getCreditProfile(client, "FM-0001", { loanAmount: "600000", termMonths: "12" });
    expect(r.status).toBe(200);
    const b = body(r);
    expect(b.farmer_code).toBe("FM-0001");
    expect(b.consent_given_at).toBe("2026-11-01T10:00:00.000Z");
    expect(b.disclaimer).toMatch(/not a prediction of repayment/);
    expect(b.loan_check).toMatchObject({ assessable: false, reason: "NEEDS_HISTORY" });
    expect(m.audit).toHaveBeenCalledTimes(1);
    expect(m.audit.mock.calls[0][1]).toMatchObject({ organizationId: "org_1", actorId: "bank:bank_1", action: "CREDIT_PROFILE_READ", entity: "Farmer", entityId: "f1" });
  });
});
