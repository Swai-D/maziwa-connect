import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** What is frozen on a receipt. Nothing here depends on the reader's language: words are looked up when it is shown. */
export type ReceiptKind = "DELIVERY" | "PAYMENT";
export type ReceiptData = {
  v: 1;
  kind: ReceiptKind;
  number: string;
  issuedAt: string; // ISO time
  organization: string;
  center: string;
  farmer: { name: string; code: string };
  delivery: {
    number: string;
    receivedAt: string;
    litres: number;
    grade: string | null;
    readings: { key: string; value: number | string; unit: string | null; grade: string }[];
    pricePerLitre: number | null;
    total: number | null;
  };
  payment: { reference: string; paidAt: string } | null;
};

// No 0/O/1/I: a code read out over the phone or copied by hand is not mistaken.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** "K7M2-9QXA-4TBE": 12 characters, about 60 bits, so it cannot be guessed. */
export function generateCode(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => ALPHABET[b & 31]); // 32 symbols, so no bias
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

/** Accepts the code with or without dashes and in any case; returns the standard form or null. */
export function normalizeCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== 12 || ![...s].every((c) => ALPHABET.includes(c))) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** Same JSON whatever order the keys were written in. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

function secret(): string {
  const s = process.env.RECEIPT_SECRET || process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("RECEIPT_SECRET (or AUTH_SECRET) is missing or too short");
  return s;
}

/** Seal: a keyed hash of the frozen data and its code. Changing any printed fact in the database breaks it. */
export function seal(data: unknown, code: string, scope: "receipt" | "statement" = "receipt"): string {
  return createHmac("sha256", secret()).update(`${scope}|${code}.${canonicalJson(data)}`).digest("hex");
}

export function intact(data: unknown, code: string, checksum: string, scope: "receipt" | "statement" = "receipt"): boolean {
  try {
    const a = Buffer.from(seal(data, code, scope), "hex");
    const b = Buffer.from(checksum, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Which receipts a delivery can have now. */
export function receiptAllowed(kind: ReceiptKind, status: string): boolean {
  return kind === "PAYMENT" ? status === "PAID" : status !== "DRAFT";
}
