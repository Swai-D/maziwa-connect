import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { PAGE_SIZE, listDeliveries } from "@/lib/deliveries/queries";
import { canAccess } from "@/lib/auth/permissions";
import { formatDate, formatLitres, formatTzs } from "@/lib/ui/format";
import { EmptyState, GradeBadge, StatusBadge } from "@/components/ui/Display";
import UrlPager from "@/components/ui/UrlPager";
import PageTitle from "../PageTitle";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("delivery.listTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function DeliveriesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const session = await requireSection("deliveries");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const data = await listDeliveries(session, { q, page });

  return (
    <>
      <PageTitle
        title={t("delivery.listTitle")}
        subtitle={data ? t("delivery.listSubtitle", { count: data.all }) : undefined}
        actions={
          canAccess(session.role, "new-delivery") && (
            <Link href="/new-delivery" className="btn btn-primary">
              <i className="bx bx-plus me-1" />
              {t("delivery.newTitle")}
            </Link>
          )
        }
      />
      <div className="card dx-card">
        <div className="card-body">
          {!data ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : (
            <>
              <form className="tp-search mb-3" action="/deliveries" role="search">
                <i className="bx bx-search" />
                <input type="search" name="q" className="form-control" defaultValue={q} placeholder={t("delivery.searchPlaceholder")} />
              </form>
              {data.rows.length === 0 ? (
                q ? (
                  <EmptyState tone="info" icon="bx-search" title={t("delivery.noMatchTitle", { q })} text={t("delivery.noMatchText")} />
                ) : (
                  <EmptyState tone="primary" icon="bx-droplet" title={t("delivery.emptyTitle")} text={t("delivery.emptyText")} />
                )
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>{t("delivery.colNumber")}</th>
                        <th>{t("delivery.colFarmer")}</th>
                        <th className="text-end">{t("delivery.colLitres")}</th>
                        <th>{t("delivery.colGrade")}</th>
                        <th>{t("delivery.colStatus")}</th>
                        <th className="text-end d-none d-md-table-cell">{t("delivery.colTotal")}</th>
                        <th className="d-none d-lg-table-cell">{t("delivery.colWhen")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((d) => (
                        <tr key={d.id}>
                          <td><Link href={`/deliveries/${d.id}`} className="fw-semibold">{d.number}</Link></td>
                          <td>{d.farmer}</td>
                          <td className="text-end">{formatLitres(d.litres, locale)}</td>
                          <td><GradeBadge grade={d.grade} t={t} /></td>
                          <td><StatusBadge status={d.status} t={t} /></td>
                          <td className="text-end d-none d-md-table-cell">{d.total === null ? "—" : formatTzs(d.total, locale)}</td>
                          <td className="d-none d-lg-table-cell text-muted">{formatDate(d.createdAt, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <UrlPager path="/deliveries" page={page} size={PAGE_SIZE} total={data.total} q={q} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
