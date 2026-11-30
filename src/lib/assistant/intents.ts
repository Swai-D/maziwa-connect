/** What the person is asking about. Plain keyword matching in English and Swahili: predictable, offline, and it can
 *  only ever answer from the shop's own figures, so it cannot make up a grade, a price or a payment. */
export const INTENTS = ["today", "week", "pending", "payments", "grades", "farmers", "help"] as const;
export type Intent = (typeof INTENTS)[number];

const RULES: [Intent, RegExp][] = [
  ["payments", /\b(pay|paid|payment|payments|unpaid|bank|money|malipo|lipa|lipwa|fedha|pesa|benki)\b/],
  ["pending", /\b(pending|approv\w*|waiting|idhini\w*|subiri\w*|zinasubiri)\b/],
  ["grades", /\b(grade|grades|quality|daraja|madaraja|ubora)\b/],
  ["farmers", /\b(farmer|farmers|top|best|mkulima|wakulima|bora)\b/],
  ["week", /\b(week|weekly|7 days|wiki|juma)\b/],
  ["today", /\b(today|now|leo|sasa)\b/],
];

export function detectIntent(text: unknown): Intent {
  const q = typeof text === "string" ? text.toLowerCase().slice(0, 300) : "";
  for (const [intent, re] of RULES) if (re.test(q)) return intent;
  return "help";
}

/** Questions offered as one-tap suggestions. */
export const SUGGESTIONS: readonly Intent[] = ["today", "week", "pending", "payments", "grades", "farmers"];
