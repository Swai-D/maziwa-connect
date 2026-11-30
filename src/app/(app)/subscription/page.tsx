import { accessFor, requireSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import PageTitle from "../PageTitle";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("subscription.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function SubscriptionPage() {
  const session = await requireSession();
  const { t } = await getT();
  const a = await accessFor(session);
  const msg = a?.state === "readonly" ? "subscription.readonly" : a?.state === "grace" ? "subscription.grace" : "subscription.ok";
  return (
    <>
      <PageTitle title={t("subscription.title")} subtitle={t("subscription.subtitle")} />
      <div className="card dx-card">
        <div className="card-body">
          <p className="mb-2">{t(msg)}</p>
          {a?.daysLeft !== null && a?.daysLeft !== undefined && a.daysLeft >= 0 && <p className="text-muted mb-2">{t("subscription.daysLeft", { n: a.daysLeft })}</p>}
          {a?.state !== "active" && <p className="mb-0 fw-semibold">{t("subscription.contact")}</p>}
        </div>
      </div>
    </>
  );
}
