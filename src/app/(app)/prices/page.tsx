import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { getSetup } from "@/lib/deliveries/queries";
import { bandText, paramLabel } from "@/lib/grading/labels";
import { formatDate } from "@/lib/ui/format";
import { GradeBadge, EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import PriceForm from "./PriceForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("prices.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function PricesPage() {
  const session = await requireSection("prices");
  const { t, locale } = await getT();
  const setup = await getSetup(session.organizationId);
  const none = !setup || Object.values(setup.prices).every((p) => p === null);

  return (
    <>
      <PageTitle title={t("prices.pageTitle")} subtitle={t("prices.pageSubtitle")} />
      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title mb-1">{t("prices.current")}</h5>
          <div className="text-muted dx-s mb-3">
            {setup?.pricesSince && !none ? t("prices.since", { date: formatDate(setup.pricesSince, locale) }) : t("prices.none")}
          </div>
          <PriceForm initial={setup?.prices ?? { GRADE_1: null, GRADE_2: null, GRADE_3: null, GRADE_4: null }} />
        </div>
      </div>
      <div className="card dx-card">
        <div className="card-body">
          <h5 className="card-title mb-1">{t("prices.rules")}</h5>
          {setup ? (
            <>
              <div className="text-muted dx-s mb-1">{t("prices.profile", { name: setup.profile.name, version: setup.profile.version })}</div>
              <div className="text-muted dx-s mb-3">{t("prices.rulesNote")}</div>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr>
                      <th>{t("prices.colTest")}</th>
                      {(["GRADE_1", "GRADE_2", "GRADE_3"] as const).map((g) => (
                        <th key={g}><GradeBadge grade={g} t={t} /></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {setup.profile.rules.parameters.map((p) => (
                      <tr key={p.key}>
                        <td>
                          {paramLabel(t, p.key)}
                          {p.type === "number" && p.unit ? <span className="text-muted"> ({p.unit})</span> : null}
                        </td>
                        {p.grades ? (
                          (["GRADE_1", "GRADE_2", "GRADE_3"] as const).map((g) => (
                            <td key={g}>{bandText(t, p, g)}</td>
                          ))
                        ) : (
                          <td colSpan={3} className="text-muted">{t("prices.recordOnly")}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-muted dx-s mt-2">{t("prices.grade4")}</div>
            </>
          ) : (
            <EmptyState tone="warning" icon="bx-slider-alt" title={t("prices.noProfile")} />
          )}
        </div>
      </div>
    </>
  );
}
