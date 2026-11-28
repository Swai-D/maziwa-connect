import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { getSetup } from "@/lib/deliveries/queries";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import NewDeliveryWizard from "./NewDeliveryWizard";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("delivery.newTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function NewDeliveryPage() {
  const session = await requireSection("new-delivery");
  const { t } = await getT();
  const setup = await getSetup(session.organizationId);
  return (
    <>
      <PageTitle title={t("delivery.newTitle")} subtitle={t("delivery.newSubtitle")} />
      {setup ? (
        <NewDeliveryWizard rules={setup.profile.rules} prices={setup.prices} />
      ) : (
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-slider-alt" title={t("delivery.noSetupTitle")} text={t("delivery.noSetupText")} />
          </div>
        </div>
      )}
    </>
  );
}
