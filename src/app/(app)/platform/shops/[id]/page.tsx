import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { getShop } from "@/lib/platform/queries";
import { formatDate, formatTzs } from "@/lib/ui/format";
import PageTitle from "../../../PageTitle";
import ShopDetail from "./ShopDetail";

export const dynamic = "force-dynamic";

export default async function ShopPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSection("platform");
  const { t, locale } = await getT();
  const { id } = await params;
  const data = await getShop(id);
  if (!data) notFound();
  const { shop, owner, plan, payments } = data;
  const ends = shop.status === "TRIAL" ? shop.trialEndsAt : shop.paidUntil;
  return (
    <>
      <PageTitle title={shop.name} subtitle={<Link href="/platform">← {t("platform.shopPage.back")}</Link>} />
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="card dx-card"><div className="card-body">
            <h5 className="card-title mb-3">{t("platform.shopPage.details")}</h5>
            <ShopDetail
              deleted={shop.deleted}
              plans={plan ? { [plan.code]: { monthlyPrice: plan.monthlyPrice, annualPrice: plan.annualPrice } } : {}}
              shop={{ id: shop.id, name: shop.name, plan: shop.plan }}
              owner={owner ?? { name: "", email: "" }}
              limits={{ users: shop.limitUsers, farmers: shop.limitFarmers, planUsers: plan?.maxUsers ?? null, planFarmers: plan?.maxFarmers ?? null }}
            />
            <dl className="row mb-0 mt-3 dx-s">
              <dt className="col-5 text-muted">{t("platform.shopPage.plan")}</dt><dd className="col-7">{plan?.name ?? shop.plan}</dd>
              <dt className="col-5 text-muted">{t("platform.shopPage.status")}</dt><dd className="col-7">{shop.deleted ? t("platform.status.DELETED") : t(`platform.access.${shop.access}` as Key)}</dd>
              <dt className="col-5 text-muted">{t("platform.shopPage.ends")}</dt><dd className="col-7">{ends ? formatDate(ends, locale) : t("platform.noEnd")}</dd>
              <dt className="col-5 text-muted">{t("platform.shopPage.usage")}</dt><dd className="col-7">{t("platform.usage", { users: shop.users, farmers: shop.farmers, deliveries: shop.deliveries })}</dd>
            </dl>
          </div></div>
        </div>
        <div className="col-lg-7">
          <div className="card dx-card"><div className="card-body">
            <h5 className="card-title mb-3">{t("platform.shopPage.history")}</h5>
            {payments.length === 0 ? <div className="text-muted">{t("platform.shopPage.noHistory")}</div> : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead><tr><th>{t("platform.paymentsPage.col.date")}</th><th>{t("platform.paymentsPage.col.period")}</th><th className="text-end">{t("platform.paymentsPage.col.amount")}</th><th className="d-none d-md-table-cell">{t("platform.paymentsPage.col.method")}</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="dx-s">{formatDate(p.paidOn, locale)}{p.reference && <div className="text-muted">{p.reference}</div>}</td>
                        <td className="dx-s text-muted">{formatDate(p.periodStart, locale)} → {formatDate(p.periodEnd, locale)}</td>
                        <td className="text-end fw-semibold">{formatTzs(p.amount, locale)}{p.discount > 0 && <div className="text-muted dx-s fw-normal">{t("platform.paymentsPage.discount", { amount: formatTzs(p.discount, locale), reason: p.discountReason ?? "" })}</div>}</td>
                        <td className="d-none d-md-table-cell dx-s">{t(`platform.method.${p.method}` as Key)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div></div>
        </div>
      </div>
    </>
  );
}
