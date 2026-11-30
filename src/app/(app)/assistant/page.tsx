import { requireSection } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import PageTitle from "../PageTitle";
import Chat from "./Chat";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("nav.assistant")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  await requireSection("assistant");
  const { t } = await getT();
  return (
    <>
      <PageTitle title={t("nav.assistant")} subtitle={t("assistant.subtitle")} />
      <Chat />
    </>
  );
}
