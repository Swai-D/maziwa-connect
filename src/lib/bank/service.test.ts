import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

type Row = Record<string, any>;

// A small in-memory stand-in for the database: just what the bank code uses, including rollback on error
// and "duplicate key" errors, so the money-moving logic is tested for real.
const h = vi.hoisted(() => {
  const state: Record<string, Row[]> = { paymentRequest: [], delivery: [], farmer: [], deliveryEvent: [], auditLog: [], smsMessage: [], idempotencyKey: [], bankClient: [] };
  let seq = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const match = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (v === undefined) return true;
      if (k === "delivery") return Object.entries(v as Row).every(([dk, dv]) => state.delivery.find((d) => d.id === row.deliveryId)?.[dk] === dv);
      if (k === "bankClientId_key") return row.bankClientId === (v as Row).bankClientId && row.key === (v as Row).key;
      if (v && typeof v === "object" && !(v instanceof Date) && "in" in (v as Row)) return (v as { in: unknown[] }).in.includes(row[k]);
      return row[k] === v;
    });
  const withJoins = (table: string, row: Row | undefined) => {
    if (!row) return null;
    if (table === "paymentRequest") {
      const d = state.delivery.find((x) => x.id === row.deliveryId)!;
      return { ...row, delivery: { ...d, farmer: state.farmer.find((f) => f.id === d.farmerId) } };
    }
    if (table === "delivery") return { ...row, farmer: state.farmer.find((f) => f.id === row.farmerId) };
    return { ...row };
  };
  const table = (name: string, unique: string[][] = []) => ({
    findFirst: async ({ where }: Row) => withJoins(name, state[name].find((r) => match(r, where))),
    findUnique: async ({ where }: Row) => withJoins(name, state[name].find((r) => match(r, where))),
    findMany: async ({ where, take, cursor, skip }: Row) => {
      let rows = state[name].filter((r) => match(r, where)).sort((a, b) => +a.sentAt - +b.sentAt || a.id.localeCompare(b.id));
      if (cursor) rows = rows.slice(rows.findIndex((r) => r.id === cursor.id) + (skip ?? 0));
      return rows.slice(0, take).map((r) => withJoins(name, r));
    },
    updateMany: async ({ where, data }: Row) => {
      const rows = state[name].filter((r) => match(r, where));
      for (const r of rows) for (const [k, v] of Object.entries(data)) if (v !== undefined) r[k] = v;
      return { count: rows.length };
    },
    create: async ({ data }: Row) => {
      for (const cols of unique) if (state[name].some((r) => cols.every((c) => r[c] === data[c]))) throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
      const row = { id: `${name}_${++seq}`, ...data };
      state[name].push(row);
      return { ...row };
    },
  });
  const db: Row = {
    paymentRequest: table("paymentRequest", [["deliveryId"]]),
    delivery: table("delivery"),
    deliveryEvent: table("deliveryEvent"),
    auditLog: table("auditLog"),
    idempotencyKey: table("idempotencyKey", [["bankClientId", "key"]]),
    bankClient: table("bankClient"),
    smsMessage: table("smsMessage"),
    // Postgres makes a second writer wait for the first one's row lock; running transactions one after the other
    // gives the same visible result.
    $transaction: (fn: (tx: Row) => Promise<unknown>) => {
      const run = async () => {
        const before = structuredClone(state);
        try {
          return await fn(db);
        } catch (e) {
          for (const k of Object.keys(state)) state[k] = before[k]; // roll back everything
          throw e;
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
  };
  const reset = () => {
    for (const k of Object.keys(state)) state[k] = [];
  };
  return { db, state, reset };
});

vi.mock("@/lib/db", () => ({ db: h.db }));

import { encrypt } from "@/lib/crypto";
import { dispatchPayment, retryPayment } from "./dispatch";
import { decidePayment, getPayment, listPayments, type BankClientCtx } from "./service";

const A: BankClientCtx = { id: "bankA", organizationId: "org1", name: "Bank A" };
const B: BankClientCtx = { id: "bankB", organizationId: "org2", name: "Bank B" };
const key = (s: string) => `test-key-${s}-12345`;
const S = h.state;

function seed(opts: { paymentStatus?: string; deliveryStatus?: string } = {}) {
  S.farmer.push({ id: "f1", fullName: "Asha Mwakyusa", payoutAccountEnc: encrypt("255712345678"), consentAt: new Date(), payoutChannel: "MOBILE_MONEY", phone: "255712345678", locale: "sw" });
  S.delivery.push({ id: "d1", organizationId: "org1", number: "DL-000001", status: opts.deliveryStatus ?? "SENT_TO_BANK", totalAmount: 44000, farmerId: "f1", rejectionReason: null });
  S.paymentRequest.push({ id: "p1", deliveryId: "d1", bankClientId: "bankA", amount: 44000, channel: "MOBILE_MONEY", status: opts.paymentStatus ?? "PENDING", bankReference: null, failureReason: null, sentAt: new Date(), decidedAt: null, paidAt: null });
}

beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  h.reset();
});

describe("bank decisions", () => {
  it("approve moves the payment and the delivery together and writes history", async () => {
    seed();
    const r = await decidePayment(A, "p1", "approve", {}, key("a"));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: "p1", status: "APPROVED", reference: "DL-000001", amount: "44000.00", currency: "TZS", farmer: { name: "Asha Mwakyusa", account: "255712345678" } });
    expect(S.delivery[0].status).toBe("BANK_APPROVED");
    expect(S.deliveryEvent).toHaveLength(1);
    expect(S.deliveryEvent[0]).toMatchObject({ fromStatus: "SENT_TO_BANK", toStatus: "BANK_APPROVED", actorId: "bank:bankA" });
    expect(S.auditLog[0]).toMatchObject({ action: "BANK_APPROVE", actorId: "bank:bankA", label: "DL-000001" });
  });

  it("records the signed-in bank officer as the actor for portal decisions", async () => {
    seed();
    const r = await decidePayment(A, "p1", "approve", {}, key("portal"), "officer1");
    expect(r.status).toBe(200);
    expect(S.deliveryEvent[0].actorId).toBe("officer1");
    expect(S.auditLog[0].actorId).toBe("officer1");
  });

  it("pays only after approval, records the bank reference and stops showing the account", async () => {
    seed();
    expect((await decidePayment(A, "p1", "paid", { reference: "TXN-1" }, key("p0"))).status).toBe(409);
    await decidePayment(A, "p1", "approve", {}, key("a"));
    const r = await decidePayment(A, "p1", "paid", { reference: "TXN-1" }, key("p1"));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "PAID", bank_reference: "TXN-1", farmer: { account: null } });
    expect(S.delivery[0].status).toBe("PAID");
    expect(S.smsMessage).toHaveLength(1);
    expect(S.smsMessage[0]).toMatchObject({ toPhone: "255712345678", reference: "paid:d1" });
    expect(S.smsMessage[0].body).toContain("DL-000001");
    expect((await decidePayment(A, "p1", "approve", {}, key("a2"))).body).toMatchObject({ error: { code: "invalid_state", current_status: "PAID" } });
  });

  it("reject needs a reason and sends the delivery to Rejected with that reason", async () => {
    seed();
    expect((await decidePayment(A, "p1", "reject", {}, key("r0"))).status).toBe(422);
    const r = await decidePayment(A, "p1", "reject", { reason: "Account closed" }, key("r1"));
    expect(r.body).toMatchObject({ status: "REJECTED", failure_reason: "Account closed" });
    expect(S.delivery[0]).toMatchObject({ status: "REJECTED", rejectionReason: "Account closed" });
  });

  it("a retry with the same key replays the first answer and changes nothing more", async () => {
    seed();
    const first = await decidePayment(A, "p1", "approve", {}, key("same"));
    const again = await decidePayment(A, "p1", "approve", {}, key("same"));
    expect(again.replayed).toBe(true);
    expect(again.status).toBe(first.status);
    expect(again.body).toEqual(first.body);
    expect(S.deliveryEvent).toHaveLength(1);
    expect(S.auditLog).toHaveLength(1);
  });

  it("refuses the same key for a different request", async () => {
    seed();
    await decidePayment(A, "p1", "approve", {}, key("reuse"));
    const r = await decidePayment(A, "p1", "paid", { reference: "TXN-9" }, key("reuse"));
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: { code: "idempotency_key_reuse" } });
  });

  it("two identical requests at the same moment decide once, and both get the same answer", async () => {
    seed();
    const [x, y] = await Promise.all([decidePayment(A, "p1", "approve", {}, key("race")), decidePayment(A, "p1", "approve", {}, key("race"))]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect(x.body).toEqual(y.body);
    expect(S.deliveryEvent).toHaveLength(1);
  });

  it("needs a valid Idempotency-Key on every write", async () => {
    seed();
    expect((await decidePayment(A, "p1", "approve", {}, null)).body).toMatchObject({ error: { code: "idempotency_key_required" } });
    expect((await decidePayment(A, "p1", "approve", {}, "bad key!")).body).toMatchObject({ error: { code: "invalid_idempotency_key" } });
    expect(S.paymentRequest[0].status).toBe("PENDING");
  });

  it("one bank cannot see or change another bank's requests", async () => {
    seed();
    expect((await decidePayment(B, "p1", "approve", {}, key("b"))).status).toBe(404);
    expect((await getPayment(B, "p1")).status).toBe(404);
    expect((await listPayments(B, {})).body).toMatchObject({ data: [] });
    expect(S.paymentRequest[0].status).toBe("PENDING");
  });

  it("undoes everything if the delivery is out of step with its payment request", async () => {
    seed({ deliveryStatus: "APPROVED" }); // should be SENT_TO_BANK
    const r = await decidePayment(A, "p1", "approve", {}, key("oops"));
    expect(r.status).toBe(500);
    expect(S.paymentRequest[0].status).toBe("PENDING");
    expect(S.deliveryEvent).toHaveLength(0);
    expect(S.idempotencyKey).toHaveLength(0);
  });
});

describe("listing", () => {
  it("filters by status, pages with a cursor, and rejects bad input", async () => {
    seed();
    for (let i = 2; i <= 4; i++) {
      S.delivery.push({ id: `d${i}`, organizationId: "org1", number: `DL-00000${i}`, status: "SENT_TO_BANK", totalAmount: 1000, farmerId: "f1" });
      S.paymentRequest.push({ id: `p${i}`, deliveryId: `d${i}`, bankClientId: "bankA", amount: 1000, channel: "MOBILE_MONEY", status: i === 4 ? "PAID" : "PENDING", sentAt: new Date(Date.now() + i), decidedAt: null, paidAt: null, bankReference: null, failureReason: null });
    }
    const pending = (await listPayments(A, { status: "PENDING" })).body as { data: { id: string }[] };
    expect(pending.data.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    const page1 = (await listPayments(A, { limit: "2" })).body as { data: { id: string }[]; next_cursor: string | null };
    expect(page1.data).toHaveLength(2);
    expect(page1.next_cursor).toBe("p2");
    const page2 = (await listPayments(A, { limit: "2", cursor: page1.next_cursor })).body as { data: { id: string }[]; next_cursor: string | null };
    expect(page2.data.map((p) => p.id)).toEqual(["p3", "p4"]);
    expect(page2.next_cursor).toBeNull();
    expect((await listPayments(A, { status: "NOPE" })).status).toBe(400);
    expect((await listPayments(A, { limit: "1000" })).status).toBe(400);
  });
});

describe("sending to the bank", () => {
  const args = { organizationId: "org1", actorId: "mgr1", deliveryId: "d1" };
  const setup = (over: Partial<Row> = {}, farmer: Partial<Row> = {}) => {
    S.farmer.push({ id: "f1", fullName: "Asha", payoutAccountEnc: encrypt("255712345678"), consentAt: new Date(), payoutChannel: "MOBILE_MONEY", ...farmer });
    S.delivery.push({ id: "d1", organizationId: "org1", number: "DL-000001", status: "APPROVED", totalAmount: 44000, farmerId: "f1", ...over });
    S.bankClient.push({ id: "bankA", organizationId: "org1", active: true, createdAt: new Date() });
  };

  it("creates the request and moves the delivery to Sent to bank", async () => {
    setup();
    const out = await dispatchPayment(h.db as never, args);
    expect(out).toMatchObject({ ok: true, clientId: "bankA" });
    expect(S.paymentRequest[0]).toMatchObject({ deliveryId: "d1", bankClientId: "bankA", amount: 44000, channel: "MOBILE_MONEY" });
    expect(S.delivery[0].status).toBe("SENT_TO_BANK");
    expect(S.auditLog[0].action).toBe("SEND_TO_BANK");
  });

  it("holds the delivery, and says why, when it cannot be sent", async () => {
    setup({}, { consentAt: null });
    expect(await dispatchPayment(h.db as never, args)).toEqual({ ok: false, hold: "noConsent" });
    h.reset();
    setup({}, { payoutAccountEnc: null });
    expect(await dispatchPayment(h.db as never, args)).toEqual({ ok: false, hold: "noAccount" });
    h.reset();
    setup();
    S.bankClient.length = 0;
    expect(await dispatchPayment(h.db as never, args)).toEqual({ ok: false, hold: "noBank" });
    h.reset();
    setup({ status: "PENDING_APPROVAL" });
    expect(await dispatchPayment(h.db as never, args)).toEqual({ ok: false, hold: "state" });
    expect(S.paymentRequest).toHaveLength(0);
  });

  it("never sends the same delivery twice", async () => {
    setup();
    await dispatchPayment(h.db as never, args);
    S.delivery[0].status = "APPROVED"; // even if something put it back
    expect(await dispatchPayment(h.db as never, args)).toEqual({ ok: false, hold: "state" });
    expect(S.paymentRequest).toHaveLength(1);
  });

  it("puts a failed payment back with the bank as the same request", async () => {
    setup({ status: "FAILED" });
    S.paymentRequest.push({ id: "p1", deliveryId: "d1", bankClientId: "bankA", amount: 44000, channel: "MOBILE_MONEY", status: "FAILED", failureReason: "No funds", sentAt: new Date(0), decidedAt: new Date(), paidAt: null, bankReference: null });
    const out = await retryPayment(h.db as never, args);
    expect(out).toMatchObject({ ok: true, paymentId: "p1" });
    expect(S.paymentRequest[0]).toMatchObject({ status: "PENDING", failureReason: null });
    expect(S.delivery[0].status).toBe("SENT_TO_BANK");
    S.delivery[0].status = "PAID";
    expect(await retryPayment(h.db as never, args)).toEqual({ ok: false, hold: "state" });
  });
});
