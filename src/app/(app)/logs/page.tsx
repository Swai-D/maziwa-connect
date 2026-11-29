import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { LOCALE_NAMES, isLocale, type Key, type TFn } from "@/i18n";
import { getT } from "@/i18n/server";
import { PAGE_SIZE, listAudit } from "@/lib/logs/queries";
import { formatDateTime } from "@/lib/ui/format";
import { statusLabel } from "@/lib/ui/status";
import { EmptyState } from "@/components/ui/Display";
import UrlPager from "@/components/ui/UrlPager";
import PageTitle from "../PageTitle";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("logs.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

type SP = { who?: string; action?: string; entity?: string; from?: string; to?: string; page?: string };

/** Text for a key if the dictionary has it, otherwise the raw code (new actions never break the page). */
const tr = (t: TFn, key: string, fallback: string) => {
  const v = t(key as Key);
  return v === key ? fallback : v;
};

function value(t: TFn, field: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return t(v ? "common.yes" : "common.no");
  if (field === "status" && typeof v === "string") return statusLabel(v, t);
  if (field === "locale" && isLocale(v)) return LOCALE_NAMES[v];
  if (field === "payoutChannel") return t(v === "MOBILE_MONEY" ? "farmers.channelMobile" : "farmers.channelBank");
  return String(v);
}

export default async function LogsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await requireSection("logs");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const f = {
    who: (sp.who ?? "").slice(0, 40),
    action: (sp.action ?? "").slice(0, 40),
    entity: (sp.entity ?? "").slice(0, 40),
    from: (sp.from ?? "").slice(0, 10),
    to: (sp.to ?? "").slice(0, 10),
    page: Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1),
  };
  const data = await listAudit(session, f);
  const link = (r: { entity: string; entityId: string | null; label: string | null }) => {
    const text = r.label ?? r.entityId ?? "";
    if (r.entityId && r.entity === "Delivery") return <Link href={`/deliveries/${r.entityId}`}>{text}</Link>;
    if (r.entityId && r.entity === "Farmer") return <Link href={`/farmers/${r.entityId}`}>{text}</Link>;
    return text;
  };

  return (
    <>
      <PageTitle title={t("logs.pageTitle")} subtitle={t("logs.pageSubtitle")} />
      <div className="card dx-card">
        <div className="card-body">
          {!data ? (
            <EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} />
          ) : (
            <>
              <form className="row g-2 align-items-end mb-3" action="/logs">
                <div className="col-6 col-lg-2">
                  <label className="form-label dx-s" htmlFor="lg-who">{t("logs.filterWho")}</label>
                  <select id="lg-who" name="who" className="form-select" defaultValue={f.who}>
                    <option value="">{t("logs.all")}</option>
                    {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div className="col-6 col-lg-2">
                  <label className="form-label dx-s" htmlFor="lg-action">{t("logs.filterAction")}</label>
                  <select id="lg-action" name="action" className="form-select" defaultValue={f.action}>
                    <option value="">{t("logs.all")}</option>
                    {data.actions.map((a) => <option key={a} value={a}>{tr(t, `logs.action.${a}`, a)}</option>)}
                  </select>
                </div>
                <div className="col-6 col-lg-2">
                  <label className="form-label dx-s" htmlFor="lg-entity">{t("logs.filterRecord")}</label>
                  <select id="lg-entity" name="entity" className="form-select" defaultValue={f.entity}>
                    <option value="">{t("logs.all")}</option>
                    {data.entities.map((e) => <option key={e} value={e}>{tr(t, `logs.entity.${e}`, e)}</option>)}
                  </select>
                </div>
                <div className="col-6 col-lg-2">
                  <label className="form-label dx-s" htmlFor="lg-from">{t("logs.from")}</label>
                  <input id="lg-from" type="date" name="from" className="form-control" defaultValue={f.from} />
                </div>
                <div className="col-6 col-lg-2">
                  <label className="form-label dx-s" htmlFor="lg-to">{t("logs.to")}</label>
                  <input id="lg-to" type="date" name="to" className="form-control" defaultValue={f.to} />
                </div>
                <div className="col-6 col-lg-2 d-flex gap-2">
                  <button className="btn btn-primary" type="submit">{t("logs.apply")}</button>
                  <Link className="btn btn-light" href="/logs">{t("logs.clear")}</Link>
                </div>
              </form>
              {data.rows.length === 0 ? (
                <EmptyState tone="info" icon="bx-history" title={t("logs.emptyTitle")} text={t("logs.emptyText")} />
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>{t("logs.colWhen")}</th>
                        <th>{t("logs.colWho")}</th>
                        <th>{t("logs.colAction")}</th>
                        <th>{t("logs.colRecord")}</th>
                        <th>{t("logs.colDetails")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="text-nowrap text-muted">{formatDateTime(r.createdAt, locale)}</td>
                          <td>{r.actor ?? t("logs.system")}</td>
                          <td>{tr(t, `logs.action.${r.action}`, r.action)}</td>
                          <td>
                            <span className="text-muted">{tr(t, `logs.entity.${r.entity}`, r.entity)}</span> {link(r)}
                          </td>
                          <td className="dx-s">
                            {r.changes.map((c) => (
                              <div key={c.field}>
                                <span className="text-muted">{tr(t, `farmers.field.${c.field}`, c.field)}:</span> {value(t, c.field, c.old)} → {value(t, c.field, c.new)}
                              </div>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <UrlPager path="/logs" page={f.page} size={PAGE_SIZE} total={data.total} q="" extra={{ who: f.who, action: f.action, entity: f.entity, from: f.from, to: f.to }} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
