"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { AI_CONFIG, backtest, detectAll, forecastWeek, historyDays, simulateEarlyWarning, simulateShop } from "@/lib/ai/milk";
import { runScoreExperiment, type ScoreExperiment } from "@/lib/ai/actions";
import { DEFAULT_CONFIG } from "@/lib/scoring/core";

type Decile = { loans: number; defaults: number };
export type PlaygroundProps = {
  shop: { series: Record<string, number[]>; names: Record<string, string> };
  canScore: boolean;
  loans: { honest: Decile[]; leaky: Decile[] };
};

const n0 = (n: number) => n.toLocaleString("en-US");
const pc = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;

function Slider({ label, help, value, min, max, step, onChange, fmt, std }: { label: string; help?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string; std?: number }) {
  const t = useT();
  const f = fmt ?? String;
  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between small">
        <label>{label}</label>
        <span><b>{f(value)}</b>{std !== undefined && value !== std && <span className="text-muted"> ({t("playground.standard")}: {f(std)})</span>}</span>
      </div>
      <input type="range" className="form-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      {help && <div className="text-muted small">{help}</div>}
    </div>
  );
}

function Delta({ now, base, lowerIsBetter = false, fmt }: { now: number; base: number; lowerIsBetter?: boolean; fmt: (v: number) => string }) {
  const d = now - base;
  if (Math.abs(d) < 1e-9) return null;
  const good = lowerIsBetter ? d < 0 : d > 0;
  return <span className={`small ms-2 text-${good ? "success" : "danger"}`}>{d > 0 ? "▲" : "▼"} {fmt(Math.abs(d))}</span>;
}

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="col-6 col-lg-4 mb-3">
      <div className="text-muted small">{label}</div>
      <div className="fs-5 fw-semibold">{children}</div>
    </div>
  );
}

export default function Playground({ shop, canScore, loans }: PlaygroundProps) {
  const t = useT();
  const [tab, setTab] = useState<"milk" | "score" | "loans">("milk");

  return (
    <div className="card dx-card">
      <div className="card-body">
        <h5 className="card-title">{t("playground.title")}</h5>
        <p className="text-muted">{t("playground.intro")}</p>
        <ul className="nav nav-pills mb-3">
          {((canScore ? ["milk", "score", "loans"] : ["milk", "loans"]) as ("milk" | "score" | "loans")[]).map((k) => (
            <li className="nav-item" key={k}>
              <button type="button" className={`nav-link ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{t(`playground.tab.${k}` as "playground.tab.milk")}</button>
            </li>
          ))}
        </ul>
        {tab === "milk" && <MilkTab shop={shop} />}
        {tab === "score" && canScore && <ScoreTab />}
        {tab === "loans" && <LoansTab loans={loans} />}
      </div>
    </div>
  );
}

// ───────────── milk forecast and warnings ─────────────

const M0 = { halfLife: AI_CONFIG.halfLifeDays, minDrop: AI_CONFIG.warning.minDrop, minZ: AI_CONFIG.warning.minZ, weeks: AI_CONFIG.warning.baselineWeeks, simDrop: 0.4 };

function MilkTab({ shop }: { shop: PlaygroundProps["shop"] }) {
  const t = useT();
  const [p, setP] = useState(M0);
  const realSeries = useMemo(() => new Map(Object.entries(shop.series)), [shop]);
  const realBt = useMemo(() => backtest(realSeries), [realSeries]);
  const realOk = realBt.verdict !== "TOO_LITTLE_DATA";
  const [source, setSource] = useState<"shop" | "sim">(realOk ? "shop" : "sim");
  const simSeries = useMemo(() => simulateShop(), []);
  const series = source === "shop" ? realSeries : simSeries;
  const nameOf = (id: string) => (source === "shop" ? shop.names[id] ?? id : id.replace("sim-", "Farmer "));

  const cfgOf = (x: typeof M0) => ({ ...AI_CONFIG, halfLifeDays: x.halfLife, warning: { ...AI_CONFIG.warning, minDrop: x.minDrop, minZ: x.minZ, baselineWeeks: x.weeks } });
  const run = (x: typeof M0) => {
    const cfg = cfgOf(x);
    const modelled = [...series.values()].filter((s) => historyDays(s) >= cfg.minHistoryDays);
    return { bt: backtest(series, cfg), warns: detectAll(series, cfg), next: modelled.reduce((a, s) => a + forecastWeek(s, cfg), 0), sim: simulateEarlyWarning(x.simDrop, 400, cfg), farmers: modelled.length };
  };
  const cur = useMemo(() => run(p), [p, series]); // eslint-disable-line react-hooks/exhaustive-deps
  const std = useMemo(() => run(M0), [series]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof M0) => (v: number) => setP((o) => ({ ...o, [k]: v }));

  return (
    <div className="row g-4">
      <div className="col-lg-5">
        <div className="mb-3">
          <div className="small fw-semibold mb-1">{t("playground.data")}</div>
          <div className="btn-group btn-group-sm" role="group">
            <button type="button" className={`btn btn-outline-primary ${source === "shop" ? "active" : ""}`} disabled={!realOk} onClick={() => setSource("shop")}>{t("playground.dataShop")}</button>
            <button type="button" className={`btn btn-outline-primary ${source === "sim" ? "active" : ""}`} onClick={() => setSource("sim")}>{t("playground.dataSim")}</button>
          </div>
          {!realOk && <div className="text-muted small mt-1">{t("playground.shopTooLittle")}</div>}
          <div className="text-muted small mt-1">{t("playground.farmersUsed", { n: n0(cur.farmers) })}</div>
        </div>
        <Slider label={t("playground.halfLife")} help={t("playground.halfLifeHelp")} value={p.halfLife} min={2} max={30} step={1} onChange={set("halfLife")} std={M0.halfLife} />
        <Slider label={t("playground.minDrop")} help={t("playground.minDropHelp")} value={p.minDrop} min={0.1} max={0.7} step={0.05} onChange={set("minDrop")} fmt={(v) => pc(v, 0)} std={M0.minDrop} />
        <Slider label={t("playground.minZ")} help={t("playground.minZHelp")} value={p.minZ} min={0.5} max={4} step={0.5} onChange={set("minZ")} std={M0.minZ} />
        <Slider label={t("playground.baselineWeeks")} value={p.weeks} min={2} max={8} step={1} onChange={set("weeks")} std={M0.weeks} />
        <Slider label={t("playground.simDrop")} value={p.simDrop} min={0.2} max={0.7} step={0.05} onChange={set("simDrop")} fmt={(v) => pc(v, 0)} std={M0.simDrop} />
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setP(M0)}>{t("playground.reset")}</button>
      </div>
      <div className="col-lg-7">
        <div className="row">
          <Metric label={`${t("playground.resultForecast")}: ${t("playground.resultModel")}`}>
            {cur.bt.wapeModel === null ? "–" : <>{pc(cur.bt.wapeModel)}{std.bt.wapeModel !== null && <Delta now={cur.bt.wapeModel} base={std.bt.wapeModel} lowerIsBetter fmt={(v) => pc(v)} />}</>}
          </Metric>
          <Metric label={`${t("playground.resultForecast")}: ${t("playground.resultBase")}`}>{cur.bt.wapeBaseline === null ? "–" : pc(cur.bt.wapeBaseline)}</Metric>
          <Metric label={t("playground.resultNext")}>{n0(Math.round(cur.next))} L<Delta now={cur.next} base={std.next} fmt={(v) => `${n0(Math.round(v))} L`} /></Metric>
          <Metric label={t("playground.resultWarn")}>{cur.warns.length}<Delta now={cur.warns.length} base={std.warns.length} fmt={String} /></Metric>
          <Metric label={t("playground.resultCatch")}>{pc(cur.sim.recall, 0)}<Delta now={cur.sim.recall} base={std.sim.recall} fmt={(v) => pc(v, 0)} /></Metric>
          <Metric label={t("playground.resultFalse")}>{pc(cur.sim.falseAlarmRate)}<Delta now={cur.sim.falseAlarmRate} base={std.sim.falseAlarmRate} lowerIsBetter fmt={(v) => pc(v)} /></Metric>
        </div>
        <div className="alert alert-light border small">{t("playground.tradeoff")}</div>
        {cur.warns.length === 0 ? (
          <p className="text-muted">{t("playground.noWarnings")}</p>
        ) : (
          cur.warns.slice(0, 6).map((w) => (
            <div key={w.farmerId} className="d-flex justify-content-between border-bottom py-1 small">
              <span className="fw-semibold">{nameOf(w.farmerId)}</span>
              <span className="text-muted">-{Math.round(w.drop * 100)}% · {n0(Math.round(w.lastWeek))} L / {n0(Math.round(w.baselineWeek))} L</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ───────────── credit scorecard ─────────────

const S0 = { ...DEFAULT_CONFIG.weights, tenureFullMonths: DEFAULT_CONFIG.tenureFullMonths, qualityFullShare: DEFAULT_CONFIG.qualityFullShare, bandA: DEFAULT_CONFIG.bands.A, bandB: DEFAULT_CONFIG.bands.B };
const PARTS = ["tenure", "regularity", "stability", "quality", "income"] as const;

function ScoreTab() {
  const t = useT();
  const [p, setP] = useState(S0);
  const [res, setRes] = useState<ScoreExperiment | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof S0) => (v: number) => setP((o) => ({ ...o, [k]: v }));
  const total = PARTS.reduce((a, k) => a + p[k], 0);

  useEffect(() => {
    const id = setTimeout(() => {
      start(async () => {
        setRes(await runScoreExperiment({ weights: { tenure: p.tenure, regularity: p.regularity, stability: p.stability, quality: p.quality, income: p.income }, tenureFullMonths: p.tenureFullMonths, qualityFullShare: p.qualityFullShare, bandA: p.bandA, bandB: p.bandB }));
      });
    }, 350);
    return () => clearTimeout(id);
  }, [p]);

  return (
    <div className="row g-4">
      <div className="col-lg-5">
        <div className="small fw-semibold mb-2">{t("playground.wPart")}</div>
        {PARTS.map((k) => (
          <Slider key={k} label={t(`models.p_${k}` as "models.p_tenure")} value={p[k]} min={0} max={50} step={5} onChange={set(k)} std={S0[k]} />
        ))}
        <div className="text-muted small mb-3">{t("playground.wTotal", { n: total })}</div>
        <Slider label={t("playground.tenureMonths")} value={p.tenureFullMonths} min={3} max={24} step={1} onChange={set("tenureFullMonths")} std={S0.tenureFullMonths} />
        <Slider label={t("playground.qualityShare")} value={p.qualityFullShare} min={0.5} max={1} step={0.05} onChange={set("qualityFullShare")} fmt={(v) => pc(v, 0)} std={S0.qualityFullShare} />
        <Slider label={t("playground.bandA")} value={p.bandA} min={60} max={95} step={1} onChange={set("bandA")} std={S0.bandA} />
        <Slider label={t("playground.bandB")} value={p.bandB} min={51} max={90} step={1} onChange={set("bandB")} std={S0.bandB} />
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setP(S0)}>{t("playground.reset")}</button>
      </div>
      <div className="col-lg-7">
        {pending && !res && <p className="text-muted">{t("playground.running")}</p>}
        {res && !res.ok && <div className="alert alert-warning">{t(res.error)}</div>}
        {res && res.ok && (res.scored === 0 ? <p className="text-muted">{t("playground.scoreNone")}</p> : (
          <div className={pending ? "opacity-50" : undefined}>
            <div className="row">
              <Metric label={t("playground.scoreFarmers", { n: n0(res.scored) })}>
                {res.avg.custom}
                {res.avg.base !== null && res.avg.custom !== null && <Delta now={res.avg.custom} base={res.avg.base} fmt={(v) => v.toFixed(1)} />}
                <span className="small text-muted fw-normal"> {t("playground.scoreAvg")}</span>
              </Metric>
            </div>
            <div className="small fw-semibold mb-1">{t("playground.scoreBands")}</div>
            <table className="table table-sm mb-3">
              <thead><tr><th /><th className="text-end">{t("playground.standard")}</th><th className="text-end">→</th></tr></thead>
              <tbody>
                {(["A", "B", "C", "D", "none"] as const).map((b) => (
                  <tr key={b}>
                    <td>{b === "none" ? t("playground.bandNone") : b}</td>
                    <td className="text-end text-muted">{res.bands[b].base}</td>
                    <td className="text-end fw-semibold">{res.bands[b].custom}<Delta now={res.bands[b].custom} base={res.bands[b].base} fmt={String} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="small fw-semibold mb-1">{t("playground.scoreMovers")}</div>
            {res.movers.map((m) => (
              <div key={m.name} className="d-flex justify-content-between border-bottom py-1 small">
                <span>{m.name}</span>
                <span className="text-muted">{m.base} → <b className={m.custom >= m.base ? "text-success" : "text-danger"}>{m.custom}</b></span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ───────────── loan risk cut-off (from the real test table) ─────────────

function LoansTab({ loans }: { loans: PlaygroundProps["loans"] }) {
  const t = useT();
  const [deciles, setDeciles] = useState(1);
  const calc = (d: Decile[]) => {
    const all = d.reduce((a, x) => a + x.loans, 0);
    const defs = d.reduce((a, x) => a + x.defaults, 0);
    const fl = d.slice(0, deciles).reduce((a, x) => a + x.loans, 0);
    const caught = d.slice(0, deciles).reduce((a, x) => a + x.defaults, 0);
    return { all, defs, flagged: fl, caught, falseAlarms: fl - caught, recall: defs ? caught / defs : 0, precision: fl ? caught / fl : 0, random: fl / all };
  };
  const h = calc(loans.honest);
  const l = calc(loans.leaky);
  return (
    <div className="row g-4">
      <div className="col-lg-5">
        <p className="text-muted small">{t("playground.loansIntro", { n: n0(h.all), d: n0(h.defs) })}</p>
        <Slider label={t("playground.flagShare")} value={deciles} min={1} max={5} step={1} onChange={setDeciles} fmt={(v) => `${v * 10}%`} />
      </div>
      <div className="col-lg-7">
        <div className="row">
          <Metric label={t("playground.loansCaught")}>{n0(h.caught)} / {n0(h.defs)} <span className="small text-muted">({pc(h.recall, 0)})</span></Metric>
          <Metric label={t("playground.loansFalse")}>{n0(h.falseAlarms)}</Metric>
          <Metric label={t("playground.loansPrecision")}>{pc(h.precision)}</Metric>
          <Metric label={t("playground.loansRandom")}>{pc(h.random, 0)}</Metric>
        </div>
        <div className="alert alert-light border small mb-0 text-danger">
          {t("playground.loansLeaky")}: {pc(l.recall, 0)} {t("playground.loansCaught").toLowerCase()}, {n0(l.falseAlarms)} {t("playground.loansFalse").toLowerCase()}
        </div>
      </div>
    </div>
  );
}
