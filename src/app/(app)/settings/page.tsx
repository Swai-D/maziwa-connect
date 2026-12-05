import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { getSettingsPage } from "@/lib/settings/queries";
import { EmptyState } from "@/components/ui/Display";
import PageTitle from "../PageTitle";
import { AiPanel, OrgPanel, PayoutPanel, SmsPanel, UsersPanel } from "./Panels";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("settings.pageTitle")} · Agrismart` };
}
export const dynamic = "force-dynamic";

const TABS = ["users", "org", "sms", "payout", "ai"] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await requireSection("settings");
  const { t } = await getT();
  const raw = (await searchParams).tab ?? "users";
  const tab = (TABS as readonly string[]).includes(raw) ? (raw as (typeof TABS)[number]) : "users";
  const data = await getSettingsPage(session);

  return (
    <>
      <PageTitle title={t("settings.pageTitle")} subtitle={t("settings.pageSubtitle")} />
      <ul className="nav nav-tabs mb-3">
        {TABS.map((k) => (
          <li key={k} className="nav-item">
            <Link className={`nav-link ${tab === k ? "active" : ""}`} href={`/settings?tab=${k}`}>{t(`settings.tab.${k}` as never)}</Link>
          </li>
        ))}
      </ul>
      {!data ? (
        <div className="card dx-card"><div className="card-body"><EmptyState tone="warning" icon="bx-error" title={t("dashboard.loadFailedTitle")} text={t("dashboard.loadFailedText")} /></div></div>
      ) : tab === "users" ? (
        <UsersPanel users={data.users} centers={data.centers} meId={session.userId} />
      ) : tab === "org" ? (
        <OrgPanel org={data.org} />
      ) : tab === "sms" ? (
        <SmsPanel sms={data.sms} />
      ) : tab === "payout" ? (
        <PayoutPanel payout={data.payout} />
      ) : (
        <AiPanel llm={data.llm} />
      )}
    </>
  );
}
