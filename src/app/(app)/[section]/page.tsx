import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { NAV_ITEMS } from "@/lib/auth/permissions";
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
      <div className="card">
        <div className="card-body text-center py-5">
          <i className={`bx ${item.icon} display-4 text-muted`} />
          <h5 className="mt-3">{item.label}</h5>
          <p className="text-muted mb-0">
            This section is built in a later pull request
            {item.pr ? ` (PR ${item.pr} of the roadmap)` : ""}.
          </p>
        </div>
      </div>
    </>
  );
}
