/** Public delivery tracking: the farmer proves who they are with the order number and the last four digits of their phone. */
export function normalizeOrder(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/\s+/g, "");
  const m = /^(?:DL-?)?(\d{1,6})$/.exec(s);
  return m ? `DL-${m[1].padStart(6, "0")}` : null;
}

export const validLast4 = (s: string) => /^\d{4}$/.test(s.trim());
