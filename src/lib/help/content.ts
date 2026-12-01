import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@/i18n";
import { HELP_CATEGORIES } from "./categories";
import { parseArticle, type Article, type LinkTarget } from "./markdown";

const ROOT = path.join(process.cwd(), "content", "help");
const FALLBACK: Locale = "en";
const cache = new Map<string, Article[]>();

const slugs = (locale: string, category: string): string[] => {
  const dir = path.join(ROOT, locale, category);
  try {
    return fs.readdirSync(dir).filter((f) => /^[a-z0-9-]+\.md$/.test(f)).map((f) => f.slice(0, -3));
  } catch {
    return [];
  }
};

const read = (locale: string, category: string, slug: string): Article | null => {
  try {
    return parseArticle(fs.readFileSync(path.join(ROOT, locale, category, `${slug}.md`), "utf8"), category, slug, locale);
  } catch {
    return null;
  }
};

/** Every article in a language. Anything not translated yet is shown in English, so a half-translated language never has gaps. */
export function loadArticles(locale: Locale): Article[] {
  const hit = cache.get(locale);
  if (hit && process.env.NODE_ENV !== "development") return hit;
  const all: Article[] = [];
  for (const { key } of HELP_CATEGORIES) {
    const found = [...new Set([...slugs(FALLBACK, key), ...slugs(locale, key)])]
      .map((slug) => (locale !== FALLBACK ? read(locale, key, slug) : null) ?? read(FALLBACK, key, slug))
      .filter((a): a is Article => a !== null)
      .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    all.push(...found);
  }
  cache.set(locale, all);
  return all;
}

export const findArticle = (articles: Article[], category: string, slug: string) => articles.find((a) => a.category === category && a.slug === slug) ?? null;

/** Link resolver for [text](help:category/slug): only to articles that exist. */
export const linkTarget = (articles: Article[]): LinkTarget => (category, slug) => (findArticle(articles, category, slug) ? `/help/${category}/${slug}` : null);
