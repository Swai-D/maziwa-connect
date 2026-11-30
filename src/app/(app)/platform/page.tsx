import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { listShops, totals } from "@/lib/platform/queries";
import { formatDate, formatDateTime } from "@/lib/ui/format";
import { EmptyState, KpiCard } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import PlatformAdmin from "./PlatformAdmin";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  await requireSection("platform");
  const { t, locale } = await getT();
  const shops = await listShops();
  const n = shops ? totals(shops) : null;
  return (
    <>
      <PageTitle title={t("platform.pageTitle")} subtitle={t("platform.pageSubtitle")} />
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
            <KpiCard label={t("platform.stats.deliveries")} value={n.deliveries} hint={t("platform.hint.deliveries")} tone="secondary" icon="bx-droplet" />
          </div>
          <div className="alert alert-light border dx-s">
            <i className="bx bx-lock me-1" />{t("platform.privacy")}
          </div>
          <PlatformAdmin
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
