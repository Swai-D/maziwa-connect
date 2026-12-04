import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt } from "@/lib/crypto";
import { formatPhone, maskAccount, maskPhone, normalizeTzPhone } from "@/lib/phone";
import { formatNumber } from "@/lib/sequence";
import { diffFields } from "@/lib/audit";
import { validateFarmer } from "./schema";

describe("phone", () => {
  it("accepts the ways people write a Tanzanian mobile number", () => {
    for (const raw of ["0712345678", "+255 712 345 678", "255712345678", "712-345-678", "(0712) 345678"]) {
      expect(normalizeTzPhone(raw), raw).toBe("255712345678");
    }
    expect(normalizeTzPhone("0652345678")).toBe("255652345678");
  });
  it("rejects landlines, short numbers, letters and other countries", () => {
    for (const raw of ["", "0222345678", "071234567", "07123456789", "abc", "+254712345678", "0812345678"]) {
      expect(normalizeTzPhone(raw), raw).toBeNull();
    }
  });
  it("formats and masks", () => {
    expect(formatPhone("255712345678")).toBe("+255 712 345 678");
    expect(maskAccount("0150 1234 5678")).toBe("••••5678");
    expect(maskAccount("12")).toBe("••••");
    expect(maskPhone("255712345678")).toBe("255******678");
    expect(maskPhone("12")).toBe("***");
  });
});

describe("encryption", () => {
  const key = randomBytes(32);
  it("round-trips and does not repeat itself", () => {
    const a = encrypt("0712345678", key);
    expect(a).not.toContain("0712345678");
    expect(a).not.toBe(encrypt("0712345678", key));
    expect(decrypt(a, key)).toBe("0712345678");
  });
  it("fails on tampering or the wrong key", () => {
    const a = encrypt("secret", key);
    const parts = a.split(":");
    const flipped = Buffer.from(parts[3], "base64");
    flipped[0] ^= 1;
    expect(() => decrypt([...parts.slice(0, 3), flipped.toString("base64")].join(":"), key)).toThrow();
    expect(() => decrypt(a, randomBytes(32))).toThrow();
    expect(() => decrypt("garbage", key)).toThrow();
  });
  it("refuses a missing or short key", () => {
    const old = process.env.APP_ENCRYPTION_KEY;
    process.env.APP_ENCRYPTION_KEY = "change-me";
    expect(() => encrypt("x")).toThrow(/APP_ENCRYPTION_KEY/);
    if (old === undefined) delete process.env.APP_ENCRYPTION_KEY;
    else process.env.APP_ENCRYPTION_KEY = old;
  });
});

describe("numbers and audit", () => {
  it("formats numbers with padding", () => {
    expect(formatNumber("FM", 1)).toBe("FM-000001");
    expect(formatNumber("DL", 123456)).toBe("DL-123456");
  });
  it("lists only changed fields", () => {
    const a = { name: "A", phone: "1", locale: "sw" };
    expect(diffFields(a, { ...a, phone: "2" }, ["name", "phone", "locale"])).toEqual({ phone: { old: "1", new: "2" } });
    expect(diffFields(a, { ...a }, ["name", "phone"])).toBeNull();
  });
});

describe("validateFarmer", () => {
  const good = { fullName: "  Asha   Mwakyusa ", phone: "0712 345 678", locale: "sw", payoutChannel: "MOBILE_MONEY", payoutAccount: "", consent: true };

  it("cleans a good form", () => {
    const r = validateFarmer(good);
    expect(r).toMatchObject({ ok: true, data: { fullName: "Asha Mwakyusa", phone: "255712345678", locale: "sw", payoutAccount: null, consent: true } });
  });
  it("keeps the credit-profile consent separate from the payment consent", () => {
    expect(validateFarmer(good)).toMatchObject({ ok: true, data: { consent: true, creditConsent: false } });
    expect(validateFarmer({ ...good, consent: false, creditConsent: true })).toMatchObject({ ok: true, data: { consent: false, creditConsent: true } });
  });
  it("keeps the insurance consent separate from the other two", () => {
    expect(validateFarmer(good)).toMatchObject({ ok: true, data: { consent: true, creditConsent: false, insuranceConsent: false } });
    expect(validateFarmer(good)).toMatchObject({ ok: true, data: { analysisConsent: false } });
    expect(validateFarmer({ ...good, consent: false, analysisConsent: true })).toMatchObject({ ok: true, data: { consent: false, analysisConsent: true } });
    expect(validateFarmer({ ...good, consent: false, insuranceConsent: true })).toMatchObject({ ok: true, data: { consent: false, creditConsent: false, insuranceConsent: true } });
  });
  it("reports each bad field", () => {
    const r = validateFarmer({ ...good, fullName: "A", phone: "123", payoutAccount: "xx" });
    expect(r).toMatchObject({ ok: false, fields: { fullName: "farmers.err.name", phone: "farmers.err.phone", payoutAccount: "farmers.err.accountMobile" } });
  });
  it("checks a bank account as digits, a mobile account as a phone", () => {
    expect(validateFarmer({ ...good, payoutChannel: "BANK_ACCOUNT", payoutAccount: "0150-1234 5678" })).toMatchObject({ ok: true, data: { payoutAccount: "015012345678" } });
    expect(validateFarmer({ ...good, payoutChannel: "BANK_ACCOUNT", payoutAccount: "12345" })).toMatchObject({ ok: false });
    expect(validateFarmer({ ...good, payoutAccount: "0755111222" })).toMatchObject({ ok: true, data: { payoutAccount: "255755111222" } });
  });
  it("falls back to Swahili for an unknown language and rejects junk", () => {
    expect(validateFarmer({ ...good, locale: "fr" })).toMatchObject({ ok: true, data: { locale: "sw" } });
    expect(validateFarmer({ nonsense: true })).toMatchObject({ ok: false, error: "farmers.err.server" });
    expect(validateFarmer(null)).toMatchObject({ ok: false });
  });
});
