import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@/i18n";
import { parseFrontMatter } from "@/lib/help/markdown";
import { fillVars, legalVars, type LegalDoc } from "./core";

const ROOT = path.join(process.cwd(), "content", "legal");
const FALLBACK: Locale = "en";

export type LegalText = { doc: LegalDoc; title: string; summary: string; updated: string; version: string; body: string; lang: Locale };

const readRaw = (locale: string, doc: LegalDoc): string | null => {
  try {
    return fs.readFileSync(path.join(ROOT, locale, `${doc}.md`), "utf8");
  } catch {
    return null;
  }
};

/** One legal text in the reader's language (English when it has not been translated), with the company details filled in. */
export function loadLegal(doc: LegalDoc, locale: Locale, env: Record<string, string | undefined> = process.env): LegalText | null {
  const lang: Locale = readRaw(locale, doc) ? locale : FALLBACK;
  const parsed = parseFrontMatter(readRaw(lang, doc) ?? "");
  if (!parsed || !parsed.meta.title) return null;
  const vars = legalVars(env, lang);
  return {
    doc,
    title: fillVars(parsed.meta.title, vars),
    summary: fillVars(parsed.meta.summary ?? "", vars),
    updated: parsed.meta.updated ?? "",
    version: parsed.meta.version ?? "",
    body: fillVars(parsed.body, vars),
    lang,
  };
}
