import { beforeEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { canonicalJson, generateCode, intact, normalizeCode, receiptAllowed, seal, type ReceiptData } from "./core";
import { receiptEscPos } from "./escpos";
import ReceiptView from "@/components/receipt/ReceiptView";

const data: ReceiptData = {
  v: 1,
  kind: "PAYMENT",
  number: "RC-000017",
  issuedAt: "2026-12-01T09:30:00.000Z",
  organization: "Demo Dairy",
  center: "Kibaha Center",
  farmer: { name: "Asha Mwakyusa", code: "FM-000012" },
  delivery: {
    number: "DL-000042",
    receivedAt: "2026-11-30T05:10:00.000Z",
    litres: 40,
    grade: "GRADE_1",
    readings: [
      { key: "fat", value: 3.8, unit: "%", grade: "GRADE_1" },
      { key: "alcohol", value: "negative", unit: null, grade: "GRADE_1" },
    ],
    pricePerLitre: 1100,
    total: 44000,
  },
  payment: { reference: "TXN-77", paidAt: "2026-12-01T09:00:00.000Z" },
};

beforeEach(() => {
  process.env.AUTH_SECRET = "a-long-enough-test-secret-value-123";
  delete process.env.RECEIPT_SECRET;
});

describe("receipt codes", () => {
  it("are 12 characters in three groups, from a set without look-alikes", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(new Set(Array.from({ length: 500 }, generateCode)).size).toBe(500);
  });
  it("can be typed loosely", () => {
    expect(normalizeCode("k7m2 9qxa-4tbe")).toBe("K7M2-9QXA-4TBE");
    expect(normalizeCode("K7M29QXA4TBE")).toBe("K7M2-9QXA-4TBE");
    expect(normalizeCode("K7M2-9QXA-4TB")).toBeNull();
    expect(normalizeCode("K7M2-9QXA-4TB0")).toBeNull(); // 0 is never used
  });
});

describe("sealing", () => {
  it("does not depend on key order", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(canonicalJson({ a: [2, { c: 2, d: 1 }], b: 1 }));
  });
  it("accepts the record as issued, also after a round trip through JSON storage", () => {
    const sum = seal(data, "K7M2-9QXA-4TBE");
    expect(intact(JSON.parse(JSON.stringify(data)), "K7M2-9QXA-4TBE", sum)).toBe(true);
  });
  it("rejects any change to a printed fact, or a different code", () => {
    const sum = seal(data, "K7M2-9QXA-4TBE");
    expect(intact({ ...data, delivery: { ...data.delivery, total: 99000 } }, "K7M2-9QXA-4TBE", sum)).toBe(false);
    expect(intact({ ...data, farmer: { ...data.farmer, name: "Someone Else" } }, "K7M2-9QXA-4TBE", sum)).toBe(false);
    expect(intact(data, "AAAA-AAAA-AAAA", sum)).toBe(false);
    expect(intact(data, "K7M2-9QXA-4TBE", "zz")).toBe(false);
  });
  it("refuses to run without a real secret", () => {
    process.env.AUTH_SECRET = "short";
    expect(() => seal(data, "K7M2-9QXA-4TBE")).toThrow(/RECEIPT_SECRET/);
  });
});

describe("which receipt when", () => {
  it("delivery receipt after grading, payment receipt only once paid", () => {
    expect(receiptAllowed("DELIVERY", "DRAFT")).toBe(false);
    expect(receiptAllowed("DELIVERY", "GRADED")).toBe(true);
    expect(receiptAllowed("PAYMENT", "BANK_APPROVED")).toBe(false);
    expect(receiptAllowed("PAYMENT", "PAID")).toBe(true);
  });
});

describe("printing", () => {
  it("shows what was frozen, in the farmer's language", () => {
    const html = renderToStaticMarkup(createElement(ReceiptView, { data, code: "K7M2-9QXA-4TBE", locale: "sw", qr: "<svg></svg>" }));
    expect(html).toContain("Risiti ya malipo");
    expect(html).toContain("DL-000042");
    expect(html).toContain("TZS 44,000");
    expect(html).toContain("TXN-77");
    expect(html).toContain("K7M2-9QXA-4TBE");
  });
  it("makes thermal bytes that start with a reset, end with a cut, and carry the facts as plain text", () => {
    for (const w of [58, 80] as const) {
      const b = receiptEscPos(data, "en", "https://x.test/verify/K7M2-9QXA-4TBE", "K7M2-9QXA-4TBE", w);
      expect([...b.subarray(0, 2)]).toEqual([0x1b, 0x40]);
      expect([...b.subarray(b.length - 4)]).toEqual([0x1d, 0x56, 0x42, 0x00]);
      const text = b.toString("latin1");
      expect(text).toContain("DL-000042");
      expect(text).toContain("TZS 44,000");
      expect(text).toContain("https://x.test/verify/K7M2-9QXA-4TBE");
    }
  });
});
