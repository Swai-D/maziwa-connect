import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { getBankApiPage } from "@/lib/bank/queries";
import { formatDateTime } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import BankApiAdmin from "./BankApiAdmin";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("bankApi.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function BankApiPage() {
  const session = await requireSection("bank-api");
  const { t, locale } = await getT();
  const data = await getBankApiPage(session);
  const isAdmin = session.role === "ADMIN";

  return (
    <>
      <PageTitle title={t("bankApi.pageTitle")} subtitle={t("bankApi.pageSubtitle")} />
      {!data ? (
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          </div>
        </div>
      ) : (
        <>
          <div className="card dx-card">
            <div className="card-body">
              <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center">
                <div>
                  <h5 className="card-title mb-1">{t("bankApi.docsTitle")}</h5>
                  <div className="text-muted dx-s">{t("bankApi.baseUrl")}: <code>/api/v1</code></div>
                </div>
                <a className="btn btn-outline-primary btn-sm" href="/assets/openapi.yaml" target="_blank" rel="noreferrer">
                  <i className="bx bx-book me-1" />{t("bankApi.docsLink")}
                </a>
              </div>
            </div>
          </div>
          <BankApiAdmin clients={data.clients.map((c) => ({ ...c, createdAt: formatDateTime(c.createdAt, locale) }))} isAdmin={isAdmin} />
          <div className="card dx-card">
            <div className="card-body">
              <h5 className="card-title mb-3">{t("bankApi.logTitle")}</h5>
              {data.logs.length === 0 ? (
                <div className="text-muted">{t("bankApi.logEmpty")}</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>{t("bankApi.colTime")}</th>
                        <th>{t("bankApi.colDir")}</th>
                        <th>{t("bankApi.colCall")}</th>
                        <th>{t("bankApi.colResult")}</th>
                        <th className="d-none d-md-table-cell text-end">{t("bankApi.colMs")}</th>
                        <th className="d-none d-lg-table-cell">{t("bankApi.colNote")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.logs.map((l) => (
                        <tr key={l.id}>
                          <td className="text-muted dx-s">{formatDateTime(l.createdAt, locale)}</td>
                          <td>{l.direction === "OUT" ? t("bankApi.dirOut") : t("bankApi.dirIn")}</td>
                          <td><code>{l.method} {l.path}</code>{l.bank && <div className="text-muted dx-s">{l.bank}</div>}</td>
                          <td><span className={`badge bg-${l.ok ? "success" : "danger"}-subtle text-${l.ok ? "success" : "danger"}`}>{l.status}</span></td>
                          <td className="d-none d-md-table-cell text-end text-muted dx-s">{l.durationMs}</td>
                          <td className="d-none d-lg-table-cell text-muted dx-s">{l.note ?? ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
