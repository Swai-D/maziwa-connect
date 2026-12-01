import { accessFor, requireSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/ui/format";
import PageTitle from "../PageTitle";
import { usageFor } from "@/lib/platform/limit-check";
import NoticeForm from "./NoticeForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("subscription.title")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function SubscriptionPage() {
  const session = await requireSession();
  const { t, locale } = await getT();
  const a = await accessFor(session);
  const plan = a ? ((await db.subscriptionPlan.findUnique({ where: { code: a.plan }, select: { name: true } }).catch(() => null)) as { name: string } | null) : null;
  const usage = session.role === "ADMIN" ? await usageFor(db, session.organizationId).catch(() => null) : null;
  const waiting = session.role === "ADMIN" ? await db.paymentNotice.count({ where: { organizationId: session.organizationId, status: "PENDING" } }).catch(() => 0) : 0;
  const msg = a?.state === "readonly" ? "subscription.readonly" : a?.state === "grace" ? "subscription.grace" : "subscription.ok";
  return (
    <>
      <PageTitle title={t("subscription.title")} subtitle={t("subscription.subtitle")} />
      <div className="card dx-card">
        <div className="card-body">
          <p className="mb-2">{t(msg)}</p>
          {a && <p className="text-muted mb-2">{t("subscription.plan", { plan: plan?.name ?? a.plan })}{a.endsOn ? ` · ${t("subscription.until", { date: formatDate(a.endsOn, locale) })}` : ""}</p>}
          {a?.daysLeft !== null && a?.daysLeft !== undefined && a.daysLeft >= 0 && <p className="text-muted mb-2">{t("subscription.daysLeft", { n: a.daysLeft })}</p>}
          {a?.state !== "active" && <p className="mb-0 fw-semibold">{t("subscription.contact")}</p>}
        </div>
      </div>
      {usage && (
        <div className="card dx-card">
          <div className="card-body">
            <h5 className="card-title">{t("subscription.usageTitle")}</h5>
            <div>{t("platform.plansPage.maxUsers")}: {t("limits.usage", { used: usage.users, limit: usage.limits.users ?? t("limits.unlimited") })}</div>
            <div>{t("platform.plansPage.maxFarmers")}: {t("limits.usage", { used: usage.farmers, limit: usage.limits.farmers ?? t("limits.unlimited") })}</div>
          </div>
        </div>
      )}
      {session.role === "ADMIN" && (
        <div className="card dx-card">
          <div className="card-body">
            <h5 className="card-title">{t("subscription.noticeTitle")}</h5>
            <p className="text-muted">{t("subscription.noticeText")}</p>
            {waiting > 0 && <div className="alert alert-info py-2">{t("subscription.noticeWaiting", { n: waiting })}</div>}
            <NoticeForm />
          </div>
        </div>
      )}
    </>
  );
}
