import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { LOCALE_NAMES, isLocale, type Key } from "@/i18n";
import { getT } from "@/i18n/server";
import { PAGE_SIZE, listFarmers } from "@/lib/farmers/queries";
import { formatPhone } from "@/lib/phone";
import { Avatar, EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import FarmerModal from "./FarmerModal";
import UrlPager from "@/components/ui/UrlPager";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("farmers.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function FarmersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const session = await requireSection("farmers");
  const { t } = await getT();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const data = await listFarmers(session, { q, page });

  return (
    <>
      <PageTitle title={t("farmers.pageTitle")} subtitle={data ? t("farmers.registered", { count: data.all }) : undefined} actions={<FarmerModal />} />
      <div className="card dx-card">
        <div className="card-body">
          {!data ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : (
            <>
              <form className="tp-search mb-3" action="/farmers" role="search">
                <i className="bx bx-search" />
                <input type="search" name="q" className="form-control" defaultValue={q} placeholder={t("farmers.searchPlaceholder")} />
              </form>
              {data.rows.length === 0 ? (
                q ? (
                  <EmptyState tone="info" icon="bx-search" title={t("farmers.noMatchTitle", { q })} text={t("farmers.noMatchText")} />
                ) : (
                  <EmptyState tone="primary" icon="bx-user-plus" title={t("farmers.emptyTitle")} text={t("farmers.emptyText")} />
                )
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>{t("farmers.colName")}</th>
                        <th>{t("farmers.colCode")}</th>
                        <th>{t("farmers.colPhone")}</th>
                        <th className="d-none d-lg-table-cell">{t("farmers.colPayout")}</th>
                        <th className="d-none d-lg-table-cell">{t("farmers.colLanguage")}</th>
                        <th>{t("farmers.colConsent")}</th>
                        <th className="text-end">{t("farmers.colDeliveries")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((f) => (
                        <tr key={f.id}>
                          <td>
                            <Link href={`/farmers/${f.id}`} className="d-flex align-items-center gap-2 text-reset fw-semibold">
                              <Avatar name={f.fullName} />
                              {f.fullName}
                            </Link>
                          </td>
                          <td className="text-muted">{f.code}</td>
                          <td>{formatPhone(f.phone)}</td>
                          <td className="d-none d-lg-table-cell">{t(f.payoutChannel === "MOBILE_MONEY" ? "farmers.channelMobile" : "farmers.channelBank")}</td>
                          <td className="d-none d-lg-table-cell">{isLocale(f.locale) ? LOCALE_NAMES[f.locale] : f.locale}</td>
                          <td>
                            <span className={`badge rounded-pill font-size-12 ${f.consent ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"}`}>
                              {t((f.consent ? "farmers.consentYes" : "farmers.consentNo") as Key)}
                            </span>
                          </td>
                          <td className="text-end">{f.deliveries}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <UrlPager path="/farmers" page={page} size={PAGE_SIZE} total={data.total} q={q} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
