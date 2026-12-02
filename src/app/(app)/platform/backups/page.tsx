import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { backupHealth, listBackupRuns } from "@/lib/platform/queries";
import { formatDateTime } from "@/lib/ui/format";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../../PageTitle";
import Tabs from "../Tabs";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.backups.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

const mb = (n: number | null) => (n === null ? "–" : `${(n / 1024 / 1024).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`);
const TONE = { OK: "success", OFFSITE_FAILED: "warning", FAILED: "danger", STALE: "danger", NONE: "secondary" } as const;

export default async function BackupsPage() {
  await requireSection("platform", { readsOnly: true });
  const { t, locale } = await getT();
  const runs = await listBackupRuns();
  const maxAge = Number(process.env.BACKUP_MAX_AGE_HOURS) > 0 ? Number(process.env.BACKUP_MAX_AGE_HOURS) : 12;
  const health = backupHealth(runs, new Date(), maxAge);
  const lastGood = runs.find((r) => r.status === "OK" || r.status === "OFFSITE_FAILED");
  return (
    <>
      <PageTitle title={t("platform.backups.title")} subtitle={t("platform.backups.subtitle")} />
      <Tabs active="backups" />
      <div className={`alert alert-${TONE[health]} d-flex justify-content-between align-items-start`}>
        <div>
          <b>{t(`platform.backups.health.${health}` as "platform.backups.health.OK")}</b>
          <div className="small">{t(`platform.backups.healthHelp.${health}` as "platform.backups.healthHelp.OK", { hours: maxAge })}</div>
        </div>
        {lastGood && <div className="small text-end">{t("platform.backups.lastGood")}<br /><b>{formatDateTime(lastGood.startedAt, locale)}</b></div>}
      </div>
      {runs.length === 0 ? (
        <EmptyState icon="bx-data" title={t("platform.backups.none")} />
      ) : (
        <div className="card dx-card">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead><tr><th>{t("platform.backups.when")}</th><th>{t("platform.backups.status")}</th><th className="text-end">{t("platform.backups.size")}</th><th>{t("platform.backups.offsite")}</th><th>{t("platform.backups.file")}</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDateTime(r.startedAt, locale)}</td>
                    <td><span className={`badge bg-${r.status === "OK" ? "success" : r.status === "FAILED" ? "danger" : "warning"}-subtle text-${r.status === "OK" ? "success" : r.status === "FAILED" ? "danger" : "warning"}`}>{r.status}</span>{r.error && <div className="small text-muted">{r.error}</div>}</td>
                    <td className="text-end">{mb(r.bytes)}</td>
                    <td>{r.offsite ? t("platform.backups.yes") : t("platform.backups.no")}</td>
                    <td className="small text-muted text-break">{r.file ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-muted small mt-3">{t("platform.backups.how")}</p>
    </>
  );
}
