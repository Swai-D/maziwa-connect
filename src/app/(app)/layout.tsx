import Link from "next/link";
import type { ReactNode } from "react";
import { accessFor, requireSession } from "@/lib/auth/guard";
import { navFor } from "@/lib/auth/permissions";
import { getT } from "@/i18n/server";
import AppShell from "./AppShell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const { t } = await getT();
  const nav = navFor(session.role).map(({ href, labelKey, icon }) => ({ href, label: t(labelKey), icon }));
  const access = session.role === "PLATFORM_ADMIN" ? null : await accessFor(session);
  const banner =
    access?.state === "readonly" ? t("subscription.bannerReadonly") : access?.state === "grace" ? t("subscription.bannerGrace") : access?.daysLeft !== null && access?.daysLeft !== undefined && access.daysLeft >= 0 && access.daysLeft <= 7 ? t("subscription.bannerSoon", { n: access.daysLeft }) : null;
  return (
    <AppShell nav={nav} userName={session.name} userEmail={session.email} roleLabel={t(`roles.${session.role}`)}>
      {banner && (
        <div className="alert alert-warning py-2 mb-3" role="status">
          <i className="bx bx-info-circle me-1" />{banner}{" "}
          <Link href="/subscription">{t("subscription.title")}</Link>
        </div>
      )}
      {children}
    </AppShell>
  );
}
