import { db } from "@/lib/db";
import { getT } from "@/i18n/server";
import { requireSession } from "@/lib/auth/guard";
import { homeFor } from "@/lib/auth/permissions";
import { mfaRequiredFor } from "@/lib/auth/mfa";
import { PAGE_OPTIONS, SECURITY_PAGE } from "@/lib/auth/gate";
import SecurityPanel from "./SecurityPanel";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("mfa.title")} · Agrismart` };
}

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ recovered?: string }> }) {
  const session = await requireSession({ readsOnly: true, ...PAGE_OPTIONS[SECURITY_PAGE] });
  const sp = await searchParams;
  const me = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { totpEnabledAt: true } })) as { totpEnabledAt: Date | null } | null;
  const left = me?.totpEnabledAt ? await db.recoveryCode.count({ where: { userId: session.userId, usedAt: null } }) : 0;
  return <SecurityPanel enabled={!!me?.totpEnabledAt} required={mfaRequiredFor(session.role)} codesLeft={left} recovered={sp.recovered === "1"} home={homeFor(session.role)} />;
}
