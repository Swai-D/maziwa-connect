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
    expect(await sendViaProvider(c, "255712345678", "hi", "r1")).toEqual({ ok: false, error: "Provider answered 401" });
    expect(fetchSpy.mock.calls[0][0]).toContain("/test/");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(`connect ECONNREFUSED ${FAKE_USER}`)));
    expect(JSON.stringify(await sendViaProvider(c, "255712345678", "hi", "r1"))).not.toContain(FAKE_USER);
  });
  it("still fits one 160-character text with the largest numbers", () => {
    const big = { number: "DL-999999", litres: 9999.99, pricePerLitre: 99999, total: 999999999, bankReference: "TXN-1234567890", trackingCode: "K7Q2M9XD4R" };
    for (const k of ["approved", "paid"] as const) for (const l of ["en", "sw"] as const) expect(buildSms(k, l, big).length, `${k} ${l}`).toBeLessThanOrEqual(160);
  });
});
