import { randomInt } from "node:crypto";

/**
 * Public delivery tracking. The farmer proves who they are with a tracking code that came in the SMS (hard to guess)
 * and the last four digits of their phone. The order number is NOT used: it counts up one by one and anyone can guess it.
 */

/** No 0, 1, I, L, O or U, so a code read from a text message is hard to mistype. 30 symbols, 10 places: about 6e14 codes. */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 10;

export function newTrackingCode(pick: (n: number) => number = (n) => randomInt(0, n)): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[pick(CODE_ALPHABET.length)];
  return s;
}

/** What the farmer typed, cleaned up: letters and digits only, capitals. Null if it cannot be a code. */
export function normalizeTrackingCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === CODE_LENGTH ? s : null;
}

/** How the code is shown and texted: two groups of five. */
export const formatTrackingCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

export const validLast4 = (s: string) => /^\d{4}$/.test(s.trim());
