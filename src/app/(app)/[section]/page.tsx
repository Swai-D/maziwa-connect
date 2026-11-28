import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { NAV_ITEMS } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/Display";
import { getT } from "@/i18n/server";
import PageTitle from "../PageTitle";

export default async function SectionPlaceholder({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = NAV_ITEMS.find((i) => i.section === section);
  if (!item) notFound();
  await requireSection(item.section);
  const { t } = await getT();
  const label = t(item.labelKey);

  return (
    <>
      <PageTitle title={label} />
      <div className="card dx-card">
        <div className="card-body py-5">
          <EmptyState
            tone="primary"
            icon={item.icon}
            title={t("section.comingSoon", { label })}
            text={item.pr ? t("section.builtInPr", { pr: item.pr }) : undefined}
          />
        </div>
      </div>
    </>
  );
}
