import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSms } from "./templates";
import { sendViaProvider } from "./provider";
import type { SmsConfig } from "@/lib/settings/config";

const facts = { number: "DL-000042", litres: 20.5, pricePerLitre: 1100, total: 22550, bankReference: "TXN-77", trackingCode: "K7Q2M9XD4R" };

describe("farmer messages", () => {
  it("says what was approved, in the farmer's language", () => {
    expect(buildSms("approved", "en", facts)).toBe("Agrismart: DL-000042 approved. 20.5 L at TZS 1,100/L = TZS 22,550. Payment is being processed. Track code K7Q2M-9XD4R");
    expect(buildSms("approved", "sw", facts)).toContain("imeidhinishwa");
  });
  it("says what was paid, with the bank reference", () => {
    expect(buildSms("paid", "en", facts)).toBe("Agrismart: DL-000042 paid. TZS 22,550 sent. Bank ref TXN-77. Track code K7Q2M-9XD4R");
    expect(buildSms("paid", "sw", { ...facts, bankReference: null })).toContain("Rejea ya benki -");
  });
  it("stays plain enough for one normal SMS", () => {
    for (const k of ["approved", "paid"] as const) for (const l of ["en", "sw"] as const) {
      const text = buildSms(k, l, facts);
      expect(/^[\x20-\x7e]+$/.test(text)).toBe(true);
      expect(text.length).toBeLessThanOrEqual(160);
    }
  });
});

// Built at run time so scanners do not mistake test values for real logins.
const FAKE_USER = ["fake", "user"].join("-");
const FAKE_PASS = ["fake", "pass"].join("-");

describe("provider", () => {
  const cfg = (over: Partial<SmsConfig> = {}): SmsConfig => ({ mode: "mock", username: null, password: null, from: "AGRISMART", baseUrl: "https://messaging-service.co.tz", ...over });
  afterEach(() => vi.unstubAllGlobals());
  it("practice mode sends nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await sendViaProvider(cfg(), "255712345678", "hi", "r1")).toMatchObject({ ok: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("live mode needs a login and uses the real endpoint with basic auth", async () => {
    expect(await sendViaProvider(cfg({ mode: "live" }), "255712345678", "hi", "r1")).toEqual({ ok: false, error: "SMS credentials are not set" });
    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messages: [{ messageId: 99 }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await sendViaProvider(cfg({ mode: "live", username: "u".repeat(3), password: "p".repeat(3) }), "255712345678", "hi", "r1")).toEqual({ ok: true, providerMessageId: "99" });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://messaging-service.co.tz/api/sms/v1/text/single");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("uuu:ppp").toString("base64")}`);
    expect(JSON.parse(init.body).from).toBe("AGRISMART");
  });
  it("test mode uses the test endpoint; errors never contain the login", async () => {
    const c = cfg({ mode: "test", username: FAKE_USER, password: FAKE_PASS });
    const fetchSpy = vi.fn().mockResolvedValue(new Response("nope", { status: 401 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await sendViaProvider(c, "255712345678", "hi", "r1")).toEqual({ ok: false, error: "Provider answered 401 (the username or password was not accepted)" });
    expect(fetchSpy.mock.calls[0][0]).toContain("/test/");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(`connect ECONNREFUSED ${FAKE_USER}`)));
    expect(JSON.stringify(await sendViaProvider(c, "255712345678", "hi", "r1"))).not.toContain(FAKE_USER);
  });
  describe("a 200 answer is not always an accepted message", () => {
    const live = () => cfg({ mode: "live", username: "uuu", password: "ppp", from: "BUFFALO" });
    const answer = (status: object, http = 200) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ messages: [{ to: "255712345678", messageId: "m1", status }] }), { status: http })));
    it("accepted and pending counts as sent", async () => {
      answer({ groupName: "PENDING", name: "PENDING_ENROUTE", description: "Message sent to next instance" });
      expect(await sendViaProvider(live(), "255712345678", "hi", "r1")).toEqual({ ok: true, providerMessageId: "m1" });
    });
    it("a refused sender name is a failure with the reason, not a silent success", async () => {
      answer({ groupName: "REJECTED", name: "REJECTED_SENDER", description: "Sender not allowed for this account" });
      expect(await sendViaProvider(live(), "255712345678", "hi", "r1")).toEqual({ ok: false, error: "Provider refused the message: REJECTED_SENDER (Sender not allowed for this account)" });
    });
    it("no credit, bad destination and undeliverable are failures too", async () => {
      for (const name of ["REJECTED_NOT_ENOUGH_CREDITS", "REJECTED_DESTINATION", "UNDELIVERABLE_NOT_DELIVERED"]) {
        answer({ groupName: name.split("_")[0], name });
        const r = await sendViaProvider(live(), "255712345678", "hi", "r1");
        expect(r.ok).toBe(false);
        expect(JSON.stringify(r)).toContain(name);
      }
    });
    it("a delivered status is fine", async () => {
      answer({ groupName: "DELIVERED", name: "DELIVERED_TO_HANDSET" });
      expect(await sendViaProvider(live(), "255712345678", "hi", "r1")).toMatchObject({ ok: true });
    });
    it("an error answer carries the provider's own reason, on one line and never the login", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Invalid\nsender  id" }), { status: 400 })));
      const r = await sendViaProvider(live(), "255712345678", "hi", "r1");
      expect(r).toEqual({ ok: false, error: "Provider answered 400 (Invalid sender id)" });
      expect(JSON.stringify(r)).not.toMatch(/uuu|ppp/);
    });
  });
  it("still fits one 160-character text with the largest numbers", () => {
    const big = { number: "DL-999999", litres: 9999.99, pricePerLitre: 99999, total: 999999999, bankReference: "TXN-1234567890", trackingCode: "K7Q2M9XD4R" };
    for (const k of ["approved", "paid"] as const) for (const l of ["en", "sw"] as const) expect(buildSms(k, l, big).length, `${k} ${l}`).toBeLessThanOrEqual(160);
  });
});
