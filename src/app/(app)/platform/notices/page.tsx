import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { listNotices } from "@/lib/platform/queries";
import { formatDateTime, formatTzs } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../../PageTitle";
import Tabs from "../Tabs";
import HandleButton from "./HandleButton";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.noticesPage.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireSection("platform");
  const { t, locale } = await getT();
  const all = (await searchParams).status === "all";
  const rows = await listNotices(all);
  return (
    <>
      <PageTitle title={t("platform.noticesPage.title")} subtitle={t("platform.noticesPage.subtitle")} actions={<Link className="btn btn-outline-primary btn-sm" href={all ? "/platform/notices" : "/platform/notices?status=all"}>{all ? t("platform.noticesPage.pending") : t("platform.noticesPage.all")}</Link>} />
      <Tabs active="notices" />
      <div className="card dx-card">
        <div className="card-body">
          {!rows ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : rows.length === 0 ? (
            <div className="text-muted">{t("platform.noticesPage.empty")}</div>
          ) : (
            <ul className="list-unstyled mb-0">
              {rows.map((n) => (
                <li key={n.id} className="border-top py-3 d-flex flex-wrap gap-2 justify-content-between">
                  <div>
                    <div className="fw-semibold">{t("platform.noticesPage.from", { shop: n.shop, when: formatDateTime(n.createdAt, locale) })}</div>
                    <div className="dx-s text-muted">
                      {n.method && <span className="me-2">{t(`platform.method.${n.method}` as Key)}</span>}
                      {n.reference && <span className="me-2"><code>{n.reference}</code></span>}
                      {n.amount !== null && <span>{t("platform.noticesPage.amount", { amount: formatTzs(n.amount, locale) })}</span>}
                    </div>
                    {n.message && <div className="mt-1">{n.message}</div>}
                  </div>
                  <div className="d-flex gap-2 align-items-start">
                    <Link className="btn btn-sm btn-light" href={`/platform/shops/${n.shopId}`}>{t("platform.noticesPage.recordFor")}</Link>
                    {n.status === "PENDING" ? <HandleButton id={n.id} /> : <span className="badge bg-success-subtle text-success align-self-center">{t("platform.noticesPage.handled")}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
