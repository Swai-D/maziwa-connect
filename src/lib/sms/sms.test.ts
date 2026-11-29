import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSms } from "./templates";
import { sendViaProvider, smsMode } from "./provider";

const facts = { number: "DL-000042", litres: 20.5, pricePerLitre: 1100, total: 22550, bankReference: "TXN-77" };

describe("farmer messages", () => {
  it("says what was approved, in the farmer's language", () => {
    expect(buildSms("approved", "en", facts)).toBe("Maziwa Connect: DL-000042 approved. 20.5 L at TZS 1,100/L = TZS 22,550. Payment is being processed.");
    expect(buildSms("approved", "sw", facts)).toContain("imeidhinishwa");
  });
  it("says what was paid, with the bank reference", () => {
    expect(buildSms("paid", "en", facts)).toBe("Maziwa Connect: DL-000042 paid. TZS 22,550 sent. Bank ref TXN-77.");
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

describe("provider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("practice mode sends nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(smsMode()).toBe("mock");
    expect(await sendViaProvider("255712345678", "hi", "r1")).toMatchObject({ ok: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("live mode needs a login and uses the real endpoint with basic auth", async () => {
    vi.stubEnv("SMS_MODE", "live");
    expect(await sendViaProvider("255712345678", "hi", "r1")).toEqual({ ok: false, error: "SMS credentials are not set" });
    vi.stubEnv("SMS_USERNAME", "u");
    vi.stubEnv("SMS_PASSWORD", "p");
    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messages: [{ messageId: 99 }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await sendViaProvider("255712345678", "hi", "r1")).toEqual({ ok: true, providerMessageId: "99" });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://messaging-service.co.tz/api/sms/v1/text/single");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("u:p").toString("base64")}`);
  });
  it("test mode uses the test endpoint; errors never contain the login", async () => {
    vi.stubEnv("SMS_MODE", "test");
    vi.stubEnv("SMS_USERNAME", "secretuser");
    vi.stubEnv("SMS_PASSWORD", "secretpass");
    const fetchSpy = vi.fn().mockResolvedValue(new Response("nope", { status: 401 }));
    vi.stubGlobal("fetch", fetchSpy);
    const r = await sendViaProvider("255712345678", "hi", "r1");
    expect(fetchSpy.mock.calls[0][0]).toContain("/test/");
    expect(r).toEqual({ ok: false, error: "Provider answered 401" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED secretuser")));
    const r2 = await sendViaProvider("255712345678", "hi", "r1");
    expect(JSON.stringify(r2)).not.toContain("secretuser");
  });
});
