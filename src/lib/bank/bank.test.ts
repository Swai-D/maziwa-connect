import { describe, expect, it } from "vitest";
import { canTransition } from "@/lib/deliveries/state";
import { generateApiKey, hashApiKey, bearerToken } from "./keys";
import { BANK_ACTIONS, IDEMPOTENCY_KEY, isBankAction, parseActionBody, requestHash } from "./payment-state";
import { sign, verify, webhookUrlOk } from "./webhook";

describe("api keys", () => {
  it("makes unique keys and only the hash is derivable", () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.key).toMatch(/^mzw_[A-Za-z0-9_-]{43}$/);
    expect(a.key).not.toBe(b.key);
    expect(hashApiKey(a.key)).toBe(a.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.key);
  });
  it("reads only a well-formed Bearer header", () => {
    const { key } = generateApiKey();
    expect(bearerToken(`Bearer ${key}`)).toBe(key);
    expect(bearerToken(`bearer ${key}`)).toBe(key);
    for (const bad of [null, undefined, "", key, `Basic ${key}`, "Bearer short", "Bearer other_prefix_aaaaaaaaaaaaaaaaaaaa", `Bearer ${key} extra`]) {
      expect(bearerToken(bad as string | null | undefined), String(bad)).toBeNull();
    }
  });
});

describe("webhook signature", () => {
  const secret = "whsec_test_secret";
  const body = '{"event":"payment_request.created","id":"p1"}';
  const now = 1_800_000_000_000;
  const header = sign(secret, now / 1000, body);

  it("verifies what we sign", () => {
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verify(secret, header, body, now)).toBe(true);
  });
  it("rejects a changed body, wrong secret, old timestamp and junk", () => {
    expect(verify(secret, header, body + " ", now)).toBe(false);
    expect(verify("other", header, body, now)).toBe(false);
    expect(verify(secret, header, body, now + 6 * 60 * 1000)).toBe(false);
    expect(verify(secret, "garbage", body, now)).toBe(false);
  });
  it("accepts https, and http only to localhost outside production", () => {
    expect(webhookUrlOk("https://bank.example.co.tz/hooks", true)).toBe(true);
    expect(webhookUrlOk("http://bank.example.co.tz/hooks", true)).toBe(false);
    expect(webhookUrlOk("http://localhost:4000/hook", false)).toBe(true);
    expect(webhookUrlOk("http://localhost:4000/hook", true)).toBe(false);
    expect(webhookUrlOk("https://user:pw@bank.example/hook", true)).toBe(false);
    expect(webhookUrlOk("ftp://x", false)).toBe(false);
    expect(webhookUrlOk("not a url", false)).toBe(false);
  });
  it("in production refuses addresses and names that point inside a network", () => {
    for (const u of ["https://localhost/hook", "https://127.0.0.1/hook", "https://10.0.0.5/hook", "https://192.168.1.10:8443/hook", "https://169.254.169.254/latest", "https://[::1]/hook", "https://[fd00::1]/hook", "https://db/hook", "https://api.internal/hook", "https://printer.local/hook"]) {
      expect(webhookUrlOk(u, true), u).toBe(false);
    }
    expect(webhookUrlOk("https://hooks.bank.co.tz/payments", true)).toBe(true);
    expect(webhookUrlOk("https://41.59.10.20/hook", true)).toBe(true);
    expect(webhookUrlOk("https://10.0.0.5/hook", false)).toBe(true); // development: the address check at send time still applies
  });
});

describe("bank actions", () => {
  it("every bank action moves the delivery in a way the delivery rules allow, for the bank", () => {
    for (const [name, a] of Object.entries(BANK_ACTIONS)) {
      for (const from of a.deliveryFrom) expect(canTransition(from, a.deliveryTo, "bank"), `${name}: ${from} -> ${a.deliveryTo}`).toBe(true);
    }
  });
  it("knows its own actions only", () => {
    expect(isBankAction("approve")).toBe(true);
    expect(isBankAction("toString")).toBe(false);
    expect(isBankAction("delete")).toBe(false);
  });
  it("checks request bodies", () => {
    expect(parseActionBody("approve", {})).toEqual({ ok: true, reason: undefined, reference: undefined });
    expect(parseActionBody("reject", { reason: "  Account closed " })).toMatchObject({ ok: true, reason: "Account closed" });
    expect(parseActionBody("reject", {})).toMatchObject({ ok: false });
    expect(parseActionBody("reject", { reason: "no" })).toMatchObject({ ok: false });
    expect(parseActionBody("paid", { reference: "TXN-2026/11.29" })).toMatchObject({ ok: true, reference: "TXN-2026/11.29" });
    expect(parseActionBody("paid", { reference: "has spaces" })).toMatchObject({ ok: false });
    expect(parseActionBody("fail", { reason: 5 })).toMatchObject({ ok: false });
  });
  it("fingerprints a request the same way whatever the key order", () => {
    expect(requestHash("paid", "p1", { reference: "A1", extra: 1 })).toBe(requestHash("paid", "p1", { extra: 1, reference: "A1" }));
    expect(requestHash("paid", "p1", { reference: "A1" })).not.toBe(requestHash("paid", "p1", { reference: "A2" }));
    expect(requestHash("paid", "p1", {})).not.toBe(requestHash("approve", "p1", {}));
    expect(requestHash("paid", "p1", {})).not.toBe(requestHash("paid", "p2", {}));
  });
  it("accepts sensible idempotency keys only", () => {
    expect(IDEMPOTENCY_KEY.test("mock-approve-clx123")).toBe(true);
    for (const bad of ["short", "has space here", "x".repeat(65), "bad/char/12345"]) expect(IDEMPOTENCY_KEY.test(bad), bad).toBe(false);
  });
});
