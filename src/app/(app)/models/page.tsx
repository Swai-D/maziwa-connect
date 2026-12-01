import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { DEFAULT_CONFIG as S } from "@/lib/scoring/core";
import { DEFAULT_PRODUCT as P } from "@/lib/insurance/core";
import sources from "../../../../content/ai/data_sources.json";
import card from "../../../../content/ai/credit_benchmark.json";
import metrics from "../../../../content/ai/credit_metrics.json";
import PageTitle from "../PageTitle";
import Link from "next/link";
import { getMilkInsights } from "@/lib/ai/queries";
import { simulateEarlyWarning } from "@/lib/ai/milk";
import ForecastChart from "./ForecastChart";
import ModelCharts from "./ModelCharts";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("models.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

const n0 = (n: number) => n.toLocaleString("en-US");
const f2 = (n: number) => n.toFixed(2);
const pc = (n: number) => `${(n * 100).toFixed(1)}%`;

type M = { roc_auc: number; pr_auc: number; ks: number; top_decile_capture: number; roc_auc_95ci?: number[] };
const ts = metrics.time_split as unknown as Record<string, M>;

export default async function ModelsPage() {
  const session = await requireSection("models", { readsOnly: true });
  const { t } = await getT();
  const A = card.sets.A_all_columns_incl_suspected_leakage;
  const C = card.sets.C_origination_no_calendar;
  const cf = C.confusion_top_10pct_flagged;
  const rows: { key: "A" | "B" | "C" | "D" | "C_lr"; m: M }[] = [
    { key: "A", m: ts.A_all_columns_incl_suspected_leakage },
    { key: "B", m: ts.B_origination_only },
    { key: "C", m: ts.C_origination_no_calendar },
    { key: "D", m: ts.D_loan_terms_only_no_history },
    { key: "C_lr", m: ts.C_logistic_baseline },
  ];
  const parts = [
    { k: "tenure", pts: S.weights.tenure, w: t("models.w_tenure", { n: S.tenureFullMonths }) },
    { k: "regularity", pts: S.weights.regularity, w: t("models.w_regularity", { n: Math.round(S.regularityFullRatio * 100), days: S.windowDays }) },
    { k: "stability", pts: S.weights.stability, w: t("models.w_stability", { n: Math.round(S.stability.cvFull * 100), m: S.stability.minMonths }) },
    { k: "quality", pts: S.weights.quality, w: t("models.w_quality", { n: Math.round(S.qualityFullShare * 100) }) },
    { k: "income", pts: S.weights.income, w: t("models.w_income", { n: n0(S.income.full), z: n0(S.income.zero) }) },
  ] as const;
  const stages = [
    { k: "rm1", tone: "success", label: t("models.live") },
    { k: "rm2", tone: "success", label: t("models.live") },
    { k: "rm3", tone: "success", label: t("models.live") },
    { k: "rm4", tone: "secondary", label: t("models.later") },
    { k: "rm5", tone: "secondary", label: t("models.later") },
  ] as const;
  const live = session.role === "PLATFORM_ADMIN" ? null : await getMilkInsights(session.organizationId).catch(() => null);
  const sim = simulateEarlyWarning(0.4);
  const bt = live?.backtest;
  const L = {
    all: t("models.set_A"), honest: t("models.set_C"), random: "Random", decile: t("models.precisionLabel"), base: "Base", fpr: "False alarm rate", tpr: "Defaults caught",
    rocTitle: "ROC curve", decTitle: "Default rate by risk decile", decAxis: "Risk decile (1 = riskiest)",
  };

  return (
    <>
      <PageTitle title={t("models.title")} subtitle={t("models.subtitle")} />

      <div className="alert alert-info"><b>{t("models.honestTitle")}.</b> {t("models.honestText")}</div>

      {session.role === "PLATFORM_ADMIN" && <div className="alert alert-light border">{t("models.noLive")}</div>}
      {live && bt && (
        <div className="card dx-card">
          <div className="card-body">
            <h5 className="card-title">{t("models.liveTitle")}</h5>
            <p className="text-muted">{t("models.liveIntro", { date: live.asOf })}</p>
            <h6>{t("models.forecastTitle")}</h6>
            <div className="row g-3 mb-2">
              <div className="col-6 col-md-3"><div className="text-muted small">{t("models.forecastLast")}</div><div className="fs-4 fw-semibold">{n0(live.lastWeek)} <span className="fs-6 text-muted">{t("models.forecastUnit")}</span></div></div>
              <div className="col-6 col-md-3"><div className="text-muted small">{t("models.forecastNext")}</div><div className="fs-4 fw-semibold">{n0(live.nextWeek)} <span className="fs-6 text-muted">{t("models.forecastUnit")}</span></div></div>
            </div>
            <ForecastChart data={{ ...live.chart, labels: { actual: t("models.chartActual"), forecast: t("models.chartForecast"), unit: t("models.forecastUnit") } }} />
            <p className="text-muted small">{t("models.forecastNote", { n: n0(live.farmersModelled) })}</p>

            <h6 className="mt-3">{t("models.backtestTitle")}</h6>
            <p className="text-muted">{t("models.backtestText", { weeks: bt.weeks, n: n0(bt.n), farmers: n0(bt.farmers) })}</p>
            {bt.wapeModel !== null && bt.wapeBaseline !== null && (
              <div className="mb-2">
                <div>{t("models.errModel")} <b>{pc(bt.wapeModel)}</b> · {t("models.errBase")} <b>{pc(bt.wapeBaseline)}</b></div>
                {bt.shopWapeModel !== null && bt.shopWapeBaseline !== null && <div className="small text-muted">{t("models.errShop", { m: pc(bt.shopWapeModel), b: pc(bt.shopWapeBaseline) })}</div>}
              </div>
            )}
            <div className={`alert alert-${bt.verdict === "BETTER" ? "success" : bt.verdict === "WORSE" ? "warning" : "light border"} mb-4`}>
              {t(`models.verdict_${bt.verdict}` as "models.verdict_BETTER", { x: Math.round((bt.improvement ?? 0) * 100) })}
            </div>

            <h6>{t("models.warnTitle")}</h6>
            <p className="text-muted">{t("models.warnIntro")}</p>
            {live.warnings.length === 0 ? (
              <p className="mb-3">{t("models.warnNone")}</p>
            ) : (
              <div className="mb-3">
                {live.warnings.map((w) => (
                  <div key={w.farmerId} className="d-flex justify-content-between align-items-center py-2 border-bottom">
                    <div>
                      <Link href={`/farmers/${w.farmerId}`} className="fw-semibold">{w.name}</Link> <span className="text-muted small">{w.code}</span>
                      <div className="text-muted small">{t("models.warnRow", { drop: Math.round(w.drop * 100), last: n0(Math.round(w.lastWeek)), base: n0(Math.round(w.baselineWeek)) })}</div>
                    </div>
                    <span className={`badge bg-${w.level === "HIGH" ? "danger" : "warning"}-subtle text-${w.level === "HIGH" ? "danger" : "warning"}`}>{t(w.level === "HIGH" ? "models.levelHigh" : "models.levelMedium")}</span>
                  </div>
                ))}
              </div>
            )}
            <h6>{t("models.simTitle")}</h6>
            <p className="text-muted mb-0">{t("models.simText", { n: n0(sim.farmers), drop: Math.round(sim.dropShare * 100), recall: Math.round(sim.recall * 100), fa: (sim.falseAlarmRate * 100).toFixed(1) })}</p>
          </div>
        </div>
      )}

      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title">{t("models.scorecardTitle")}</h5>
          <p className="text-muted">{t("models.scorecardIntro")}</p>
          <div className="table-responsive">
            <table className="table align-middle mb-3">
              <thead><tr><th>{t("models.part")}</th><th className="text-end">{t("models.points")}</th><th>{t("models.fullWhen")}</th></tr></thead>
              <tbody>
                {parts.map((p) => (
                  <tr key={p.k}><td>{t(`models.p_${p.k}`)}</td><td className="text-end fw-semibold">{p.pts}</td><td className="text-muted">{p.w}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div><b>{t("models.bands")}:</b> {t("models.bandsText", { a: S.bands.A, b: S.bands.B, c: S.bands.C })}</div>
          <div><b>{t("models.minHistory")}:</b> {t("models.minHistoryText", { d: S.minDeliveries, days: S.minHistoryDays })}</div>
        </div>
      </div>

      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title">{t("models.insuranceTitle")}</h5>
          <p className="text-muted">{t("models.insuranceIntro")}</p>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead><tr><th>{t("models.rule")}</th><th>{t("models.value")}</th></tr></thead>
              <tbody>
                <tr><td>{t("models.r_covers")}</td><td>{t(P.covers === "FEMALE" ? "models.r_covers_v_FEMALE" : "models.r_covers_v_ANY")}</td></tr>
                <tr><td>{t("models.r_ages")}</td><td>{t("models.r_ages_v", { a: P.minAnimalMonths, b: P.maxAnimalMonths })}</td></tr>
                <tr><td>{t("models.r_animals")}</td><td>{P.minAnimals}</td></tr>
                <tr><td>{t("models.r_max")}</td><td>{P.maxAnimals}</td></tr>
                <tr><td>{t("models.r_history")}</td><td>{t("models.r_history_v", { m: P.minHistoryMonths, d: P.minDeliveries })}</td></tr>
                <tr><td>{t("models.r_consent")}</td><td>{t("models.r_consent_v")}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title">{t("models.benchTitle")}</h5>
          <p className="text-muted">
            {t("models.benchIntro", { loans: n0(metrics.n_loans), defaults: n0(metrics.n_defaults), cutoff: card.cutoff, tloans: n0(card.test.loans), tdef: n0(card.test.defaults) })}
          </p>
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr><th>{t("models.set")}</th><th className="text-end">AUC</th><th className="text-end">{t("models.ci")}</th><th className="text-end">PR-AUC</th><th className="text-end">KS</th><th className="text-end">Top 10%</th></tr>
              </thead>
              <tbody>
                {rows.map(({ key, m }) => (
                  <tr key={key} className={key === "A" ? "text-danger" : undefined}>
                    <td>{t(`models.set_${key}`)}</td>
                    <td className="text-end fw-semibold">{f2(m.roc_auc)}</td>
                    <td className="text-end text-muted">{m.roc_auc_95ci ? `${f2(m.roc_auc_95ci[0])} – ${f2(m.roc_auc_95ci[1])}` : "–"}</td>
                    <td className="text-end">{f2(m.pr_auc)}</td>
                    <td className="text-end">{f2(m.ks)}</td>
                    <td className="text-end">{pc(m.top_decile_capture)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="alert alert-light border"><b>{t("models.kpiTitle")}.</b> {t("models.kpiText")}</div>

          <ModelCharts data={{ rocAll: A.roc, rocHonest: C.roc, deciles: C.deciles.map((d) => d.default_rate), baseRate: card.baseline_no_model.default_rate_test, labels: L }} />
          <p className="text-muted small mt-2">{t("models.decileHint")}</p>

          <div className="row g-3 mt-1">
            <div className="col-lg-6">
              <h6>{t("models.confusionTitle")}</h6>
              <table className="table table-sm mb-2">
                <tbody>
                  <tr><td>{t("models.caught")}</td><td className="text-end fw-semibold text-success">{n0(cf.true_pos)}</td></tr>
                  <tr><td>{t("models.falseAlarms")}</td><td className="text-end fw-semibold text-warning">{n0(cf.false_pos)}</td></tr>
                  <tr><td>{t("models.missed")}</td><td className="text-end fw-semibold text-danger">{n0(cf.false_neg)}</td></tr>
                </tbody>
              </table>
              <div className="small text-muted">{t("models.precisionLabel")}: <b>{pc(cf.precision)}</b> · {t("models.recallLabel")}: <b>{pc(cf.recall)}</b></div>
            </div>
            <div className="col-lg-6">
              <h6>{t("models.importanceTitle")}</h6>
              {Object.entries(C.feature_importance_gain).slice(0, 8).map(([name, v]) => (
                <div key={name} className="mb-1">
                  <div className="d-flex justify-content-between small"><span>{name}</span><span className="text-muted">{pc(v)}</span></div>
                  <div className="progress" style={{ height: 6 }}><div className="progress-bar" style={{ width: `${Math.min(100, v * 100 * 3)}%` }} /></div>
                </div>
              ))}
            </div>
          </div>

          <h6 className="mt-4">{t("models.learnedTitle")}</h6>
          <ul className="mb-2">
            <li>{t("models.learned1")}</li>
            <li>{t("models.learned2")}</li>
            <li>{t("models.learned3")}</li>
          </ul>
          <div className="small text-muted">{t("models.source", { file: "ml/zindi_credit/reports/model_card.json" })}</div>
        </div>
      </div>

      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title">{t("datasrc.title")}</h5>
          <p className="text-muted">{t("datasrc.intro")}</p>
          <h6>{t("datasrc.liveTitle")}</h6>
          <div className="table-responsive mb-3">
            <table className="table align-middle mb-1">
              <thead><tr><th>{t("datasrc.colModel")}</th><th>{t("datasrc.colData")}</th></tr></thead>
              <tbody>
                {(["scorecard", "insurance", "milk"] as const).map((k) => (
                  <tr key={k}><td className="fw-semibold">{t(`datasrc.m_${k}` as "datasrc.m_milk")}</td><td className="text-muted">{t(`datasrc.d_${k}` as "datasrc.d_milk")}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="small"><b>{t("datasrc.colNever")}:</b> {t("datasrc.never")}</div>
          </div>
          <h6>{t("datasrc.benchTitle")}</h6>
          <p className="text-muted">{sources.benchmark.name}. {t("datasrc.benchText")}</p>
          <div className="d-flex flex-wrap gap-2 mb-3">
            <a className="btn btn-outline-primary btn-sm" href={sources.benchmark.data_page} target="_blank" rel="noopener noreferrer"><i className="bx bx-link-external me-1" aria-hidden />{t("datasrc.open")}</a>
            <a className="btn btn-outline-secondary btn-sm" href={sources.benchmark.rules} target="_blank" rel="noopener noreferrer">{t("datasrc.rules")}</a>
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle">
              <thead><tr><th>{t("datasrc.file")}</th><th className="text-end">{t("datasrc.size")}</th><th className="text-end">{t("datasrc.rows")}</th><th>{t("datasrc.used")}</th><th>{t("datasrc.checksum")}</th></tr></thead>
              <tbody>
                {sources.benchmark.files.map((f) => (
                  <tr key={f.name}>
                    <td className="fw-semibold">{f.name}</td>
                    <td className="text-end">{(f.bytes / 1024 / 1024).toFixed(1)} MB</td>
                    <td className="text-end">{"rows" in f && typeof f.rows === "number" ? n0(f.rows) : "–"}</td>
                    <td className="text-muted small">{f.what}</td>
                    <td><code className="small text-break">{f.sha256}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sources.benchmark.files.filter((f) => f.name === "Train.csv").map((f) => (
            <div key="meta" className="small text-muted mb-2">
              {"disbursed_from" in f && t("datasrc.period", { from: String(f.disbursed_from), to: String(f.disbursed_to) })}
              {"customers" in f && ` · ${t("datasrc.customers", { n: n0(Number(f.customers)) })}`}
              {"default_rate" in f && ` · ${t("datasrc.rate", { pct: (Number(f.default_rate) * 100).toFixed(1) })}`}
            </div>
          ))}
          <div className="alert alert-light border small mb-1">{t("datasrc.notShared")}</div>
          <div className="small text-muted">{t("datasrc.reproduce")}</div>
        </div>
      </div>

      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title">{t("models.roadmapTitle")}</h5>
          <p className="text-muted">{t("models.roadmapIntro")}</p>
          {stages.map((s) => (
            <div key={s.k} className="d-flex justify-content-between align-items-start py-2 border-bottom">
              <div>
                <div className="fw-semibold">{t(`models.${s.k}` as "models.rm1")}</div>
                <div className="text-muted small">{t(`models.${s.k}d` as "models.rm1d")}</div>
              </div>
              <span className={`badge bg-${s.tone}-subtle text-${s.tone} ms-3`}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
