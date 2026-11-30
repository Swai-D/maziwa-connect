import type { Key, Locale, TFn } from "@/i18n";
import { DEFAULT_CONFIG, type Component, type Level, type ScoreResult } from "@/lib/scoring/core";
import { formatDate, formatTzs } from "@/lib/ui/format";

const TONE: Record<Level, string> = { strong: "success", fair: "warning", weak: "danger", unknown: "secondary" };
const BAND_TONE = { A: "success", B: "success", C: "warning", D: "danger" } as const;

function valueText(t: TFn, c: Component, locale: Locale): string {
  if (c.value === null) return t("scoring.val.unknown");
  switch (c.key) {
    case "tenure":
      return t("scoring.val.tenure", { n: c.value });
    case "regularity":
      return t("scoring.val.regularity", { pct: Math.round(c.value * 100) });
    case "stability":
      return t("scoring.val.stability", { pct: Math.round(c.value * 100) });
    case "quality":
      return t("scoring.val.quality", { pct: Math.round(c.value * 100) });
    case "income":
      return t("scoring.val.income", { amount: formatTzs(c.value, locale) });
  }
}

/** The credit-readiness card on a farmer's page. It describes delivery behaviour; it is not a loan decision. */
export default function CreditCard({ result, shared, t, locale }: { result: ScoreResult; shared: boolean; t: TFn; locale: Locale }) {
  const a = result.affordability;
  const hasScore = result.score !== null;

  return (
    <div className="card dx-card mb-0">
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-1">
          <h5 className="card-title mb-0">{t("scoring.title")}</h5>
          <span className="text-muted dx-s">{t("scoring.asOf", { date: formatDate(new Date(`${result.asOf}T00:00:00Z`), locale) })}</span>
        </div>
        <div className="text-muted dx-s mb-3">{t("scoring.intro")}</div>

        <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
          {hasScore ? (
            <>
              <div className="display-6 fw-semibold mb-0">{result.score}</div>
              <div className="text-muted">{t("scoring.score", { score: result.score as number }).replace(/^\d+\s*/, "")}</div>
              {result.band && <span className={`badge bg-${BAND_TONE[result.band]}-subtle text-${BAND_TONE[result.band]} font-size-12`}>{t("scoring.band", { band: result.band })}</span>}
            </>
          ) : null}
          <span className="text-muted">{t(`scoring.status.${result.status}` as Key)}</span>
          <span className="text-muted dx-s">
            {t("scoring.confidenceLabel")}: {t(`scoring.confidence.${result.confidence}` as Key)}
          </span>
        </div>

        {result.components.map((c) => (
          <div key={c.key} className="mb-3">
            <div className="d-flex justify-content-between mb-1">
              <span className="fw-medium">{t(`scoring.comp.${c.key}` as Key)}</span>
              <span className="text-muted dx-s">
                {c.points} / {c.max} · {t(`scoring.level.${c.level}` as Key)}
              </span>
            </div>
            <div className="progress" style={{ height: 6 }} role="img" aria-label={`${t(`scoring.comp.${c.key}` as Key)}: ${c.points} / ${c.max}`}>
              <div className={`progress-bar bg-${TONE[c.level]}`} style={{ width: `${(c.points / c.max) * 100}%` }} />
            </div>
            <div className="text-muted dx-s mt-1">{valueText(t, c, locale)}</div>
          </div>
        ))}

        <h6 className="mt-4">{t("scoring.concernsTitle")}</h6>
        {result.concerns.length ? (
          <ul className="mb-3">
            {result.concerns.map((code) => (
              <li key={code}>{t(`scoring.concern.${code}` as Key)}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mb-3">{t("scoring.noConcerns")}</p>
        )}

        <h6>{t("scoring.afford.title")}</h6>
        {a.maxMonthlyDeduction !== null && a.indicativeCeiling !== null ? (
          <>
            <div>{t("scoring.afford.deduction", { amount: formatTzs(a.maxMonthlyDeduction, locale) })}</div>
            <div>{t("scoring.afford.ceiling", { amount: formatTzs(a.indicativeCeiling, locale), months: a.termMonths })}</div>
            <div className="text-muted dx-s mt-1">{t("scoring.afford.note", { pct: Math.round(DEFAULT_CONFIG.deductionShare * 100) })}</div>
          </>
        ) : (
          <div className="text-muted">{t("scoring.afford.none")}</div>
        )}

        <div className={`alert alert-${shared ? "success" : "secondary"} mt-3 mb-0 py-2`}>{t(shared ? "scoring.shared.yes" : "scoring.shared.no")}</div>
      </div>
    </div>
  );
}
