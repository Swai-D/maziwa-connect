import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { SMS_PAGE_SIZE, listSms } from "@/lib/sms/queries";
import { getSmsConfig } from "@/lib/settings/store";
import { formatDateTime } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import UrlPager from "@/components/ui/UrlPager";
import PageTitle from "../PageTitle";
import SmsActions from "./SmsActions";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("sms.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = { QUEUED: "warning", SENT: "success", FAILED: "danger" };

export default async function SmsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireSection("sms");
  const { t, locale } = await getT();
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const data = await listSms(session, page);
  const mode = (await getSmsConfig(session.organizationId)).mode;

  return (
    <>
      <PageTitle title={t("sms.pageTitle")} subtitle={t("sms.pageSubtitle")} />
      {mode !== "live" && <div className="alert alert-warning">{t(mode === "mock" ? "sms.modeMock" : "sms.modeTest")}</div>}
      <div className="card dx-card">
        <div className="card-body">
          {!data ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : data.rows.length === 0 ? (
            <EmptyState tone="primary" icon="bx-message-square-dots" title={t("sms.empty")} text={t("sms.emptyText")} />
          ) : (
            <>
              <div className="table-responsive">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th>{t("sms.colTime")}</th>
                      <th>{t("sms.colTo")}</th>
                      <th>{t("sms.colMessage")}</th>
                      <th>{t("sms.colStatus")}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="text-muted dx-s text-nowrap">{formatDateTime(r.createdAt, locale)}</td>
                        <td>
                          {r.phone}
                          {r.deliveryId && r.number && <div className="dx-s"><Link href={`/deliveries/${r.deliveryId}`}>{r.number}</Link></div>}
                        </td>
                        <td style={{ maxWidth: 420 }}>{r.body}</td>
                        <td>
                          <span className={`badge bg-${TONE[r.status] ?? "secondary"}-subtle text-${TONE[r.status] ?? "secondary"}`}>{t(`sms.status.${r.status}` as never)}</span>
                          {r.error && <div className="text-danger dx-s">{r.error}</div>}
                        </td>
                        <td className="text-end">{r.status === "FAILED" && <SmsActions id={r.id} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <UrlPager path="/sms" page={page} size={SMS_PAGE_SIZE} total={data.total} q="" extra={{}} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
