import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth/guard";
import { homeFor } from "@/lib/auth/permissions";
import { getT } from "@/i18n/server";
import { PAGE_OPTIONS, PASSWORD_PAGE } from "@/lib/auth/gate";
import PasswordForm from "./PasswordForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("account.title")} · Agrismart` };
}

export default async function PasswordPage() {
  const session = await requireSession({ readsOnly: true, ...PAGE_OPTIONS[PASSWORD_PAGE] });
  const me = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { mustChangePassword: true } })) as { mustChangePassword: boolean } | null;
  if (!me) redirect("/login");
  return <PasswordForm forced={me.mustChangePassword} home={homeFor(session.role)} />;
}
