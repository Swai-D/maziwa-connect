import type { Key, Locale, TFn } from "@/i18n";
import type { Decision, Eligibility } from "@/lib/insurance/core";
import type { Warning } from "@/lib/ai/milk";
import { formatDate } from "@/lib/ui/format";

const TONE: Record<Decision, string> = { ELIGIBLE: "success", REVIEW: "warning", NOT_YET: "info", NOT_ELIGIBLE: "danger" };
const round1 = (n: number) => Math.round(n * 10) / 10;

function decisionText(t: TFn, r: Eligibility, need: { months: number; deliveries: number }): string {
  switch (r.decision) {
    case "ELIGIBLE":
      return t("insurance.decisionText.ELIGIBLE", { n: r.eligibleCount });
    case "REVIEW":
      return t("insurance.decisionText.REVIEW", { n: r.fixableCount });
    case "NOT_YET":
      return t("insurance.decisionText.NOT_YET", need);
    case "NOT_ELIGIBLE":
      return t("insurance.decisionText.NOT_ELIGIBLE");
  }
}

/** Insurance eligibility on a farmer's page. It checks rules; the insurer makes the decision. */
export default function InsuranceCard({ result, shared, signal, t, locale }: { result: Eligibility; shared: boolean; signal: Warning | null; t: TFn; locale: Locale }) {
  const need = {
    months: round1(result.checks.find((c) => c.reason === "SHORT_HISTORY")?.need ?? 0),
    deliveries: result.checks.find((c) => c.reason === "TOO_FEW_DELIVERIES")?.need ?? 0,
  };

  return (
    <div className="card dx-card mb-0">
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-1">
          <h5 className="card-title mb-0">{t("insurance.title")}</h5>
          <span className="text-muted dx-s">{t("insurance.asOf", { date: formatDate(new Date(`${result.asOf}T00:00:00Z`), locale) })}</span>
        </div>
        <div className="text-muted dx-s mb-3">{t("insurance.intro")}</div>

        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
          <span className="fw-medium">{t(`insurance.product.${result.product}` as Key)}</span>
          <span className={`badge bg-${TONE[result.decision]}-subtle text-${TONE[result.decision]} font-size-12`}>{t(`insurance.decision.${result.decision}` as Key)}</span>
        </div>
        <p className="mb-3">{decisionText(t, result, need)}</p>

        {signal && (
          <div className="alert alert-warning py-2">
            <i className="bx bx-error me-1" aria-hidden />
            <b>{t("insurance.signal.title")}</b> {t("insurance.signal.text", { drop: Math.round(signal.drop * 100), last: Math.round(signal.lastWeek).toLocaleString("en-US"), base: Math.round(signal.baselineWeek).toLocaleString("en-US") })}
          </div>
        )}

        <h6>{t("insurance.checksTitle")}</h6>
        <ul className="list-unstyled mb-3">
          {result.checks.map((c) => (
            <li key={c.reason} className="d-flex gap-2">
              <i className={`bx ${c.passed ? "bx-check-circle text-success" : "bx-x-circle text-danger"} font-size-18`} aria-hidden />
              <span>{t(`insurance.check.${c.reason}.${c.passed ? "pass" : "fail"}` as Key, { have: round1(c.have), need: round1(c.need) })}</span>
            </li>
          ))}
        </ul>

        <h6>{t("insurance.animalsTitle")}</h6>
        {result.animals.length === 0 ? (
          <p className="text-muted">{t("insurance.noAnimals")}</p>
        ) : (
          <div className="table-responsive mb-2">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>{t("insurance.col.animal")}</th>
                  <th>{t("insurance.col.result")}</th>
                </tr>
              </thead>
              <tbody>
                {result.animals.map((a) => (
                  <tr key={a.id}>
                    <td className="fw-medium">{a.tag}</td>
                    <td>
                      {a.eligible ? (
                        <span className="badge bg-success-subtle text-success font-size-12">{t("insurance.animalOk")}</span>
                      ) : (
                        <>
                          <span className="badge bg-danger-subtle text-danger font-size-12 me-2">{t("insurance.animalNo")}</span>
                          <span className="text-muted dx-s">{a.reasons.map((r) => t(`insurance.animal.${r}` as Key)).join(" · ")}</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="text-muted dx-s mt-2">{t("insurance.rulesNote")}</div>
        <div className={`alert alert-${shared ? "success" : "secondary"} mt-3 mb-0 py-2`}>{t(shared ? "insurance.shared.yes" : "insurance.shared.no")}</div>
      </div>
    </div>
  );
}
