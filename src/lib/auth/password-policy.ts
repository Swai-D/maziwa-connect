import type { Key } from "@/i18n";
import { MIN_PASSWORD_LENGTH } from "./password";

/** Passwords people choose first. Compared after lower-casing and dropping everything but letters and digits. */
const COMMON = new Set([
  "password", "passw0rd", "p4ssword", "qwerty", "qwertyuiop", "qwerty123", "asdfghjkl", "zxcvbnm", "letmein", "welcome", "admin", "administrator",
  "iloveyou", "monkey", "dragon", "football", "baseball", "master", "login", "princess", "sunshine", "trustno1", "abc123", "changeme", "temporary",
  "tanzania", "daressalaam", "arusha", "dodoma", "kilimanjaro", "agrismart", "maziwa", "kilimo", "mkulima", "karibu", "asante", "nywila", "siri",
  "123456789", "1234567890", "12345678910", "111111111111", "000000000000", "123123123123",
]);

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Too few different characters, or a plain run such as 123456789012 or abcdefghijkl. */
function tooPlain(p: string): boolean {
  const s = letters(p);
  if (new Set(s).size < 5) return true;
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    run = s.charCodeAt(i) - s.charCodeAt(i - 1) === 1 ? run + 1 : 1;
    if (run >= 8) return true;
  }
  return false;
}

/** A common word, or several, with at most four characters of filler: passwordpassword, welcome2026!!, tanzaniaarusha. */
function mostlyCommonWords(norm: string): boolean {
  let rest = norm;
  for (const w of COMMON) if (w.length >= 5) rest = rest.split(w).join("");
  return rest.length < norm.length && rest.length <= 4;
}

/**
 * The rules for a password a person chooses for themselves. Length counts most; the rest stops the obvious.
 * Returns the text key of the first problem, or null.
 */
export function validateNewPassword(p: unknown, who: { email: string; name: string; current?: string }): Key | null {
  if (typeof p !== "string" || p.length < MIN_PASSWORD_LENGTH || p.length > 200) return "account.err.length";
  if (who.current !== undefined && p === who.current) return "account.err.same";
  const norm = letters(p);
  const base = norm.replace(/[0-9]+$/, "");
  if (COMMON.has(norm) || COMMON.has(base) || tooPlain(p) || mostlyCommonWords(norm)) return "account.err.weak";
  const local = letters(who.email.split("@")[0] ?? "");
  const nameParts = who.name.toLowerCase().split(/[^a-z]+/).filter((x) => x.length >= 4);
  if ((local.length >= 4 && norm.includes(local)) || nameParts.some((n) => norm.includes(n))) return "account.err.personal";
  return null;
}
