import { randomInt } from "node:crypto";
import type { Key } from "@/i18n";

export const PLANS = ["standard", "premium"] as const;
export type Plan = (typeof PLANS)[number];
export const isPlan = (v: unknown): v is Plan => typeof v === "string" && (PLANS as readonly string[]).includes(v);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const text = (v: unknown, min: number, max: number) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return s.length >= min && s.length <= max ? s : null;
};

export type NewShop = { name: string; centerName: string; region: string | null; ownerName: string; ownerEmail: string; plan: Plan; trialDays: number };

export function validateNewShop(raw: Record<string, unknown>): { ok: true; value: NewShop } | { ok: false; error: Key } {
  const name = text(raw.name, 2, 80);
  if (!name) return { ok: false, error: "platform.err.name" };
  const centerName = raw.centerName === undefined || raw.centerName === "" ? "Main Center" : text(raw.centerName, 2, 80);
  if (!centerName) return { ok: false, error: "platform.err.center" };
  const region = raw.region === undefined || raw.region === "" ? null : text(raw.region, 2, 60);
  if (raw.region && !region) return { ok: false, error: "platform.err.center" };
  const ownerName = text(raw.ownerName, 2, 80);
  if (!ownerName) return { ok: false, error: "platform.err.owner" };
  const ownerEmail = typeof raw.ownerEmail === "string" ? raw.ownerEmail.trim().toLowerCase() : "";
  if (!EMAIL.test(ownerEmail) || ownerEmail.length > 120) return { ok: false, error: "platform.err.email" };
  const plan = raw.plan === undefined || raw.plan === "" ? "standard" : raw.plan;
  if (!isPlan(plan)) return { ok: false, error: "platform.err.plan" };
  const trialDays = raw.trialDays === undefined || raw.trialDays === "" ? 14 : Number(raw.trialDays);
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) return { ok: false, error: "platform.err.days" };
  return { ok: true, value: { name, centerName, region, ownerName, ownerEmail, plan, trialDays } };
}

/** Days to add when renewing: 1 to 3650. */
export function validateRenewDays(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 3650 ? n : null;
}

/** New end date: counts from today, or from the current end if that is still in the future (so early renewals lose nothing). */
export function renewedUntil(current: Date | null, days: number, now: Date = new Date()): Date {
  const from = current && current.getTime() > now.getTime() ? current : now;
  return new Date(from.getTime() + days * 86_400_000);
}

/** A readable temporary password with no look-alike characters. The shop owner is told to change it. */
export function tempPassword(length = 14): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < length; i++) out += chars[randomInt(chars.length)];
  return out;
}

/** Deleting a shop needs its exact name typed back, so a slip of the finger cannot close the wrong one. */
export const deleteConfirmed = (typed: unknown, shopName: string) => typeof typed === "string" && typed.trim() === shopName.trim();
