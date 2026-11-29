import { describe, expect, it } from "vitest";
import { normalizeOrder, validLast4 } from "./track";

describe("tracking input", () => {
  it("accepts the order number written loosely", () => {
    expect(normalizeOrder("dl-000042")).toBe("DL-000042");
    expect(normalizeOrder(" DL 42 ")).toBe("DL-000042");
    expect(normalizeOrder("42")).toBe("DL-000042");
    expect(normalizeOrder("DL-1234567")).toBeNull();
    expect(normalizeOrder("abc")).toBeNull();
    expect(normalizeOrder("")).toBeNull();
  });
  it("needs exactly four digits", () => {
    expect(validLast4("1234")).toBe(true);
    expect(validLast4("123")).toBe(false);
    expect(validLast4("12a4")).toBe(false);
  });
});
