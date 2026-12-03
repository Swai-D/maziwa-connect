import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseFrontMatter, renderMarkdown } from "@/lib/help/markdown";
import { LEGAL_DOCS, fillVars, isLegalDoc, legalReviewed, legalVars, unknownVars } from "./core";
import { loadLegal } from "./content";

const raw = (lang: string, doc: string) => fs.readFileSync(path.join(process.cwd(), "content", "legal", lang, `${doc}.md`), "utf8");
const headings = (md: string) => md.split("\n").filter((l) => /^## /.test(l));

describe("legal texts", () => {
  for (const doc of LEGAL_DOCS) {
    describe(doc, () => {
      const en = raw("en", doc);
      const sw = raw("sw", doc);

      it("has a title, summary, date and version in both languages", () => {
        for (const text of [en, sw]) {
          const p = parseFrontMatter(text);
          expect(p?.meta.title).toBeTruthy();
          expect(p?.meta.summary).toBeTruthy();
          expect(p?.meta.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(p?.meta.version).toMatch(/^\d+\.\d+$/);
        }
      });

      it("English and Swahili have the same date and version", () => {
        expect(parseFrontMatter(sw)?.meta.updated).toBe(parseFrontMatter(en)?.meta.updated);
        expect(parseFrontMatter(sw)?.meta.version).toBe(parseFrontMatter(en)?.meta.version);
      });

      it("has the same numbered sections in both languages", () => {
        const number = (h: string) => h.match(/^## (\d+)\./)?.[1];
        expect(headings(sw).map(number)).toEqual(headings(en).map(number));
        expect(headings(en).length).toBeGreaterThanOrEqual(10);
      });

      it("Swahili is not a copy of the English", () => {
        expect(sw).not.toBe(en);
        expect(headings(sw)).not.toEqual(headings(en));
      });

      it("uses only known {{placeholders}}", () => {
        expect(unknownVars(en)).toEqual([]);
        expect(unknownVars(sw)).toEqual([]);
      });

      it("renders to safe HTML with a contents list and no raw markup", () => {
        for (const text of [en, sw]) {
          const body = parseFrontMatter(text)!.body;
          const { html, toc } = renderMarkdown(fillVars(body, legalVars({}, "en")), () => null);
          expect(toc.length).toBeGreaterThanOrEqual(10);
          expect(html).not.toMatch(/<script|javascript:|\{\{/i);
        }
      });
    });
  }

  it("the two documents link to each other with plain paths the renderer keeps", () => {
    for (const lang of ["en", "sw"]) {
      expect(raw(lang, "privacy")).toContain("](/terms)");
      expect(raw(lang, "terms")).toContain("](/privacy)");
      const { html } = renderMarkdown(parseFrontMatter(raw(lang, "terms"))!.body, () => null);
      expect(html).toContain('<a href="/privacy">');
    }
  });

  it("the policy lists as many consents as the farmer record keeps", () => {
    const schema = fs.readFileSync(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const farmer = schema.match(/model Farmer \{[\s\S]*?\n\}/)![0];
    const stored = [...farmer.matchAll(/^\s*(consent|\w+Consent)At\s/gm)].length;
    expect(stored).toBe(4);
    for (const lang of ["en", "sw"]) {
      const text = raw(lang, "privacy");
      const section = text.split(/^## 5\./m)[1].split(/^## 6\./m)[0];
      expect((section.match(/^\d+\. \*\*/gm) ?? []).length).toBe(stored);
    }
  });

  it("the policy names every cookie the app sets", () => {
    for (const lang of ["en", "sw"]) {
      const text = raw(lang, "privacy");
      expect(text).toContain("mc_session");
      expect(text).toContain("mc_lang");
    }
    // If a new cookie is added in the code, add it to the policy and to this list.
    const sources = ["src/lib/auth/session.ts", "src/i18n/index.ts"].map((f) => fs.readFileSync(path.join(process.cwd(), f), "utf8")).join("\n");
    expect([...sources.matchAll(/"(mc_[a-z_]+)"/g)].map((m) => m[1]).sort()).toEqual(["mc_lang", "mc_session"]);
  });

  it("the subscription table in the terms matches the grace and read-only days in the tenancy notes", () => {
    const tenancy = fs.readFileSync(path.join(process.cwd(), "docs", "TENANCY.md"), "utf8");
    expect(tenancy).toContain("up to 7 days after the end");
    expect(tenancy).toContain("days 8 to 14");
    expect(raw("en", "terms")).toContain("Up to 7 days after the end date");
    expect(raw("en", "terms")).toContain("Days 8 to 14 after the end date");
  });
});

describe("loadLegal", () => {
  it("fills the company details and finds the text in each language", () => {
    const env = { LEGAL_COMPANY_NAME: "Acme Dairy Ltd", LEGAL_COMPANY_ADDRESS: "Plot 1, Dar es Salaam", LEGAL_SERVICE_NAME: "Maziwa" };
    const en = loadLegal("privacy", "en", env)!;
    const sw = loadLegal("privacy", "sw", env)!;
    expect(en.lang).toBe("en");
    expect(sw.lang).toBe("sw");
    expect(en.title).toBe("Privacy Policy");
    expect(sw.title).toBe("Sera ya Faragha");
    expect(en.body).toContain("Acme Dairy Ltd, Plot 1, Dar es Salaam");
    expect(en.body).toContain("Maziwa is a platform");
    expect(en.body).not.toContain("{{");
    expect(sw.body).not.toContain("{{");
  });

  it("works with no environment at all, using safe defaults", () => {
    for (const doc of LEGAL_DOCS) for (const lang of ["en", "sw"] as const) {
      const t = loadLegal(doc, lang, {})!;
      expect(t.body).toContain("Odessa Lab Technologies");
      expect(t.body).not.toContain("{{");
    }
  });
});

describe("legalVars", () => {
  it("uses the support contact, validated", () => {
    expect(legalVars({ SUPPORT_EMAIL: "help@example.co.tz", SUPPORT_PHONE: "+255 700 000 000" }, "en").contactLine).toBe("Email: help@example.co.tz. Phone: +255700000000.");
    expect(legalVars({ SUPPORT_EMAIL: "help@example.co.tz" }, "sw").contactLine).toBe("Barua pepe: help@example.co.tz.");
  });

  it("prefers the privacy email when one is set", () => {
    expect(legalVars({ LEGAL_PRIVACY_EMAIL: "privacy@example.co.tz", SUPPORT_EMAIL: "help@example.co.tz" }, "en").contactLine).toContain("privacy@example.co.tz");
  });

  it("falls back to the Help centre when nothing valid is set", () => {
    expect(legalVars({ SUPPORT_EMAIL: "not an email", SUPPORT_PHONE: "abc" }, "en").contactLine).toContain("Help centre");
    expect(legalVars({}, "sw").contactLine).toContain("Kituo cha Msaada");
  });

  it("shows a registration line only when a number is set", () => {
    expect(legalVars({}, "en").registrationLine).toBe("");
    expect(legalVars({ LEGAL_REGISTRATION_NO: "BRELA 123456" }, "en").registrationLine).toBe("Registration number: BRELA 123456.");
  });

  it("strips markup, line breaks and placeholders from environment values", () => {
    const v = legalVars({ LEGAL_COMPANY_NAME: "Evil <script>alert(1)</script>\n{{service}} [x](javascript:y)" }, "en");
    expect(v.company).not.toMatch(/[<>{}\n]|\]\(/);
  });
});

describe("helpers", () => {
  it("knows its documents", () => {
    expect(isLegalDoc("privacy")).toBe(true);
    expect(isLegalDoc("terms")).toBe(true);
    expect(isLegalDoc("../etc/passwd")).toBe(false);
    expect(isLegalDoc(undefined)).toBe(false);
  });

  it("fills known placeholders and leaves unknown ones visible", () => {
    expect(fillVars("Hello {{a}} and {{b}}", { a: "x" })).toBe("Hello x and {{b}}");
    expect(unknownVars("{{service}} {{nope}}")).toEqual(["nope"]);
  });

  it("the draft notice goes away only when LEGAL_REVIEWED is true", () => {
    expect(legalReviewed({})).toBe(false);
    expect(legalReviewed({ LEGAL_REVIEWED: "yes" })).toBe(false);
    expect(legalReviewed({ LEGAL_REVIEWED: " TRUE " })).toBe(true);
  });
});
