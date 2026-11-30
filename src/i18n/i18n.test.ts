import { describe, expect, it } from "vitest";
import { NAV_ITEMS } from "@/lib/auth/permissions";
import { ROLES } from "@/lib/auth/permissions";
import { createT, dictionaries, flatten, interpolate, intlLocale, pickLocale } from "./index";

const en = flatten(dictionaries.en);
const sw = flatten(dictionaries.sw);
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

// Words that are the same in both languages on purpose.
const SAME_ON_PURPOSE = new Set(["nav.sms", "footer.copyright", "dashboard.litresUnit", "grading.param.ph", "herd.breed.FRIESIAN", "herd.breed.AYRSHIRE", "herd.breed.JERSEY"]);

describe("dictionaries", () => {
  it("English and Swahili have exactly the same keys", () => {
    expect(Object.keys(sw).sort()).toEqual(Object.keys(en).sort());
  });

  it("no text is empty", () => {
    for (const [k, v] of [...Object.entries(en), ...Object.entries(sw)]) expect(v.trim(), k).not.toBe("");
  });

  it("every key uses the same {placeholders} in both languages", () => {
    for (const k of Object.keys(en)) expect(placeholders(sw[k]), k).toEqual(placeholders(en[k]));
  });

  it("no Swahili text is an untranslated copy of the English", () => {
    for (const k of Object.keys(en)) {
      if (SAME_ON_PURPOSE.has(k)) continue;
      expect(sw[k], `${k} looks untranslated`).not.toBe(en[k]);
    }
  });
});

describe("what the app needs", () => {
  it("has a name for every menu item and every role, in both languages", () => {
    for (const item of NAV_ITEMS) {
      expect(en[item.labelKey], item.labelKey).toBeTruthy();
      expect(sw[item.labelKey], item.labelKey).toBeTruthy();
    }
    for (const r of ROLES) {
      expect(en[`roles.${r}`]).toBeTruthy();
      expect(sw[`roles.${r}`]).toBeTruthy();
    }
  });
});

describe("translator", () => {
  it("fills in values and falls back to the key", () => {
    const t = createT("sw");
    expect(t("dashboard.morning", { name: "Asha" })).toBe("Habari za asubuhi, Asha");
    expect(createT("en")("common.pageOf", { page: 2, pages: 5 })).toBe("Page 2 of 5");
    expect((createT("en") as (k: string) => string)("no.such.key")).toBe("no.such.key");
  });

  it("leaves an unknown placeholder alone", () => {
    expect(interpolate("Hi {name} {other}", { name: "A" })).toBe("Hi A {other}");
  });
});

describe("pickLocale", () => {
  it("prefers the cookie, then the saved language, then the browser", () => {
    expect(pickLocale({ cookie: "sw", session: "en", acceptLanguage: "en-GB" })).toBe("sw");
    expect(pickLocale({ cookie: null, session: "sw", acceptLanguage: "en-GB" })).toBe("sw");
    expect(pickLocale({ acceptLanguage: "sw-TZ,sw;q=0.9,en;q=0.8" })).toBe("sw");
    expect(pickLocale({ acceptLanguage: "fr-FR" })).toBe("en");
    expect(pickLocale({ cookie: "xx" })).toBe("en");
  });

  it("maps to Intl locales", () => {
    expect(intlLocale("sw")).toBe("sw-TZ");
    expect(intlLocale("en")).toBe("en-GB");
  });
});
