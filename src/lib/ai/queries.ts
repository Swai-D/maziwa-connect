import { db } from "@/lib/db";
import { eatDay } from "@/lib/statements/core";
import { AI_CONFIG, HORIZON, backtest, buildSeries, dayIndex, dayString, detectAll, detectDrop, forecastLevel, historyDays, type Backtest, type Warning } from "./milk";

const WINDOW = 120;
const SHOWN = 28;

export type MilkInsights = {
  asOf: string;
  farmersModelled: number;
  backtest: Backtest;
  /** Shop total litres per day for the last 28 days, and the forecast for the next 7. */
  chart: { dates: string[]; actual: number[]; forecast: number[] };
  lastWeek: number;
  nextWeek: number;
  warnings: (Warning & { name: string; code: string })[];
};

/** Everything the AI page shows about this shop's milk, from two queries. Read-only, one organisation. */
export async function loadSeries(organizationId: string, now = new Date()) {
  const asOf = eatDay(now);
  const since = new Date(now.getTime() - (WINDOW + 1) * 86_400_000);
  const rows = (await db.delivery.findMany({
    where: { organizationId, status: { notIn: ["DRAFT", "REJECTED"] }, createdAt: { gte: since } },
    select: { farmerId: true, createdAt: true, litres: true },
  })) as { farmerId: string; createdAt: Date; litres: unknown }[];
  const series = buildSeries(rows.map((r) => ({ farmerId: r.farmerId, date: eatDay(r.createdAt), litres: Number(r.litres) })), asOf, WINDOW);
  return { asOf, series };
}

/** Every farmer of the shop with an early warning, biggest drop first, with names. */
export async function getWarnings(organizationId: string, now = new Date()) {
  const { asOf, series } = await loadSeries(organizationId, now);
  const warns = detectAll(series);
  const people = warns.length
    ? ((await db.farmer.findMany({ where: { organizationId, id: { in: warns.map((w) => w.farmerId) } }, select: { id: true, fullName: true, code: true } })) as { id: string; fullName: string; code: string }[])
    : [];
  const byId = new Map(people.map((p) => [p.id, p]));
  return { asOf, warnings: warns.map((w) => ({ ...w, name: byId.get(w.farmerId)?.fullName ?? "?", code: byId.get(w.farmerId)?.code ?? "" })) };
}

export async function getMilkInsights(organizationId: string, now = new Date()): Promise<MilkInsights> {
  const { asOf, series } = await loadSeries(organizationId, now);

  const modelled = [...series.values()].filter((s) => historyDays(s) >= AI_CONFIG.minHistoryDays);
  const shop = new Array<number>(WINDOW).fill(0);
  for (const s of series.values()) s.forEach((v, i) => (shop[i] += v));
  const perDay = modelled.reduce((a, s) => a + forecastLevel(s), 0);
  const end = dayIndex(asOf);
  const dates = Array.from({ length: SHOWN + HORIZON }, (_, i) => dayString(end - SHOWN + 1 + i));
  const actual = shop.slice(-SHOWN).map((v) => Math.round(v * 10) / 10);

  const warns = detectAll(series).slice(0, 10);
  const people = warns.length
    ? ((await db.farmer.findMany({ where: { organizationId, id: { in: warns.map((w) => w.farmerId) } }, select: { id: true, fullName: true, code: true } })) as { id: string; fullName: string; code: string }[])
    : [];
  const byId = new Map(people.map((p) => [p.id, p]));

  return {
    asOf,
    farmersModelled: modelled.length,
    backtest: backtest(series),
    chart: { dates, actual, forecast: Array.from({ length: HORIZON }, () => Math.round(perDay * 10) / 10) },
    lastWeek: Math.round(shop.slice(-HORIZON).reduce((a, b) => a + b, 0)),
    nextWeek: Math.round(perDay * HORIZON),
    warnings: warns.map((w) => ({ ...w, name: byId.get(w.farmerId)?.fullName ?? "?", code: byId.get(w.farmerId)?.code ?? "" })),
  };
}

/** The early-warning signal for one farmer of one organisation (null when there is none or not enough history). */
export async function getFarmerSignal(organizationId: string, farmerId: string, now = new Date()): Promise<Warning | null> {
  const asOf = eatDay(now);
  const since = new Date(now.getTime() - (WINDOW + 1) * 86_400_000);
  const rows = (await db.delivery.findMany({
    where: { organizationId, farmerId, status: { notIn: ["DRAFT", "REJECTED"] }, createdAt: { gte: since } },
    select: { farmerId: true, createdAt: true, litres: true },
  })) as { farmerId: string; createdAt: Date; litres: unknown }[];
  const s = buildSeries(rows.map((r) => ({ farmerId, date: eatDay(r.createdAt), litres: Number(r.litres) })), asOf, WINDOW).get(farmerId);
  return s ? detectDrop(farmerId, s) : null;
}

export type PlaygroundData = { asOf: string; series: Record<string, number[]>; names: Record<string, string> };

/** The shop's daily litres per farmer (the 400 biggest producers with at least a month of history), for the playground to re-run in the browser. */
export async function getPlaygroundData(organizationId: string, now = new Date()): Promise<PlaygroundData> {
  const { asOf, series } = await loadSeries(organizationId, now);
  const picked = [...series.entries()]
    .filter(([, s]) => historyDays(s) >= AI_CONFIG.minHistoryDays)
    .sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0))
    .slice(0, 400);
  const people = picked.length
    ? ((await db.farmer.findMany({ where: { organizationId, id: { in: picked.map(([id]) => id) } }, select: { id: true, fullName: true } })) as { id: string; fullName: string }[])
    : [];
  const names = Object.fromEntries(people.map((p) => [p.id, p.fullName]));
  return { asOf, series: Object.fromEntries(picked.map(([id, s]) => [id, s.map((v) => Math.round(v * 10) / 10)])), names };
}
