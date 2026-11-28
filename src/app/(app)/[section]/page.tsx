import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { NAV_ITEMS } from "@/lib/auth/permissions";
import { EmptyState } from "@/components/ui/Display";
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

  return (
    <>
      <PageTitle title={item.label} />
      <div className="card dx-card">
        <div className="card-body py-5">
          <EmptyState
            tone="primary"
            icon={item.icon}
            title={`${item.label} is coming soon`}
            text={item.pr ? `This page is built in PR ${item.pr} of the roadmap.` : undefined}
          />
        </div>
      </div>
    </>
  );
}
