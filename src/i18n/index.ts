import { en, type Dict } from "./en";
import { sw } from "./sw";

export const LOCALES = ["en", "sw"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LANG_COOKIE = "mc_lang";

export const LOCALE_NAMES: Record<Locale, string> = { en: "English", sw: "Kiswahili" };
export const dictionaries: Record<Locale, Dict> = { en, sw };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Every text key as a dotted path, e.g. "dashboard.steps.farmer.title". */
type Paths<T> = T extends string
  ? never
  : { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}` }[keyof T & string];
export type Key = Paths<Dict>;

export type Params = Record<string, string | number>;
export type TFn = (key: Key, params?: Params) => string;

function lookup(dict: unknown, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

export function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

/** Translator for one dictionary. Falls back to English, then to the key itself, so a gap never crashes a page. */
export function createTFromDict(dict: Dict): TFn {
  return (key, params) => interpolate(lookup(dict, key) ?? lookup(en, key) ?? key, params);
}

export function createT(locale: Locale): TFn {
  return createTFromDict(dictionaries[locale]);
}

/** Which language to use: an explicit choice (cookie) first, then the user's saved language, then the
 *  browser's Accept-Language (Swahili if it asks for it first), then English. */
export function pickLocale(input: {
  cookie?: string | null;
  session?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isLocale(input.cookie)) return input.cookie;
  if (isLocale(input.session)) return input.session;
  const first = (input.acceptLanguage ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("sw")) return "sw";
  return DEFAULT_LOCALE;
}

/** Locale code for Intl (numbers, dates). */
export function intlLocale(locale: Locale): string {
  return locale === "sw" ? "sw-TZ" : "en-GB";
}

/** All keys of a dictionary with their text, for tests and tooling. */
export function flatten(dict: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(dict as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[path] = v;
    else Object.assign(out, flatten(v, path));
  }
  return out;
}

export type { Dict };
