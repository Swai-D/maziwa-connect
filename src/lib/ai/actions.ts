"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { isLocale, type Key } from "@/i18n";
import { readSettings, writeSettings } from "@/lib/settings/store";
import { deliverSms } from "@/lib/sms/service";
import { ALERT_PHONES_KEY, MAX_ALERT_PHONES, buildWarningSms, parseAlertPhones } from "./alerts";
import { getWarnings } from "./queries";
import { DEFAULT_CONFIG, type ScoreConfig } from "@/lib/scoring/core";
import { scoreFarmers } from "@/lib/scoring/queries";

export type AlertResult = { ok: true; sent?: number } | { ok: false; error: Key };

/** Who receives the warning texts. Admins only. */
export async function saveAlertPhones(raw: unknown): Promise<AlertResult> {
  const session = await requireSection("models");
  if (session.role !== "ADMIN") return { ok: false, error: "models.alert.err.role" };
  const { phones, invalid } = parseAlertPhones(typeof raw === "string" ? raw.slice(0, 400) : "");
  if (invalid.length) return { ok: false, error: "models.alert.err.invalid" };
  if (phones.length > MAX_ALERT_PHONES) return { ok: false, error: "models.alert.err.tooMany" };
  try {
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, { [ALERT_PHONES_KEY]: phones.length ? phones.join(",") : null });
      // The numbers themselves stay out of the log: only how many there are.
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_ALERT_PHONES", entity: "Setting", entityId: ALERT_PHONES_KEY, changes: { count: { old: null, new: phones.length } } });
    });
    revalidatePath("/models");
    return { ok: true };
  } catch (e) {
    console.error("Saving alert phones failed:", e);
    return { ok: false, error: "models.alert.err.server" };
  }
}

/** Text the current early warnings to the alert numbers. One text per number per day, so pressing twice never double-sends. */
export async function sendMilkWarnings(): Promise<AlertResult> {
  const session = await requireSection("models");
  if (session.role !== "ADMIN" && session.role !== "CENTER_MANAGER") return { ok: false, error: "models.alert.err.role" };
  try {
    const [{ asOf, warnings }, stored, org] = await Promise.all([
      getWarnings(session.organizationId),
      readSettings(session.organizationId, [ALERT_PHONES_KEY]),
      db.organization.findFirst({ where: { id: session.organizationId }, select: { defaultLocale: true } }) as Promise<{ defaultLocale: string } | null>,
    ]);
    const phones = (stored[ALERT_PHONES_KEY] ?? "").split(",").filter(Boolean);
    if (!phones.length) return { ok: false, error: "models.alert.err.noPhones" };
    if (!warnings.length) return { ok: false, error: "models.alert.err.noWarnings" };
    const body = buildWarningSms(isLocale(org?.defaultLocale) ? org.defaultLocale : "sw", warnings);
    const ids: string[] = [];
    await db.$transaction(async (tx: Tx) => {
      for (const phone of phones) {
        const reference = `milkwarn:${asOf}:${phone}`;
        if (await tx.smsMessage.findFirst({ where: { organizationId: session.organizationId, reference }, select: { id: true } })) continue;
        const m = (await tx.smsMessage.create({ data: { organizationId: session.organizationId, toPhone: phone, body, reference }, select: { id: true } })) as { id: string };
        ids.push(m.id);
      }
      if (ids.length) await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "MILK_WARNING_SMS", entity: "SmsMessage", entityId: ids[0], label: asOf, changes: { texts: { old: 0, new: ids.length }, farmers: { old: 0, new: warnings.length } } });
    });
    if (!ids.length) return { ok: false, error: "models.alert.err.already" };
    after(async () => {
      for (const id of ids) await deliverSms(id);
    });
    revalidatePath("/models");
    return { ok: true, sent: ids.length };
  } catch (e) {
    console.error("Sending milk warnings failed:", e);
    return { ok: false, error: "models.alert.err.server" };
  }
}

// ───────────── scorecard experiment ─────────────

export type ScoreExperiment =
  | { ok: true; scored: number; bands: Record<"A" | "B" | "C" | "D" | "none", { base: number; custom: number }>; avg: { base: number | null; custom: number | null }; movers: { name: string; base: number; custom: number }[] }
  | { ok: false; error: Key };

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/** Re-score the shop's farmers with settings chosen on screen, next to the standard settings. Nothing is saved. */
export async function runScoreExperiment(raw: unknown): Promise<ScoreExperiment> {
  const session = await requireSection("models", { readsOnly: true });
  if (session.role !== "ADMIN" && session.role !== "CENTER_MANAGER") return { ok: false, error: "models.alert.err.role" };
  const r = (raw ?? {}) as Record<string, unknown>;
  const w = (r.weights ?? {}) as Record<string, unknown>;
  const weights = { tenure: num(w.tenure, 0, 100), regularity: num(w.regularity, 0, 100), stability: num(w.stability, 0, 100), quality: num(w.quality, 0, 100), income: num(w.income, 0, 100) };
  const tenureFullMonths = num(r.tenureFullMonths, 1, 36);
  const qualityFullShare = num(r.qualityFullShare, 0.3, 1);
  const bandA = num(r.bandA, 1, 100);
  const bandB = num(r.bandB, 1, 100);
  const total = Object.values(weights).reduce<number>((a, b) => a + (b ?? 0), 0);
  if (Object.values(weights).some((x) => x === null) || tenureFullMonths === null || qualityFullShare === null || bandA === null || bandB === null || total <= 0) return { ok: false, error: "playground.err.input" };
  if (!(bandA > bandB && bandB > DEFAULT_CONFIG.bands.C)) return { ok: false, error: "playground.err.bands" };
  const scale = 100 / total;
  const cfg: ScoreConfig = {
    ...DEFAULT_CONFIG,
    weights: { tenure: weights.tenure! * scale, regularity: weights.regularity! * scale, stability: weights.stability! * scale, quality: weights.quality! * scale, income: weights.income! * scale },
    tenureFullMonths,
    qualityFullShare,
    bands: { A: bandA, B: bandB, C: DEFAULT_CONFIG.bands.C },
  };
  try {
    const farmers = (await db.farmer.findMany({ where: { organizationId: session.organizationId }, select: { id: true, fullName: true }, take: 500 })) as { id: string; fullName: string }[];
    const ids = farmers.map((f) => f.id);
    const [base, custom] = await Promise.all([scoreFarmers(session.organizationId, ids), scoreFarmers(session.organizationId, ids, new Date(), cfg)]);
    const bands = { A: { base: 0, custom: 0 }, B: { base: 0, custom: 0 }, C: { base: 0, custom: 0 }, D: { base: 0, custom: 0 }, none: { base: 0, custom: 0 } };
    let sb = 0;
    let sc = 0;
    let n = 0;
    const movers: { name: string; base: number; custom: number }[] = [];
    for (const f of farmers) {
      const a = base.get(f.id);
      const b = custom.get(f.id);
      if (!a || !b) continue;
      bands[a.band ?? "none"].base++;
      bands[b.band ?? "none"].custom++;
      if (a.score !== null && b.score !== null) {
        n++;
        sb += a.score;
        sc += b.score;
        movers.push({ name: f.fullName, base: a.score, custom: b.score });
      }
    }
    movers.sort((x, y) => Math.abs(y.custom - y.base) - Math.abs(x.custom - x.base));
    const r1 = (x: number) => Math.round(x * 10) / 10;
    return { ok: true, scored: n, bands, avg: { base: n ? r1(sb / n) : null, custom: n ? r1(sc / n) : null }, movers: movers.slice(0, 6).map((m) => ({ name: m.name, base: r1(m.base), custom: r1(m.custom) })) };
  } catch (e) {
    console.error("Score experiment failed:", e);
    return { ok: false, error: "models.alert.err.server" };
  }
}
