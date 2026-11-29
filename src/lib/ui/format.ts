import { intlLocale, type Key, type Locale, type TFn } from "@/i18n";

/** Small pure helpers shared by the UI (ported from BRELA Desk's brela.js). */

export const AVATAR_COLORS = ["primary", "success", "info", "warning", "danger", "secondary"] as const;
export type Tone = (typeof AVATAR_COLORS)[number];

export function initials(name: string | null | undefined): string {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0][0].toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** Same name always gets the same colour. */
export function avatarTone(name: string | null | undefined): Tone {
  const sum = [...String(name ?? "")].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

/** Text key for the greeting at this hour (0-23, Tanzania time). */
export function greetingKey(hour: number): Key {
  return hour < 12 ? "dashboard.morning" : hour < 17 ? "dashboard.afternoon" : "dashboard.evening";
}

export function timeAgo(date: Date, t: TFn, now = new Date()): string {
  const m = Math.round((now.getTime() - date.getTime()) / 60000);
  if (m < 1) return t("time.justNow");
  if (m < 60) return t("time.minAgo", { n: m });
  if (m < 1440) return t("time.hoursAgo", { n: Math.round(m / 60) });
  return t("time.daysAgo", { n: Math.round(m / 1440) });
}

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // East Africa Time, UTC+3, no daylight saving

/** Midnight today in Tanzania, as a UTC Date. */
export function startOfTodayEAT(now = new Date()): Date {
  const local = now.getTime() + EAT_OFFSET_MS;
  const midnight = local - (((local % 86400000) + 86400000) % 86400000);
  return new Date(midnight - EAT_OFFSET_MS);
}

export function formatLitres(n: number, locale: Locale = "en"): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 }).format(n);
}

export function formatTzs(n: number, locale: Locale = "en"): string {
  return "TZS " + new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 }).format(n);
}

/** 28 November 2026 / 28 Novemba 2026, in Tanzania time. */
export function formatDate(d: Date, locale: Locale = "en"): string {
  return d.toLocaleDateString(intlLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam" });
}

/** 28 Nov 2026, 14:05 in Tanzania time. */
export function formatDateTime(d: Date, locale: Locale = "en"): string {
  return d.toLocaleString(intlLocale(locale), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" });
}
