import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { getDashboardData } from "@/lib/dashboard";
import { intlLocale, type Key } from "@/i18n";
import { getT } from "@/i18n/server";
import { formatLitres, greetingKey, timeAgo } from "@/lib/ui/format";
import { TONE_HEX, statusInfo, statusLabel } from "@/lib/ui/status";
import { EmptyState, GradeBadge, KpiCard, ListRow, StatusBadge } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import { getFigures } from "@/lib/figures";
import { GRADE_TONES, gradeLabel } from "@/lib/ui/status";
import { formatTzs } from "@/lib/ui/format";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("dashboard.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSection("dashboard");
  const { t, locale } = await getT();
  const [data, fig] = await Promise.all([getDashboardData(session), getFigures(session)]);
  const first = session.name.split(" ")[0];
  const hourEAT = (new Date().getUTCHours() + 3) % 24;
  const dateText = new Date().toLocaleDateString(intlLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Dar_es_Salaam",
  });

  const header = (
    <PageTitle
      title={t(greetingKey(hourEAT), { name: first })}
      subtitle={
        data ? (
          data.counts.PENDING_APPROVAL && canAccess(session.role, "approvals") ? (
            <>
              {dateText} ·{" "}
              <Link href="/approvals" className="fw-semibold text-danger">
                {t(data.counts.PENDING_APPROVAL === 1 ? "dashboard.needApprovalOne" : "dashboard.needApprovalMany", { count: data.counts.PENDING_APPROVAL })}
              </Link>
            </>
          ) : (
            <>
              {dateText} · <span className="text-success fw-semibold">{t("dashboard.nothingUrgent")}</span>
            </>
          )
        ) : (
          dateText
        )
      }
      actions={
        canAccess(session.role, "new-delivery") && (
          <Link href="/new-delivery" className="btn btn-primary">
            <i className="bx bx-plus me-1" />
            {t("dashboard.newDelivery")}
          </Link>
        )
      }
    />
  );

  if (!data) {
    return (
      <>
        {header}
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          </div>
        </div>
      </>
    );
  }

  const pct = (n: number) => (data.total ? Math.round((n / data.total) * 100) : 0);
  const c = data.counts;
  const withBank = c.SENT_TO_BANK + c.BANK_APPROVED;
  const problems = c.REJECTED + c.FAILED;
  const stepsLeft = data.steps.filter((s) => !s.done);
  // Nine technical statuses are too many to read at a glance, so the chart shows four plain stages.
  const segments = [
    { key: "waiting", n: c.DRAFT + c.GRADED + c.PENDING_APPROVAL, hex: TONE_HEX.warning, label: t("dashboard.stageWaiting"), hint: t("dashboard.stageWaitingHint") },
    { key: "paying", n: c.APPROVED + withBank, hex: TONE_HEX.primary, label: t("dashboard.stageBeingPaid"), hint: t("dashboard.stageBeingPaidHint") },
    { key: "paid", n: c.PAID, hex: TONE_HEX.success, label: t("dashboard.paid"), hint: t("dashboard.paidHint") },
    { key: "problems", n: problems, hex: TONE_HEX.danger, label: t("dashboard.stageProblems"), hint: t("dashboard.stageProblemsHint") },
  ];
  const R = 52;
  const CIRC = 2 * Math.PI * R;
  let offset = 0;
  const arcs = segments.filter((x) => x.n).map((x) => {
    const len = (x.n / (data.total || 1)) * CIRC;
    const arc = { key: x.key, hex: x.hex, label: x.label, n: x.n, dash: `${len} ${CIRC - len}`, off: -offset };
    offset += len;
    return arc;
  });

  return (
    <>
      {header}

      {stepsLeft.length > 0 && (
        <div className="card dx-card ob-card mb-3">
          <div className="card-body">
            <h5 className="mb-1">
              <i className="bx bx-rocket me-1" />
              {t("dashboard.gettingStarted")}
            </h5>
            <div className="text-muted dx-s mb-2">
              {t("dashboard.stepsDone", { done: data.steps.length - stepsLeft.length, total: data.steps.length })}
            </div>
            <div className="progress mb-2" style={{ height: 6 }}>
              <div className="progress-bar" style={{ width: `${((data.steps.length - stepsLeft.length) / data.steps.length) * 100}%` }} />
            </div>
            <ul className="list-unstyled mb-0">
              {data.steps.map((s) => (
                <li key={s.key} className={`ob-step ${s.done ? "is-done" : ""}`}>
                  <i className={`bx ${s.done ? "bx-check-circle text-success" : "bx-circle text-muted"} me-2`} />
                  <div className="flex-grow-1 min-w-0">
                    <div className="fw-medium">{t(`dashboard.steps.${s.key}.title` as Key)}</div>
                    {!s.done && <div className="text-muted dx-s">{t(`dashboard.steps.${s.key}.hint` as Key)}</div>}
                  </div>
                  {!s.done && (
                    <Link href={s.href} className="btn btn-sm btn-primary">
                      {t("common.go")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="row g-3 mb-3 align-items-stretch">
        <KpiCard label={t("dashboard.litresToday")} value={formatLitres(data.litresToday, locale)} hint={t(data.deliveriesToday === 1 ? "dashboard.deliveriesTodayOne" : "dashboard.deliveriesTodayMany", { count: data.deliveriesToday })} tone="primary" iconImage="/assets/images/drop.png" />
        <KpiCard label={t("dashboard.awaitingApproval")} value={c.PENDING_APPROVAL} hint={t("dashboard.awaitingApprovalHint")} tone="warning" icon="bx-time-five" pct={pct(c.PENDING_APPROVAL)} alert={c.PENDING_APPROVAL > 0} />
        <KpiCard label={t("dashboard.withBank")} value={withBank} hint={t("dashboard.withBankHint")} tone="info" icon="bx-transfer" pct={pct(withBank)} />
        <KpiCard label={t("dashboard.paid")} value={c.PAID} hint={t("dashboard.paidHint")} tone="success" icon="bx-check-circle" pct={pct(c.PAID)} />
        <KpiCard label={t("dashboard.problems")} value={problems} hint={t("dashboard.problemsHint")} tone="danger" icon="bx-error-circle" pct={pct(problems)} />
      </div>

      {fig && (
        <div className="row g-3 mb-3">
          <div className={fig.money ? "col-xl-5" : "col-xl-7"}>
            <div className="card dx-card h-100 mb-0">
              <div className="card-body">
                <h5 className="card-title mb-3">{t("dashboard.weekTitle")}</h5>
                {fig.week.some((d) => d.litres > 0) ? (
                  <div className="d-flex align-items-end gap-2" style={{ height: 150 }} role="img" aria-label={t("dashboard.weekTitle")}>
                    {fig.week.map((d) => {
                      const max = Math.max(...fig.week.map((x) => x.litres), 1);
                      return (
                        <div key={d.day} className="flex-fill text-center d-flex flex-column justify-content-end" style={{ height: "100%" }} title={`${d.day}: ${formatLitres(d.litres, locale)} ${t("dashboard.litresUnit")}`}>
                          <div className="dx-s text-muted">{d.litres > 0 ? formatLitres(d.litres, locale) : ""}</div>
                          <div style={{ height: `${Math.max(2, (d.litres / max) * 100)}px`, background: TONE_HEX.primary, borderRadius: 3, opacity: d.litres > 0 ? 1 : 0.25 }} />
                          <div className="dx-s text-muted mt-1">{d.day.slice(8)}/{d.day.slice(5, 7)}</div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-muted mb-0">{t("dashboard.weekEmpty")}</p>
                )}
              </div>
            </div>
          </div>
          <div className={fig.money ? "col-xl-4 col-md-6" : "col-xl-5"}>
            <div className="card dx-card h-100 mb-0">
              <div className="card-body">
                <h5 className="card-title mb-3">{t("dashboard.gradeMixTitle")}</h5>
                {fig.gradeMix.length ? (
                  fig.gradeMix.map((g) => {
                    const total = fig.gradeMix.reduce((a, x) => a + x.litres, 0) || 1;
                    const tone = GRADE_TONES[g.grade] ?? "secondary";
                    return (
                      <div key={g.grade} className="mb-2">
                        <div className="d-flex justify-content-between"><span className="fw-medium">{gradeLabel(g.grade, t)}</span><span className="text-muted dx-s">{t("dashboard.gradeMixRow", { litres: formatLitres(g.litres, locale), count: g.deliveries })}</span></div>
                        <div className="progress" style={{ height: 6 }}><div className="progress-bar" style={{ width: `${(g.litres / total) * 100}%`, background: TONE_HEX[tone] }} /></div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-muted mb-0">{t("dashboard.gradeMixEmpty")}</p>
                )}
              </div>
            </div>
          </div>
          {fig.money && (
            <div className="col-xl-3 col-md-6">
              <div className="card dx-card h-100 mb-0">
                <div className="card-body">
                  <h5 className="card-title mb-3">{t("dashboard.moneyTitle")}</h5>
                  <div className="d-flex justify-content-between py-1 border-bottom"><span className="text-muted">{t("dashboard.moneyApproved")}</span><b>{formatTzs(fig.money.approved, locale)}</b></div>
                  <div className="d-flex justify-content-between py-1 border-bottom"><span className="text-muted">{t("dashboard.moneyPaid")}</span><b className="text-success">{formatTzs(fig.money.paid, locale)}</b></div>
                  <div className="d-flex justify-content-between py-1"><span className="text-muted">{t("dashboard.moneyPending")}</span><b className="text-warning">{formatTzs(fig.money.pending, locale)}</b></div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="card dx-card mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">{t("dashboard.pipeline")}</h5>
              {data.total ? (
                <>
                  <div className="row align-items-center g-3">
                    <div className="col-sm-5 text-center">
                      <svg viewBox="0 0 140 140" width="180" height="180" role="img" aria-label={t("dashboard.pipelineAria")}>
                        <circle cx="70" cy="70" r={R} fill="none" stroke="#eef0f6" strokeWidth="22" />
                        {arcs.map((x) => (
                          <circle key={x.key} cx="70" cy="70" r={R} fill="none" stroke={x.hex} strokeWidth="22" strokeDasharray={x.dash} strokeDashoffset={x.off} transform="rotate(-90 70 70)">
                            <title>{`${x.label}: ${x.n}`}</title>
                          </circle>
                        ))}
                        <text x="70" y="70" textAnchor="middle" fontSize="26" fontWeight="700" fill="#343a40">{data.total}</text>
                        <text x="70" y="88" textAnchor="middle" fontSize="11" fill="#74788d">{t("dashboard.pipelineCenter")}</text>
                      </svg>
                    </div>
                    <div className="col-sm-7">
                      <div className="dx-legend">
                        {segments.map((s) => (
                          <div key={s.key} className="dx-lg">
                            <i style={{ background: s.hex }} />
                            <div>
                              <div className="dx-lgn"><b className="text-body">{s.n}</b> · {s.label} <span className="text-muted dx-s">{pct(s.n)}%</span></div>
                              <div className="text-muted dx-s">{s.hint}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-muted mb-0">{t("dashboard.noDeliveries")}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-xl-7">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-0">{data.attentionKind === "approvals" ? t("dashboard.waitingForApproval") : t("dashboard.needsAttention")}</h5>
              <div className="text-muted dx-s mb-2">
                {data.attentionKind === "approvals" ? t("dashboard.oldestFirst") : t("dashboard.rejectedOrFailed")}
              </div>
              {data.attention.length ? (
                data.attention.map((d) => (
                  <ListRow
                    key={d.id}
                    href={data.attentionKind === "approvals" ? "/approvals" : "/deliveries"}
                    tone={statusInfo(d.status).tone}
                    title={d.farmer}
                    subtitle={`${formatLitres(d.litres, locale)} ${t("dashboard.litresUnit")} · ${timeAgo(d.createdAt, t)}`}
                    end={
                      <>
                        <StatusBadge status={d.status} t={t} />
                        <GradeBadge grade={d.grade} t={t} />
                      </>
                    }
                  />
                ))
              ) : (
                <EmptyState title={t("dashboard.nothingNeedsAttention")} text={data.attentionKind === "approvals" ? t("dashboard.noApprovalWaiting") : t("dashboard.noProblems")} />
              )}
            </div>
          </div>
        </div>
        <div className="col-xl-5">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">{t("dashboard.recentActivity")}</h5>
              {data.activity.length ? (
                <ul className="dx-tl list-unstyled mb-0">
                  {data.activity.map((a) => (
                    <li key={a.id}>
                      <span className="dx-dot" />
                      <div>
                        <b>{a.farmer}</b> · {statusLabel(a.toStatus, t)}
                      </div>
                      <div className="text-muted dx-s">{timeAgo(a.createdAt, t)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted mb-0">{t("dashboard.noActivity")}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
