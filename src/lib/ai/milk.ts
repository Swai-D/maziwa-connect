/**
 * Milk forecasting and early-warning signals. Pure functions, no database.
 *
 * Two small, explainable models that learn from the deliveries the platform already records:
 *  1. FORECAST: expected litres for the next 7 days, from a recency-weighted average of daily litres.
 *     It is always tested against the simple baseline "next week = last week" on the shop's own history;
 *     the page shows both errors, whichever wins.
 *  2. EARLY WARNING: a farmer's last 7 days against their own previous 4 weeks. A large, unusual drop
 *     points to a sick animal, a problem on the farm, or a farmer about to stop delivering.
 *
 * Neither makes a lending or insurance decision. They give the manager something to check.
 */

export const DAY_MS = 86_400_000;
export const HORIZON = 7;

/** Tuning values. Changed in one place; the backtest shows what they are worth. */
export const AI_CONFIG = {
  /** Forecast: weight of a day halves every this many days. */
  halfLifeDays: 7,
  /** Forecast and backtest need at least this many days since the first delivery. */
  minHistoryDays: 28,
  /** Backtest: number of weekly forecast origins. */
  backtestWeeks: 8,
  warning: {
    baselineWeeks: 4,
    /** Flag when last week is at least this share below the baseline. */
    minDrop: 0.3,
    /** ... and at least this many standard deviations below it (weekly variation, floored). */
    minZ: 2,
    /** The farmer must have averaged at least this many litres a week in the baseline (ignores tiny volumes). */
    minBaselineWeekLitres: 35,
    /** Variation is never taken below this share of the baseline, so very steady farmers are not flagged for noise. */
    sdFloor: 0.1,
    highDrop: 0.5,
  },
};

export const dayIndex = (d: string) => Math.floor(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
export const dayString = (i: number) => new Date(i * DAY_MS).toISOString().slice(0, 10);

export type Row = { farmerId: string; date: string; litres: number };

/** Daily litres per farmer, ending at `asOf`, oldest first, with 0 for days without a delivery. */
export function buildSeries(rows: Row[], asOf: string, days: number): Map<string, number[]> {
  const end = dayIndex(asOf);
  const out = new Map<string, number[]>();
  for (const r of rows) {
    const k = end - dayIndex(r.date);
    if (k < 0 || k >= days || !Number.isFinite(r.litres) || r.litres < 0) continue;
    let s = out.get(r.farmerId);
    if (!s) out.set(r.farmerId, (s = new Array<number>(days).fill(0)));
    s[days - 1 - k] += r.litres;
  }
  return out;
}

/** Days from the first non-zero day to the end of the series. */
export const historyDays = (s: number[]) => {
  const i = s.findIndex((x) => x > 0);
  return i < 0 ? 0 : s.length - i;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Model: recency-weighted average of daily litres, times the horizon. */
export function forecastLevel(daily: number[], cfg = AI_CONFIG): number {
  const first = daily.findIndex((x) => x > 0);
  if (first < 0) return 0;
  const h = daily.slice(first);
  const lambda = Math.pow(0.5, 1 / cfg.halfLifeDays);
  let w = 1;
  let num = 0;
  let den = 0;
  for (let i = h.length - 1; i >= 0; i--) {
    num += w * h[i];
    den += w;
    w *= lambda;
  }
  return num / den;
}
export const forecastWeek = (daily: number[], cfg = AI_CONFIG) => forecastLevel(daily, cfg) * HORIZON;
/** Baseline: next week will be the same as the last week. */
export const baselineWeek = (daily: number[]) => sum(daily.slice(-HORIZON));

export type Backtest = {
  /** Farmer-weeks tested. */
  n: number;
  farmers: number;
  weeks: number;
  /** Weighted absolute percentage error: total absolute error divided by total litres. Lower is better. */
  wapeModel: number | null;
  wapeBaseline: number | null;
  /** Same, for the whole shop's weekly total (errors of farmers partly cancel out). */
  shopWapeModel: number | null;
  shopWapeBaseline: number | null;
  /** Share of error removed against the baseline: 0.2 = 20% fewer litres wrong. Negative if the model is worse. */
  improvement: number | null;
  verdict: "BETTER" | "SIMILAR" | "WORSE" | "TOO_LITTLE_DATA";
};

/** Rolling-origin test: stand at a past Sunday, forecast the next 7 days, compare with what happened. Uses only data before the origin. */
export function backtest(series: Map<string, number[]>, cfg = AI_CONFIG): Backtest {
  let n = 0;
  let actual = 0;
  let errM = 0;
  let errB = 0;
  const farmers = new Set<string>();
  const shop: { a: number; m: number; b: number }[] = Array.from({ length: cfg.backtestWeeks }, () => ({ a: 0, m: 0, b: 0 }));
  for (const [id, s] of series) {
    for (let w = 0; w < cfg.backtestWeeks; w++) {
      const cut = s.length - HORIZON * (w + 1); // forecast origin: data before `cut` is visible
      if (cut < cfg.minHistoryDays) continue;
      const past = s.slice(0, cut);
      if (historyDays(past) < cfg.minHistoryDays) continue;
      const truth = sum(s.slice(cut, cut + HORIZON));
      const m = forecastWeek(past, cfg);
      const b = baselineWeek(past);
      n++;
      actual += truth;
      errM += Math.abs(m - truth);
      errB += Math.abs(b - truth);
      farmers.add(id);
      const sh = shop[cfg.backtestWeeks - 1 - w];
      sh.a += truth;
      sh.m += m;
      sh.b += b;
    }
  }
  if (n < 30 || actual <= 0) return { n, farmers: farmers.size, weeks: cfg.backtestWeeks, wapeModel: null, wapeBaseline: null, shopWapeModel: null, shopWapeBaseline: null, improvement: null, verdict: "TOO_LITTLE_DATA" };
  const shopA = sum(shop.map((x) => x.a));
  const wapeModel = errM / actual;
  const wapeBaseline = errB / actual;
  const improvement = wapeBaseline > 0 ? (wapeBaseline - wapeModel) / wapeBaseline : 0;
  return {
    n,
    farmers: farmers.size,
    weeks: cfg.backtestWeeks,
    wapeModel,
    wapeBaseline,
    shopWapeModel: shopA > 0 ? sum(shop.map((x) => Math.abs(x.m - x.a))) / shopA : null,
    shopWapeBaseline: shopA > 0 ? sum(shop.map((x) => Math.abs(x.b - x.a))) / shopA : null,
    improvement,
    verdict: improvement >= 0.03 ? "BETTER" : improvement <= -0.03 ? "WORSE" : "SIMILAR",
  };
}

export type Warning = { farmerId: string; lastWeek: number; baselineWeek: number; drop: number; z: number; level: "HIGH" | "MEDIUM" };

/** Last 7 days against the farmer's own previous weeks. Null when there is not enough history or no unusual drop. */
export function detectDrop(farmerId: string, daily: number[], cfg = AI_CONFIG): Warning | null {
  const bw = cfg.warning.baselineWeeks;
  const need = HORIZON * (bw + 1);
  if (daily.length < need || historyDays(daily) < need) return null;
  const weeks: number[] = [];
  for (let w = 0; w <= bw; w++) weeks.unshift(sum(daily.slice(daily.length - HORIZON * (w + 1), daily.length - HORIZON * w)));
  const last = weeks[bw];
  const base = weeks.slice(0, bw);
  const mean = sum(base) / bw;
  if (mean < cfg.warning.minBaselineWeekLitres) return null;
  const sd = Math.max(Math.sqrt(sum(base.map((x) => (x - mean) ** 2)) / (bw - 1)), cfg.warning.sdFloor * mean);
  const drop = 1 - last / mean;
  const z = (mean - last) / sd;
  if (drop < cfg.warning.minDrop || z < cfg.warning.minZ) return null;
  return { farmerId, lastWeek: last, baselineWeek: mean, drop, z, level: drop >= cfg.warning.highDrop ? "HIGH" : "MEDIUM" };
}

export function detectAll(series: Map<string, number[]>, cfg = AI_CONFIG): Warning[] {
  const out: Warning[] = [];
  for (const [id, s] of series) {
    const w = detectDrop(id, s, cfg);
    if (w) out.push(w);
  }
  return out.sort((a, b) => b.drop - a.drop);
}

// ───────────── simulated check of the early warning (no real labels exist yet) ─────────────

/** Small deterministic random generator so the simulation gives the same numbers every time. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Simulation = { farmers: number; dropShare: number; caught: number; falseAlarms: number; recall: number; falseAlarmRate: number };

/** 400 invented farmers with realistic day-to-day noise; half get a real drop in the last week. Shows what the thresholds catch and how often they cry wolf. */
export function simulateEarlyWarning(dropShare = 0.4, farmers = 400, cfg = AI_CONFIG): Simulation {
  const r = rng(7);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const days = 60;
  let caught = 0;
  let falseAlarms = 0;
  let sick = 0;
  let healthy = 0;
  for (let f = 0; f < farmers; f++) {
    const level = 4 + r() * 26; // litres a day
    const noise = 0.08 + r() * 0.17; // day-to-day variation
    const skip = r() * 0.1; // share of days without delivery
    const hasDrop = f % 2 === 0;
    const s = Array.from({ length: days }, (_, i) => {
      if (r() < skip) return 0;
      const base = level * Math.max(0, 1 + noise * gauss());
      return hasDrop && i >= days - HORIZON ? base * (1 - dropShare) : base;
    });
    const w = detectDrop(String(f), s, cfg);
    if (hasDrop) {
      sick++;
      if (w) caught++;
    } else {
      healthy++;
      if (w) falseAlarms++;
    }
  }
  return { farmers, dropShare, caught, falseAlarms, recall: sick ? caught / sick : 0, falseAlarmRate: healthy ? falseAlarms / healthy : 0 };
}

/** An invented shop for demonstrations when a real shop has too little history: weekly rhythm, slow trends, noise, and a few farmers whose milk drops in the last week. */
export function simulateShop(farmers = 150, days = 120, seed = 11): Map<string, number[]> {
  const r = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const out = new Map<string, number[]>();
  for (let f = 0; f < farmers; f++) {
    const level = 4 + r() * 26;
    const noise = 0.06 + r() * 0.16;
    const skip = r() * 0.08;
    const trend = (r() - 0.5) * 0.002;
    const phase = r() * 7;
    const drops = r() < 0.1;
    const s = Array.from({ length: days }, (_, i) => {
      if (r() < skip) return 0;
      const weekly = 1 + 0.05 * Math.sin(((i + phase) / 7) * 2 * Math.PI);
      const base = level * (1 + trend * i) * weekly * Math.max(0, 1 + noise * gauss());
      return Math.round((drops && i >= days - HORIZON ? base * (0.35 + r() * 0.3) : base) * 10) / 10;
    });
    out.set(`sim-${String(f + 1).padStart(3, "0")}`, s);
  }
  return out;
}
