import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { getT } from "@/i18n/server";
import { listPaymentsPage } from "@/lib/bank/queries";
import { formatDateTime, formatTzs } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import PaymentActions from "./PaymentActions";
import BankPaymentActions from "./BankPaymentActions";
import CheckStatus from "./CheckStatus";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("payments.pageTitle")} · Agrismart` };
}
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = { PENDING: "warning", APPROVED: "info", REJECTED: "danger", PAID: "success", FAILED: "danger" };

export default async function PaymentsPage() {
  const session = await requireSection("payments");
  const { t, locale } = await getT();
  const data = await listPaymentsPage(session);
  const canAct = canAccess(session.role, "approvals");

  return (
    <>
      <PageTitle title={t("payments.pageTitle")} subtitle={t("payments.pageSubtitle")} />
      {!data ? (
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          </div>
        </div>
      ) : (
        <>
          {data.held.length > 0 && (
            <div className="card dx-card">
              <div className="card-body">
                <h5 className="card-title mb-1">{t("payments.heldTitle")} <span className="badge bg-warning-subtle text-warning">{data.held.length}</span></h5>
                <div className="text-muted dx-s mb-3">{t("payments.heldText")}</div>
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <tbody>
                      {data.held.map((d) => (
                        <tr key={d.id}>
                          <td><Link href={`/deliveries/${d.id}`} className="fw-semibold">{d.number}</Link></td>
                          <td>{d.farmer}</td>
                          <td className="text-end">{formatTzs(d.amount, locale)}</td>
                          <td className="text-muted dx-s">{d.why ? t(`approvals.hold.${d.why}`) : t("payments.readyToSend")}</td>
                          <td className="text-end">{canAct && <PaymentActions id={d.id} number={d.number} kind="send" />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          <div className="card dx-card">
            <div className="card-body">
              {data.rows.length === 0 ? (
                <EmptyState tone="primary" icon="bx-wallet" title={t("payments.empty")} text={t("payments.emptyText")} />
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>{t("delivery.colNumber")}</th>
                        <th>{t("delivery.colFarmer")}</th>
                        <th className="text-end">{t("payments.colAmount")}</th>
                        <th>{t("payments.colStatus")}</th>
                        <th className="d-none d-lg-table-cell">{t("payments.colBank")}</th>
                        <th className="d-none d-lg-table-cell">{t("payments.colSent")}</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.id}>
                          <td><Link href={`/deliveries/${r.deliveryId}`} className="fw-semibold">{r.number}</Link></td>
                          <td>{r.farmer}</td>
                          <td className="text-end fw-semibold">{formatTzs(r.amount, locale)}</td>
                          <td>
                            <span className={`badge rounded-pill bg-${TONE[r.status] ?? "secondary"}-subtle text-${TONE[r.status] ?? "secondary"} font-size-12`}>{t(`payments.status.${r.status}` as never)}</span>
                            {r.bankReference && <div className="text-muted dx-s">{t("payments.ref", { ref: r.bankReference })}</div>}
                            {r.failureReason && <div className="text-muted dx-s">{t("payments.reason", { reason: r.failureReason })}</div>}
                          </td>
                          <td className="d-none d-lg-table-cell">{r.bank}</td>
                          <td className="d-none d-lg-table-cell text-muted dx-s">{formatDateTime(r.sentAt, locale)}</td>
                          <td className="text-end">
                            {r.waiting && canAct && <CheckStatus id={r.id} />}
                            {session.role === "BANK_OFFICER" ? (r.viaAggregator ? null : (
                              <BankPaymentActions id={r.id} number={r.number} status={r.status} />)
                            ) : (
                              canAct && r.status === "FAILED" && <PaymentActions id={r.deliveryId} number={r.number} kind="retry" />
                            )}
                          </td>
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
