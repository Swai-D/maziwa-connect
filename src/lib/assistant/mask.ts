/** Hides personal data before text leaves the server, and puts names back into the reply. */
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const words = (s: string) => s.split(/\s+/).filter((w) => w.length >= 3);

export function createMasker(names: readonly string[]) {
  // Full names first (longest first), then single name parts, so "Asha" is hidden as well as "Asha Mwakyusa".
  const terms = [...new Set([...names, ...names.flatMap(words)].map((n) => n.trim()).filter((n) => n.length >= 3))].sort((a, b) => b.length - a.length);
  const pattern = terms.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${terms.map((t) => escape(t).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}_])`, "giu") : null;
  const tokens = new Map<string, string>(); // lower-cased name -> token
  const originals = new Map<string, string>(); // token -> the name as first seen

  const token = (name: string) => {
    const k = name.toLowerCase().replace(/\s+/g, " ");
    let t = tokens.get(k);
    if (!t) {
      t = `FARMER_${tokens.size + 1}`;
      tokens.set(k, t);
      originals.set(t, name);
    }
    return t;
  };

  return {
    token,
    /** For anything a person typed (or a past reply): names, emails and long numbers (phones, accounts, IDs). */
    mask(text: string): string {
      const clean = text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[hidden email]").replace(/\+?\d(?:[ \-]?\d){6,}/g, (m) => (/^\d{4}-\d{2}-\d{2}$/.test(m) ? m : "[hidden number]"));
      return pattern ? clean.replace(pattern, (m) => token(m)) : clean;
    },
    unmask: (text: string): string => text.replace(/FARMER_\d+/g, (t) => originals.get(t) ?? t),
  };
}

/** Farmers a question talks about, by full name or by one part of it. */
export function mentioned<T extends { fullName: string }>(question: string, farmers: readonly T[], max = 3): T[] {
  const q = ` ${question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const has = (s: string) => q.includes(` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `);
  const full = farmers.filter((f) => has(f.fullName));
  return (full.length ? full : farmers.filter((f) => words(f.fullName).some(has))).slice(0, max);
}
