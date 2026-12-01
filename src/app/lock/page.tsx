import LockScreen from "./LockScreen";

import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("lock.pageTitle")} · Agrismart` };
}

export default function LockPage() {
  return <LockScreen />;
}
