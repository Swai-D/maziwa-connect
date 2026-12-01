import { describe, expect, it } from "vitest";
import { NAV_ITEMS, type Role } from "@/lib/auth/permissions";
import { en } from "@/i18n/en";
import { sw } from "@/i18n/sw";
import { HELP_CATEGORIES } from "./categories";
import { loadArticles } from "./content";
import { PAGE_GUIDE, guideForPath } from "./guide";
import { renderMarkdown } from "./markdown";

const ROLES: Role[] = ["ADMIN", "CENTER_MANAGER", "OPERATOR", "BANK_OFFICER", "PLATFORM_ADMIN"];
const enAll = loadArticles("en");
const swAll = loadArticles("sw");
const keys = (a: { category: string; slug: string }[]) => a.map((x) => `${x.category}/${x.slug}`);

describe("help content", () => {
  it("every page in the side menu has a guide that exists", () => {
    for (const item of NAV_ITEMS.filter((i) => i.href !== "/help")) {
      const g = guideForPath(item.href);
      expect(g, `no guide for ${item.href}`).not.toBeNull();
      expect(keys(enAll), `missing article ${g}`).toContain(g);
    }
    for (const g of Object.values(PAGE_GUIDE)) expect(keys(enAll)).toContain(g);
  });

  it("Swahili has every article, translated (not a copy)", () => {
    expect(keys(swAll).sort()).toEqual(keys(enAll).sort());
    for (const a of swAll) {
      expect(a.lang, `${a.category}/${a.slug} is not translated`).toBe("sw");
      const e = enAll.find((x) => x.category === a.category && x.slug === a.slug)!;
      expect(a.title).not.toBe(e.title);
      expect(a.body).not.toBe(e.body);
    }
  });

  it("every article has a title, summary, a known category and valid roles", () => {
    const cats = HELP_CATEGORIES.map((c) => c.key as string);
    for (const a of [...enAll, ...swAll]) {
      expect(cats).toContain(a.category);
      expect(a.title.length).toBeGreaterThan(2);
      expect(a.summary.length).toBeGreaterThan(5);
      for (const r of a.roles) expect(ROLES).toContain(r as Role);
    }
  });

  it("every help: link points to an article that exists", () => {
    const all = new Set(keys(enAll));
    for (const a of [...enAll, ...swAll]) {
      for (const m of a.body.matchAll(/\]\(help:([a-z0-9-]+\/[a-z0-9-]+)\)/g)) expect(all.has(m[1]), `${a.category}/${a.slug} -> ${m[1]}`).toBe(true);
    }
  });

  it("articles render", () => {
    for (const a of enAll) expect(renderMarkdown(a.body, () => "/x").html.length).toBeGreaterThan(20);
  });

  it("every category used has dictionary text in both languages", () => {
    for (const c of HELP_CATEGORIES) {
      for (const d of [en, sw] as { help: { cat: Record<string, { title: string; desc: string }> } }[]) expect(d.help.cat[c.key]?.title).toBeTruthy();
    }
  });
});
