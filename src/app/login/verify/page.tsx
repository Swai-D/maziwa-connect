import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { PENDING_COOKIE, readPending } from "@/lib/auth/mfa";
import VerifyForm from "./VerifyForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("mfa.verifyTitle")} · Agrismart` };
}

export default async function VerifyPage() {
  if (!(await readPending((await cookies()).get(PENDING_COOKIE)?.value))) redirect("/login?expired=1");
  return <VerifyForm />;
}
