import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, CODE_LENGTH, formatTrackingCode, newTrackingCode, normalizeTrackingCode, validLast4 } from "./track";

describe("tracking codes", () => {
  it("are ten characters from a clear alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const c = newTrackingCode();
      expect(c).toHaveLength(CODE_LENGTH);
      expect(c).toMatch(/^[2-9A-HJKMNP-TV-Z]{10}$/);
    }
    expect(CODE_ALPHABET).toHaveLength(30);
    for (const bad of "01ILOU") expect(CODE_ALPHABET).not.toContain(bad);
  });
  it("are not repeated in a large sample", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20_000; i++) seen.add(newTrackingCode());
    expect(seen.size).toBe(20_000);
  });
  it("use every symbol, roughly evenly", () => {
    const count = new Map<string, number>();
    for (let i = 0; i < 6000; i++) for (const ch of newTrackingCode()) count.set(ch, (count.get(ch) ?? 0) + 1);
    expect(count.size).toBe(30);
    const expected = (6000 * CODE_LENGTH) / 30;
    for (const n of count.values()) expect(Math.abs(n - expected)).toBeLessThan(expected * 0.2);
  });
  it("are cleaned up the way a person types them", () => {
    expect(normalizeTrackingCode("k7q2m-9xd4r")).toBe("K7Q2M9XD4R");
    expect(normalizeTrackingCode("  K7Q2M 9XD4R ")).toBe("K7Q2M9XD4R");
  });
  it("reject anything that cannot be a code", () => {
    for (const bad of ["", "DL-000042", "42", "K7Q2M9XD4", "K7Q2M9XD4RR", "K7Q2M9XD4%"]) expect(normalizeTrackingCode(bad), bad).toBeNull();
  });
  it("are shown in two groups of five", () => {
    expect(formatTrackingCode("K7Q2M9XD4R")).toBe("K7Q2M-9XD4R");
    expect(normalizeTrackingCode(formatTrackingCode("K7Q2M9XD4R"))).toBe("K7Q2M9XD4R");
  });
});

describe("last four digits", () => {
  it("needs exactly four digits", () => {
    expect(validLast4("1234")).toBe(true);
    expect(validLast4("123")).toBe(false);
    expect(validLast4("12a4")).toBe(false);
  });
});
