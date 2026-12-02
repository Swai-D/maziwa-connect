import Link from "next/link";
import { getT } from "@/i18n/server";
import { pendingNoticeCount } from "@/lib/platform/queries";

/** Sub-navigation for the platform area. */
export default async function Tabs({ active }: { active: "shops" | "plans" | "payments" | "notices" | "backups" }) {
  const { t } = await getT();
  const pending = await pendingNoticeCount();
  const items = [
    { key: "shops", href: "/platform", label: t("platform.tabs.shops") },
    { key: "plans", href: "/platform/plans", label: t("platform.tabs.plans") },
    { key: "payments", href: "/platform/payments", label: t("platform.tabs.payments") },
    { key: "notices", href: "/platform/notices", label: t("platform.tabs.notices") },
    { key: "backups", href: "/platform/backups", label: t("platform.tabs.backups") },
  ] as const;
  return (
    <ul className="nav nav-pills mb-3 gap-1">
      {items.map((i) => (
        <li key={i.key} className="nav-item">
          <Link href={i.href} className={`nav-link py-1 ${active === i.key ? "active" : ""}`}>
            {i.label}
            {i.key === "notices" && pending > 0 && <span className="badge bg-danger ms-1">{pending}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
