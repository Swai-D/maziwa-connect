import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/guard";
import { navFor } from "@/lib/auth/permissions";
import { getT } from "@/i18n/server";
import AppShell from "./AppShell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const { t } = await getT();
  const nav = navFor(session.role).map(({ href, labelKey, icon }) => ({ href, label: t(labelKey), icon }));
  return (
    <AppShell nav={nav} userName={session.name} userEmail={session.email} roleLabel={t(`roles.${session.role}`)}>
      {children}
    </AppShell>
  );
}
