import { randomInt } from "node:crypto";
import type { Key } from "@/i18n";


export const PLAN_CODE = /^[a-z][a-z0-9-]{1,29}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const text = (v: unknown, min: number, max: number) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return s.length >= min && s.length <= max ? s : null;
};

export type NewShop = { name: string; centerName: string; region: string | null; ownerName: string; ownerEmail: string; plan: string; trialDays: number };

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
  const plan = typeof raw.plan === "string" ? raw.plan.trim() : "";
  if (!PLAN_CODE.test(plan)) return { ok: false, error: "platform.err.plan" }; // the action then checks the plan really exists
  const trialDays = raw.trialDays === undefined || raw.trialDays === "" ? 14 : Number(raw.trialDays);
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) return { ok: false, error: "platform.err.days" };
  return { ok: true, value: { name, centerName, region, ownerName, ownerEmail, plan, trialDays } };
}

export type ShopEdit = { name: string; ownerName: string; ownerEmail: string };
export function validateShopEdit(raw: Record<string, unknown>): { ok: true; value: ShopEdit } | { ok: false; error: Key } {
  const name = text(raw.name, 2, 80);
  if (!name) return { ok: false, error: "platform.err.name" };
  const ownerName = text(raw.ownerName, 2, 80);
  if (!ownerName) return { ok: false, error: "platform.err.owner" };
  const ownerEmail = typeof raw.ownerEmail === "string" ? raw.ownerEmail.trim().toLowerCase() : "";
  if (!EMAIL.test(ownerEmail) || ownerEmail.length > 120) return { ok: false, error: "platform.err.email" };
  return { ok: true, value: { name, ownerName, ownerEmail } };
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
