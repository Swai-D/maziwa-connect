import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { listApprovals, type ApprovalRow } from "@/lib/deliveries/queries";
import { formatLitres, formatTzs, timeAgo } from "@/lib/ui/format";
import { EmptyState, GradeBadge } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import ApprovalActions from "./ApprovalActions";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("approvals.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  const session = await requireSection("approvals");
  const { t, locale } = await getT();
  const data = await listApprovals(session);

  const table = (rows: ApprovalRow[], mode: "decide" | "price") => (
    <div className="table-responsive">
      <table className="table align-middle mb-0">
        <thead>
          <tr>
            <th>{t("delivery.colNumber")}</th>
            <th>{t("delivery.colFarmer")}</th>
            <th className="text-end">{t("delivery.colLitres")}</th>
            <th>{t("delivery.colGrade")}</th>
            {mode === "decide" && <th className="text-end">{t("delivery.colTotal")}</th>}
            <th className="d-none d-lg-table-cell">{t("approvals.colRecordedBy")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td>
                <Link href={`/deliveries/${d.id}`} className="fw-semibold">{d.number}</Link>
                <div className="text-muted dx-s">{timeAgo(d.createdAt, t)}</div>
              </td>
              <td>{d.farmer}</td>
              <td className="text-end">{formatLitres(d.litres, locale)}</td>
              <td><GradeBadge grade={d.grade} t={t} /></td>
              {mode === "decide" && <td className="text-end fw-semibold">{d.total === null ? "—" : formatTzs(d.total, locale)}</td>}
              <td className="d-none d-lg-table-cell">
                {d.recordedBy}
                {d.own && <span className="badge bg-secondary-subtle text-secondary ms-1">{t("approvals.own")}</span>}
              </td>
              <td className="text-end">
                <ApprovalActions id={d.id} number={d.number} total={d.total} own={d.own} mode={mode} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageTitle title={t("approvals.pageTitle")} subtitle={t("approvals.pageSubtitle")} />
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
              <h5 className="card-title mb-3">{t("approvals.pendingTitle")} {data.pending.length > 0 && <span className="badge bg-warning-subtle text-warning">{data.pending.length}</span>}</h5>
              {data.pending.length ? table(data.pending, "decide") : <EmptyState icon="bx-check-circle" title={t("approvals.pendingEmpty")} />}
            </div>
          </div>
          {data.unpriced.length > 0 && (
            <div className="card dx-card">
              <div className="card-body">
                <h5 className="card-title mb-1">{t("approvals.unpricedTitle")}</h5>
                <div className="text-muted dx-s mb-3">{t("approvals.unpricedText")}</div>
                {table(data.unpriced, "price")}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
