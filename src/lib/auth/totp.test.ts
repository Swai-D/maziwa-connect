import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, newTotpSecret, otpauthUri, stepAt, totpAt, verifyTotp } from "./totp";

// RFC 6238 appendix B: the SHA-1 secret is the ASCII text 12345678901234567890; the published codes have 8 digits, we use the last 6.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));
const RFC: [number, string][] = [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]];

describe("base32", () => {
  it("matches the RFC 4648 examples", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Encode(Buffer.from("fooba"))).toBe("MZXW6YTB");
    expect(base32Decode("MZXW6YTBOI").toString()).toBe("foobar");
  });
  it("round-trips random bytes and forgives spaces, dashes, case and padding", () => {
    for (let i = 0; i < 50; i++) {
      const s = newTotpSecret();
      expect(s).toMatch(/^[A-Z2-7]{32}$/);
      expect(base32Encode(base32Decode(s))).toBe(s);
    }
    expect(base32Decode("mzxw 6ytb-oi==").toString()).toBe("foobar");
  });
  it("refuses characters that are not base32", () => {
    expect(() => base32Decode("MZXW1!")).toThrow();
  });
});

describe("TOTP", () => {
  it("gives the published RFC 6238 codes", () => {
    for (const [seconds, code] of RFC) expect(totpAt(RFC_SECRET, seconds * 1000), String(seconds)).toBe(code);
  });
  it("matches the RFC 4226 counter examples", () => {
    const secret = Buffer.from("12345678901234567890");
    expect(["755224", "287082", "359152", "969429", "338314"].map((_, i) => hotp(secret, i))).toEqual(["755224", "287082", "359152", "969429", "338314"]);
  });
  it("moves to a new code every 30 seconds", () => {
    expect(stepAt(0)).toBe(0);
    expect(stepAt(29_999)).toBe(0);
    expect(stepAt(30_000)).toBe(1);
  });
});

describe("verifyTotp", () => {
  const t = 1_700_000_010_000;
  const code = (offsetSteps: number) => totpAt(RFC_SECRET, t + offsetSteps * 30_000);

  it("accepts the current code and returns its step", () => {
    expect(verifyTotp(RFC_SECRET, code(0), t, null)).toBe(stepAt(t));
  });
  it("accepts one step of clock drift either way, but not two", () => {
    expect(verifyTotp(RFC_SECRET, code(-1), t, null)).toBe(stepAt(t) - 1);
    expect(verifyTotp(RFC_SECRET, code(1), t, null)).toBe(stepAt(t) + 1);
    expect(verifyTotp(RFC_SECRET, code(-2), t, null)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(2), t, null)).toBeNull();
  });
  it("cannot be used twice, nor can an older code after a newer one", () => {
    const first = verifyTotp(RFC_SECRET, code(0), t, null) as number;
    expect(verifyTotp(RFC_SECRET, code(0), t, first)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(-1), t, first)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(1), t, first)).toBe(first + 1);
  });
  it("ignores spaces and refuses anything that is not six digits", () => {
    const c = code(0);
    expect(verifyTotp(RFC_SECRET, `${c.slice(0, 3)} ${c.slice(3)}`, t, null)).not.toBeNull();
    for (const bad of ["", "12345", "1234567", "abcdef", "12 34", "١٢٣٤٥٦"]) expect(verifyTotp(RFC_SECRET, bad, t, null), bad).toBeNull();
  });
  it("refuses a code made from a different secret", () => {
    expect(verifyTotp(newTotpSecret(), code(0), t, null)).toBeNull();
  });
});

describe("otpauthUri", () => {
  it("is what authenticator apps scan", () => {
    const u = otpauthUri({ secret: "ABCDEFGHIJKLMNOP", email: "asha@kilimo.co.tz" });
    expect(u).toBe("otpauth://totp/Agrismart:asha%40kilimo.co.tz?secret=ABCDEFGHIJKLMNOP&issuer=Agrismart&algorithm=SHA1&digits=6&period=30");
  });
});
