/** Legal pages (Privacy Policy, Terms of Service): the parts with no file or database access, so they are easy to test.
 *  The texts live in content/legal/<language>/<doc>.md and use {{name}} placeholders that are filled from the environment,
 *  so the company details are never hard-coded in the text. */

export const LEGAL_DOCS = ["privacy", "terms"] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
export const isLegalDoc = (v: unknown): v is LegalDoc => typeof v === "string" && (LEGAL_DOCS as readonly string[]).includes(v);

export type LegalVars = Record<"service" | "company" | "address" | "registrationLine" | "contactLine", string>;
export const LEGAL_VAR_NAMES: readonly (keyof LegalVars)[] = ["service", "company", "address", "registrationLine", "contactLine"];

type Env = Record<string, string | undefined>;

/** One line of plain text from the environment: no line breaks, no markup characters, bounded length. */
const clean = (v: string | undefined, max = 160) => (v ?? "").replace(/[\r\n\t]+/g, " ").replace(/[<>{}[\]|]/g, "").trim().slice(0, max);

const EMAIL = /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/;

const WORDS = {
  en: { registration: "Registration number", email: "Email", phone: "Phone", fallback: "Use the support contact shown in the Help centre." },
  sw: { registration: "Namba ya usajili", email: "Barua pepe", phone: "Simu", fallback: "Tumia mawasiliano ya msaada yaliyo kwenye Kituo cha Msaada." },
} as const;

/** Values for the {{placeholders}}. Every one has a safe default, so the pages always read cleanly. */
export function legalVars(env: Env, locale: "en" | "sw"): LegalVars {
  const w = WORDS[locale];
  const reg = clean(env.LEGAL_REGISTRATION_NO, 60);
  const email = clean(env.LEGAL_PRIVACY_EMAIL || env.SUPPORT_EMAIL, 120);
  const phone = clean(env.SUPPORT_PHONE, 30).replace(/[^\d+]/g, "");
  const parts = [EMAIL.test(email) ? `${w.email}: ${email}.` : "", /^\+?\d{7,15}$/.test(phone) ? `${w.phone}: ${phone}.` : ""].filter(Boolean);
  return {
    service: clean(env.LEGAL_SERVICE_NAME, 60) || "Agrismart",
    company: clean(env.LEGAL_COMPANY_NAME, 120) || "Odessa Lab Technologies",
    address: clean(env.LEGAL_COMPANY_ADDRESS, 200) || "Dar es Salaam, Tanzania",
    registrationLine: reg ? `${w.registration}: ${reg}.` : "",
    contactLine: parts.length ? parts.join(" ") : w.fallback,
  };
}

/** Replace {{name}} with its value. Unknown names are left as they are (a test fails if a text has one). */
export function fillVars(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => (name in vars ? vars[name] : whole));
}

/** Names used as {{name}} in a text that are not known placeholders. */
export function unknownVars(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].filter((n) => !(LEGAL_VAR_NAMES as readonly string[]).includes(n));
}

/** True once a lawyer has reviewed the texts and the owner has set LEGAL_REVIEWED=true. Until then the pages carry a draft notice. */
export const legalReviewed = (env: Env) => (env.LEGAL_REVIEWED ?? "").trim().toLowerCase() === "true";
