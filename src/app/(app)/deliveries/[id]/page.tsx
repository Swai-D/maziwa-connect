import { formatTrackingCode } from "@/lib/track";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { getDelivery } from "@/lib/deliveries/queries";
import { GRADES } from "@/lib/grading/engine";
import { paramLabel, readingText } from "@/lib/grading/labels";
import { formatDate, formatLitres, formatTzs, timeAgo } from "@/lib/ui/format";
import { statusLabel } from "@/lib/ui/status";
import { canAccess } from "@/lib/auth/permissions";
import { GradeBadge, StatusBadge } from "@/components/ui/Display";
import ApprovalActions from "../../approvals/ApprovalActions";
import ReceiptsCard from "./ReceiptsCard";
import { receiptAllowed } from "@/lib/receipts/core";
import { listReceiptsFor } from "@/lib/receipts/queries";
import PageTitle from "../../PageTitle";

export const dynamic = "force-dynamic";

export default async function DeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSection("deliveries");
  const { t, locale } = await getT();
  const { id } = await params;
  const d = await getDelivery(session, id);
  if (!d) notFound();
  const receipts = await listReceiptsFor(session, d.id);

  const row = (label: string, value: React.ReactNode) => (
    <div className="d-flex justify-content-between py-2 border-bottom">
      <span className="text-muted">{label}</span>
      <span className="fw-medium text-end">{value}</span>
    </div>
  );

  return (
    <>
      <PageTitle
        title={d.number}
        subtitle={
          <>
            <Link href="/deliveries">{t("delivery.back2")}</Link> · {formatDate(d.createdAt, locale)}
          </>
        }
        actions={
          <>
            <StatusBadge status={d.status} t={t} />
            {d.status === "PENDING_APPROVAL" && canAccess(session.role, "approvals") && (
              <ApprovalActions id={d.id} number={d.number} total={d.total} own={d.recordedById === session.userId} mode="decide" />
            )}
          </>
        }
      />
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-2">{t("delivery.summary")}</h5>
              {row(t("delivery.colFarmer"), <Link href={`/farmers/${d.farmer.id}`}>{d.farmer.fullName}</Link>)}
              {d.trackingCode && row(t("delivery.trackingCode"), formatTrackingCode(d.trackingCode))}
              {row(t("delivery.colLitres"), formatLitres(d.litres, locale))}
              {row(t("delivery.colGrade"), <GradeBadge grade={d.grade} t={t} />)}
              {row(t("delivery.pricePerLitre"), d.pricePerLitre === null ? t("delivery.notPriced") : formatTzs(d.pricePerLitre, locale))}
              {row(t("delivery.total"), d.total === null ? "—" : formatTzs(d.total, locale))}
              {row(t("delivery.recordedBy"), d.recordedBy)}
              {d.approvedBy && row(t("delivery.approvedBy"), `${d.approvedBy}${d.approvedAt ? ` · ${formatDate(d.approvedAt, locale)}` : ""}`)}
              {d.rejectionReason && <div className="alert alert-danger mt-3 mb-0">{d.rejectionReason === "grade4" ? t("delivery.rejection.grade4") : d.rejectionReason}</div>}
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-2">{t("delivery.readings")}</h5>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-2">
                  <thead>
                    <tr>
                      <th>{t("delivery.colTest")}</th>
                      <th>{t("delivery.colValue")}</th>
                      <th>{t("delivery.colResult")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.assessment.map((a) => (
                      <tr key={a.key}>
                        <td>{paramLabel(t, a.key)}</td>
                        <td>{readingText(t, d.profile?.rules.parameters.find((p) => p.key === a.key), a.value)}</td>
                        <td><GradeBadge grade={a.grade && (GRADES as readonly string[]).includes(a.grade) ? a.grade : null} t={t} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.limiting.length > 0 && <div className="text-muted dx-s">{t("grading.limitedBy", { tests: d.limiting.map((k) => paramLabel(t, k)).join(", ") })}</div>}
              {d.profile && <div className="text-muted dx-s mt-1">{t("delivery.rulesUsed")}: {t("prices.profile", { name: d.profile.name, version: d.profile.version })}</div>}
            </div>
          </div>
        </div>
        <div className="col-12">
          <ReceiptsCard deliveryId={d.id} receipts={receipts} allowed={{ DELIVERY: receiptAllowed("DELIVERY", d.status), PAYMENT: receiptAllowed("PAYMENT", d.status) }} />
        </div>
        <div className="col-12">
          <div className="card dx-card mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">{t("delivery.timeline")}</h5>
              <ul className="dx-tl list-unstyled mb-0">
                {d.events.map((e) => (
                  <li key={e.id}>
                    <span className="dx-dot" />
                    <div>
                      <b>{statusLabel(e.toStatus, t)}</b> <span className="text-muted">{t("delivery.by", { name: e.actor ?? t("delivery.system") })}</span>
                    </div>
                    {e.note && <div className="dx-s">{e.note === "grade4" ? t("delivery.rejection.grade4") : e.note === "payment_request" ? t("delivery.note.paymentRequest") : e.note}</div>}
                    <div className="text-muted dx-s">{formatDate(e.createdAt, locale)} · {timeAgo(e.createdAt, t)}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
