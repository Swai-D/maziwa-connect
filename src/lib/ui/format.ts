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

export function greeting(hour: number): string {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function timeAgo(date: Date, now = new Date()): string {
  const m = Math.round((now.getTime() - date.getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // East Africa Time, UTC+3, no daylight saving

/** Midnight today in Tanzania, as a UTC Date. */
export function startOfTodayEAT(now = new Date()): Date {
  const local = now.getTime() + EAT_OFFSET_MS;
  const midnight = local - (((local % 86400000) + 86400000) % 86400000);
  return new Date(midnight - EAT_OFFSET_MS);
}

export function formatLitres(n: number): string {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(n);
}

export function formatTzs(n: number): string {
  return "TZS " + new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(n);
}
