import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { PAYMENTS_PAGE, listPayments } from "@/lib/platform/queries";
import { formatDate, formatTzs } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import UrlPager from "@/components/ui/UrlPager";
import PageTitle from "../../PageTitle";
import Tabs from "../Tabs";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.paymentsPage.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireSection("platform");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const data = await listPayments(page);
  return (
    <>
      <PageTitle title={t("platform.paymentsPage.title")} subtitle={t("platform.paymentsPage.subtitle")} actions={<a className="btn btn-outline-primary btn-sm" href="/api/platform/payments/export"><i className="bx bx-download me-1" />{t("platform.paymentsPage.export")}</a>} />
      <Tabs active="payments" />
      <div className="card dx-card">
        <div className="card-body">
          {!data ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : data.rows.length === 0 ? (
            <div className="text-muted">{t("platform.paymentsPage.empty")}</div>
          ) : (
            <>
              <div className="mb-2 fw-semibold">{t("platform.paymentsPage.total")}: {formatTzs(data.sum, locale)}</div>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead><tr><th>{t("platform.paymentsPage.col.date")}</th><th>{t("platform.paymentsPage.col.shop")}</th><th className="d-none d-md-table-cell">{t("platform.paymentsPage.col.plan")}</th><th className="d-none d-lg-table-cell">{t("platform.paymentsPage.col.period")}</th><th className="text-end">{t("platform.paymentsPage.col.amount")}</th><th className="d-none d-md-table-cell">{t("platform.paymentsPage.col.method")}</th></tr></thead>
                  <tbody>
                    {data.rows.map((p) => (
                      <tr key={p.id}>
                        <td className="dx-s">{formatDate(p.paidOn, locale)}</td>
                        <td><Link href={`/platform/shops/${p.shopId}`}>{p.shop}</Link>{p.reference && <div className="text-muted dx-s">{p.reference}</div>}</td>
                        <td className="d-none d-md-table-cell dx-s">{p.planName} · {p.months}</td>
                        <td className="d-none d-lg-table-cell dx-s text-muted">{formatDate(p.periodStart, locale)} → {formatDate(p.periodEnd, locale)}</td>
                        <td className="text-end fw-semibold">{formatTzs(p.amount, locale)}{p.discount > 0 && <div className="text-muted dx-s fw-normal">{t("platform.paymentsPage.discount", { amount: formatTzs(p.discount, locale), reason: p.discountReason ?? "" })}</div>}</td>
                        <td className="d-none d-md-table-cell dx-s">{t(`platform.method.${p.method}` as Key)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <UrlPager path="/platform/payments" page={page} size={PAYMENTS_PAGE} total={data.total} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
