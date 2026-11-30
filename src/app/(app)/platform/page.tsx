import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import type { PlanPrices } from "@/lib/platform/billing";
import { getOverview, listPlans, listShops, totals } from "@/lib/platform/queries";
import { formatDate, formatDateTime, formatTzs } from "@/lib/ui/format";
import { EmptyState, KpiCard } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import PlatformAdmin from "./PlatformAdmin";
import Tabs from "./Tabs";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  await requireSection("platform");
  const { t, locale } = await getT();
  const [shops, plans] = await Promise.all([listShops(), listPlans()]);
  const n = shops ? totals(shops) : null;
  const overview = shops ? await getOverview(shops) : null;
  const prices: Record<string, PlanPrices> = Object.fromEntries((plans ?? []).map((p) => [p.code, { monthlyPrice: p.monthlyPrice, annualPrice: p.annualPrice }]));
  return (
    <>
      <PageTitle title={t("platform.pageTitle")} subtitle={t("platform.pageSubtitle")} />
      <Tabs active="shops" />
      {!shops || !n ? (
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          </div>
        </div>
      ) : (
        <>
          <div className="row g-3 mb-3">
            <KpiCard label={t("platform.stats.shops")} value={n.shops} hint={t("platform.hint.shops")} tone="primary" icon="bx-buildings" />
            <KpiCard label={t("platform.stats.active")} value={n.active} hint={t("platform.hint.active")} tone="success" icon="bx-check-shield" />
            <KpiCard label={t("platform.stats.trial")} value={n.trial} hint={t("platform.hint.trial")} tone="info" icon="bx-time-five" />
            <KpiCard label={t("platform.stats.locked")} value={n.locked} hint={t("platform.hint.locked")} tone="warning" icon="bx-lock-alt" alert={n.locked > 0} />
            <KpiCard label={t("platform.money.revenue")} value={formatTzs(overview?.revenueThisMonth ?? 0, locale)} hint={t("platform.tabs.payments")} tone="secondary" icon="bx-wallet" />
          </div>
          {overview && overview.pendingNotices > 0 && (
            <div className="alert alert-warning py-2">
              <i className="bx bx-bell me-1" />{t("platform.money.openNotices", { n: overview.pendingNotices })} <Link href="/platform/notices">{t("platform.tabs.notices")}</Link>
            </div>
          )}
          <div className="row g-3 mb-3">
            <div className="col-lg-4">
              <div className="card dx-card h-100"><div className="card-body">
                <h6 className="card-title">{t("platform.money.renewals")}</h6>
                {!overview || overview.renewals.length === 0 ? <div className="text-muted dx-s">{t("platform.money.noneRenew")}</div> : (
                  <ul className="list-unstyled mb-0 dx-s">
                    {overview.renewals.map((r) => (
                      <li key={r.id} className="d-flex justify-content-between border-top py-1">
                        <Link href={`/platform/shops/${r.id}`}>{r.name}</Link>
                        <span className={r.daysLeft < 0 ? "text-danger" : "text-muted"}>{r.daysLeft < 0 ? t("platform.money.overdue", { n: -r.daysLeft }) : r.daysLeft === 0 ? t("platform.money.today") : t("platform.money.inDays", { n: r.daysLeft })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div></div>
            </div>
            <div className="col-lg-4">
              <div className="card dx-card h-100"><div className="card-body">
                <h6 className="card-title">{t("platform.money.recent")}</h6>
                {!overview || overview.recentPayments.length === 0 ? <div className="text-muted dx-s">{t("platform.money.none")}</div> : (
                  <ul className="list-unstyled mb-0 dx-s">
                    {overview.recentPayments.map((p) => (
                      <li key={p.id} className="d-flex justify-content-between border-top py-1"><span>{p.shop}<div className="text-muted">{formatDate(p.paidOn, locale)}</div></span><span className="fw-semibold">{formatTzs(p.amount, locale)}</span></li>
                    ))}
                  </ul>
                )}
              </div></div>
            </div>
            <div className="col-lg-4">
              <div className="card dx-card h-100"><div className="card-body">
                <h6 className="card-title">{t("platform.money.newest")}</h6>
                {!overview || overview.recentShops.length === 0 ? <div className="text-muted dx-s">{t("platform.money.none")}</div> : (
                  <ul className="list-unstyled mb-0 dx-s">
                    {overview.recentShops.map((s) => (
                      <li key={s.id} className="d-flex justify-content-between border-top py-1"><Link href={`/platform/shops/${s.id}`}>{s.name}</Link><span className="text-muted">{formatDateTime(s.createdAt, locale)}</span></li>
                    ))}
                  </ul>
                )}
              </div></div>
            </div>
          </div>
          <div className="alert alert-light border dx-s">
            <i className="bx bx-lock me-1" />{t("platform.privacy")}
          </div>
          <PlatformAdmin
            plans={prices}
            planOptions={(plans ?? []).filter((p) => p.active).map((p) => ({ code: p.code, name: p.name }))}
            shops={shops.map((s) => ({
              id: s.id,
              name: s.name,
              plan: s.plan,
              status: s.status,
              deleted: s.deleted,
              access: s.access,
              daysLeft: s.daysLeft,
              ends: s.status === "TRIAL" ? (s.trialEndsAt ? formatDate(s.trialEndsAt, locale) : null) : s.paidUntil ? formatDate(s.paidUntil, locale) : null,
              users: s.users,
              farmers: s.farmers,
              deliveries: s.deliveries,
              last: s.lastActivity ? formatDateTime(s.lastActivity, locale) : null,
            }))}
          />
        </>
      )}
    </>
  );
}
