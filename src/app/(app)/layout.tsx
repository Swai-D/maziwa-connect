import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/guard";
import { ROLE_LABELS, navFor } from "@/lib/auth/permissions";
import AppShell from "./AppShell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const nav = navFor(session.role).map(({ href, label, icon }) => ({ href, label, icon }));
  return (
    <AppShell nav={nav} userName={session.name} userEmail={session.email} roleLabel={ROLE_LABELS[session.role]}>
      {children}
    </AppShell>
  );
}
