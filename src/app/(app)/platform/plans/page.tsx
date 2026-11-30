import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { listPlans } from "@/lib/platform/queries";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../../PageTitle";
import Tabs from "../Tabs";
import PlansAdmin from "./PlansAdmin";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("platform.plansPage.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function PlansPage() {
  await requireSection("platform");
  const { t } = await getT();
  const plans = await listPlans();
  return (
    <>
      <PageTitle title={t("platform.plansPage.title")} subtitle={t("platform.plansPage.subtitle")} />
      <Tabs active="plans" />
      {!plans ? (
        <div className="card dx-card"><div className="card-body"><EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} /></div></div>
      ) : (
        <PlansAdmin plans={plans} />
      )}
    </>
  );
}
