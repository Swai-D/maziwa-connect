import { describe, expect, it } from "vitest";
import { backtest, baselineWeek, buildSeries, detectDrop, forecastLevel, forecastWeek, historyDays, simulateEarlyWarning, simulateShop, dayString, detectAll } from "./milk";

const flat = (n: number, v: number) => new Array<number>(n).fill(v);

describe("forecast", () => {
  it("a steady farmer is forecast at the steady level", () => {
    expect(forecastLevel(flat(40, 10))).toBeCloseTo(10, 6);
    expect(forecastWeek(flat(40, 10))).toBeCloseTo(70, 6);
  });
  it("recent days weigh more than old days", () => {
    const rising = [...flat(30, 5), ...flat(10, 15)];
    expect(forecastLevel(rising)).toBeGreaterThan(forecastLevel(flat(40, 5)));
    expect(forecastLevel(rising)).toBeLessThan(15);
  });
  it("leading empty days before the first delivery do not drag the level down", () => {
    expect(forecastLevel([...flat(20, 0), ...flat(20, 8)])).toBeCloseTo(8, 6);
  });
  it("baseline is last week's total", () => {
    expect(baselineWeek([...flat(10, 1), ...flat(7, 3)])).toBe(21);
  });
});

describe("series", () => {
  it("fills missing days with zero and sums same-day deliveries", () => {
    const s = buildSeries(
      [{ farmerId: "a", date: "2026-11-30", litres: 4 }, { farmerId: "a", date: "2026-11-30", litres: 6 }, { farmerId: "a", date: "2026-11-28", litres: 5 }, { farmerId: "a", date: "2026-10-01", litres: 9 }],
      "2026-11-30",
      5,
    );
    expect(s.get("a")).toEqual([0, 0, 5, 0, 10]);
    expect(historyDays(s.get("a")!)).toBe(3);
  });
  it("ignores future days and bad numbers", () => {
    const s = buildSeries([{ farmerId: "a", date: "2026-12-05", litres: 4 }, { farmerId: "a", date: "2026-11-30", litres: NaN }], "2026-11-30", 5);
    expect(s.size).toBe(0);
  });
  it("day helpers round-trip", () => expect(dayString(Math.floor(Date.parse("2026-12-01T00:00:00Z") / 86_400_000))).toBe("2026-12-01"));
});

describe("backtest", () => {
  it("says too little data for a new shop", () => {
    expect(backtest(new Map([["a", flat(20, 5)]])).verdict).toBe("TOO_LITTLE_DATA");
  });
  it("the model is not worse than the baseline on noisy steady farmers", () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const m = new Map<string, number[]>();
    for (let f = 0; f < 60; f++) m.set(`f${f}`, Array.from({ length: 90 }, () => 10 * (0.6 + 0.8 * rnd())));
    const b = backtest(m);
    expect(b.n).toBeGreaterThan(400);
    expect(b.wapeModel!).toBeLessThan(b.wapeBaseline!); // averaging more days beats copying one noisy week
    expect(b.verdict).toBe("BETTER");
  });
  it("only uses data before the forecast origin", () => {
    // A huge spike in the very last week must not change the earlier origins' forecasts.
    const many = (v: number[]) => new Map(Array.from({ length: 5 }, (_, i) => [`x${i}`, v] as [string, number[]]));
    const a = many(flat(90, 10));
    const b = many([...flat(83, 10), ...flat(7, 1000)]);
    expect(backtest(a).wapeModel!).toBeCloseTo(0, 9);
    expect(backtest(b).n).toBe(backtest(a).n);
    // Only the origin that can see the spike week as "truth" is wrong; the 7 earlier origins stay perfect.
    expect(backtest(b).wapeModel!).toBeGreaterThan(0.9);
  });
});

describe("early warning", () => {
  const steady = (v: number) => flat(60, v);
  it("flags a sharp drop in the last week", () => {
    const s = [...steady(10).slice(0, 53), ...flat(7, 4)];
    const w = detectDrop("a", s)!;
    expect(w.drop).toBeCloseTo(0.6, 2);
    expect(w.level).toBe("HIGH");
  });
  it("does not flag a normal week", () => {
    expect(detectDrop("a", steady(10))).toBeNull();
  });
  it("ignores tiny producers and short histories", () => {
    expect(detectDrop("a", [...flat(53, 1), ...flat(7, 0)])).toBeNull();
    expect(detectDrop("a", [...flat(30, 0), ...flat(30, 10)].slice(30).concat(flat(0, 0)))).toBeNull();
  });
  it("a farmer who stopped delivering is flagged", () => {
    expect(detectDrop("a", [...flat(53, 12), ...flat(7, 0)])?.drop).toBe(1);
  });
});

describe("simulated check", () => {
  it("catches most real drops and rarely cries wolf", () => {
    const s = simulateEarlyWarning(0.4);
    expect(s.recall).toBeGreaterThan(0.6);
    expect(s.falseAlarmRate).toBeLessThan(0.1);
  });
  it("is deterministic", () => expect(simulateEarlyWarning(0.4)).toEqual(simulateEarlyWarning(0.4)));
});

describe("simulated shop", () => {
  it("is deterministic and has enough history to test", () => {
    const a = simulateShop();
    expect([...a.entries()]).toEqual([...simulateShop().entries()]);
    expect(backtest(a).verdict).not.toBe("TOO_LITTLE_DATA");
  });
  it("contains some farmers with a recent drop", () => {
    const n = detectAll(simulateShop()).length;
    expect(n).toBeGreaterThan(3);
    expect(n).toBeLessThan(40);
  });
});
