import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { LOCALE_NAMES, isLocale, type Key } from "@/i18n";
import { getT } from "@/i18n/server";
import { getFarmer } from "@/lib/farmers/queries";
import { formatPhone } from "@/lib/phone";
import { formatDate, timeAgo, formatLitres } from "@/lib/ui/format";
import { statusInfo } from "@/lib/ui/status";
import { Avatar, EmptyState, ListRow, StatusBadge } from "@/components/ui/Display";
import PageTitle from "../../PageTitle";
import FarmerModal from "../FarmerModal";
import StatementsCard from "./StatementsCard";
import { listStatementsFor } from "@/lib/statements/queries";
import { scoreFarmer } from "@/lib/scoring/queries";
import type { ScoreResult } from "@/lib/scoring/core";
import CreditCard from "./CreditCard";
import HerdCard from "./HerdCard";
import InsuranceCard from "./InsuranceCard";
import { assessEligibility } from "@/lib/insurance/core";
import { listAnimals } from "@/lib/herd/queries";
import { eatDay } from "@/lib/statements/core";

export const dynamic = "force-dynamic";

export default async function FarmerPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSection("farmers");
  const { t, locale } = await getT();
  const { id } = await params;
  const f = await getFarmer(session, id);
  if (!f) notFound();
  const statements = await listStatementsFor(session, f.id);
  const animals = await listAnimals(session, f.id);
  // Credit readiness is shown to managers and admins only; a failure here must not break the page.
  let credit: ScoreResult | null = null;
  if (session.role === "ADMIN" || session.role === "CENTER_MANAGER") {
    try {
      credit = await scoreFarmer(session.organizationId, f.id);
    } catch (e) {
      console.error("Credit readiness failed:", e);
    }
  }

  const row = (label: string, value: React.ReactNode) => (
    <div className="d-flex justify-content-between py-2 border-bottom">
      <span className="text-muted">{label}</span>
      <span className="fw-medium text-end">{value}</span>
    </div>
  );

  // Insurance eligibility needs the delivery history from the scorecard, so it is shown with it.
  const insurance = credit
    ? assessEligibility({ consent: f.insuranceConsent, history: credit.history, herd: animals, asOf: eatDay(new Date()) })
    : null;

  return (
    <>
      <PageTitle
        title={f.fullName}
        subtitle={
          <>
            <Link href="/farmers">{t("farmers.back")}</Link> · {f.code} · {t("farmers.addedOn", { date: formatDate(f.createdAt, locale) })}
          </>
        }
        actions={
          <FarmerModal
            farmer={{ id: f.id, fullName: f.fullName, phone: f.phone, locale: isLocale(f.locale) ? f.locale : "sw", payoutChannel: f.payoutChannel, payoutHint: f.payoutHint, consent: f.consent, creditConsent: f.creditConsent, insuranceConsent: f.insuranceConsent, analysisConsent: f.analysisConsent }}
          />
        }
      />
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <div className="d-flex align-items-center gap-3 mb-3">
                <Avatar name={f.fullName} large />
                <h5 className="mb-0">{t("farmers.profile")}</h5>
              </div>
              {row(t("farmers.field.phone"), formatPhone(f.phone))}
              {row(t("farmers.field.payoutChannel"), t(f.payoutChannel === "MOBILE_MONEY" ? "farmers.channelMobile" : "farmers.channelBank"))}
              {row(t("farmers.field.payoutAccount"), f.payoutHint ?? "—")}
              {row(t("farmers.field.locale"), isLocale(f.locale) ? LOCALE_NAMES[f.locale] : f.locale)}
              {row(
                t("farmers.field.consent"),
                f.consentAt ? t("farmers.consentOn", { date: formatDate(f.consentAt, locale) }) : t("farmers.consentNo"),
              )}
              {row(
                t("farmers.field.creditConsent"),
                f.creditConsentAt ? t("farmers.consentOn", { date: formatDate(f.creditConsentAt, locale) }) : t("farmers.consentNo"),
              )}
              {row(
                t("farmers.field.insuranceConsent"),
                f.insuranceConsentAt ? t("farmers.consentOn", { date: formatDate(f.insuranceConsentAt, locale) }) : t("farmers.consentNo"),
              )}
              {row(
                t("farmers.field.analysisConsent"),
                f.analysisConsentAt ? t("farmers.consentOn", { date: formatDate(f.analysisConsentAt, locale) }) : t("farmers.consentNo"),
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-2">{t("farmers.recentDeliveries")}</h5>
              {f.recent.length ? (
                f.recent.map((d) => (
                  <ListRow
                    key={d.id}
                    href="/deliveries"
                    tone={statusInfo(d.status).tone}
                    title={d.number}
                    subtitle={`${t("farmers.litres", { n: formatLitres(d.litres, locale) })} · ${timeAgo(d.createdAt, t)}`}
                    end={<StatusBadge status={d.status} t={t} />}
                  />
                ))
              ) : (
                <EmptyState tone="primary" icon="bx-droplet" title={t("farmers.noDeliveries")} />
              )}
            </div>
          </div>
        </div>
        {credit && (
          <div className="col-12">
            <CreditCard result={credit} shared={f.creditConsent} t={t} locale={locale} />
          </div>
        )}
        {insurance && (
          <div className="col-12">
            <InsuranceCard result={insurance} shared={f.insuranceConsent} t={t} locale={locale} />
          </div>
        )}
        <div className="col-12">
          <HerdCard farmerId={f.id} animals={animals} asOf={eatDay(new Date())} t={t} />
        </div>
        <div className="col-12">
          <StatementsCard farmerId={f.id} items={statements} canIssue={session.role === "ADMIN" || session.role === "CENTER_MANAGER"} />
        </div>
        <div className="col-12">
          <div className="card dx-card mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">{t("farmers.history")}</h5>
              {f.history.length ? (
                <ul className="dx-tl list-unstyled mb-0">
                  {f.history.map((h) => (
                    <li key={h.id}>
                      <span className="dx-dot" />
                      <div>
                        <b>{h.actor}</b> ·{" "}
                        {h.action === "CREATE"
                          ? t("farmers.registeredBy")
                          : t("farmers.changed", { fields: h.fields.map((x) => t(`farmers.field.${x}` as Key)).join(", ") })}
                      </div>
                      <div className="text-muted dx-s">{formatDate(h.createdAt, locale)} · {timeAgo(h.createdAt, t)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted mb-0">{t("farmers.noHistory")}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
