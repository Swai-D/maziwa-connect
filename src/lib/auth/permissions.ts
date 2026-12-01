import type { Key } from "@/i18n";

export type Role = "ADMIN" | "CENTER_MANAGER" | "OPERATOR" | "BANK_OFFICER" | "PLATFORM_ADMIN";

export type Section =
  | "dashboard"
  | "new-delivery"
  | "deliveries"
  | "approvals"
  | "payments"
  | "farmers"
  | "prices"
  | "sms"
  | "assistant"
  | "bank-api"
  | "logs"
  | "settings"
  | "models"
  | "platform"
  | "help";

export type NavItem = {
  section: Section;
  href: string;
  labelKey: Key;
  icon: string; // Boxicons class (bundled with the Dason icon font)
  /** PR in which the real page lands; shown on placeholder pages. */
  pr: number | null;
};

export const NAV_ITEMS: NavItem[] = [
  { section: "dashboard", href: "/dashboard", labelKey: "nav.dashboard", icon: "bx-grid-alt", pr: 8 },
  { section: "new-delivery", href: "/new-delivery", labelKey: "nav.newDelivery", icon: "bx-plus-circle", pr: 4 },
  { section: "deliveries", href: "/deliveries", labelKey: "nav.deliveries", icon: "bx-list-ul", pr: 4 },
  { section: "approvals", href: "/approvals", labelKey: "nav.approvals", icon: "bx-check-circle", pr: 5 },
  { section: "payments", href: "/payments", labelKey: "nav.payments", icon: "bx-wallet", pr: 6 },
  { section: "farmers", href: "/farmers", labelKey: "nav.farmers", icon: "bx-user", pr: 3 },
  { section: "prices", href: "/prices", labelKey: "nav.prices", icon: "bx-slider-alt", pr: 4 },
  { section: "sms", href: "/sms", labelKey: "nav.sms", icon: "bx-message-square-dots", pr: 7 },
  { section: "assistant", href: "/assistant", labelKey: "nav.assistant", icon: "bx-bot", pr: 9 },
  { section: "bank-api", href: "/bank-api", labelKey: "nav.bankApi", icon: "bx-transfer", pr: 6 },
  { section: "logs", href: "/logs", labelKey: "nav.logs", icon: "bx-history", pr: null },
  { section: "settings", href: "/settings", labelKey: "nav.settings", icon: "bx-cog", pr: 9 },
  { section: "models", href: "/models", labelKey: "nav.models", icon: "bx-brain", pr: null },
  { section: "platform", href: "/platform", labelKey: "nav.platform", icon: "bx-buildings", pr: null },
  { section: "help", href: "/help", labelKey: "nav.help", icon: "bx-help-circle", pr: null },
];

/** Which sections each role may open. Server code must still re-check on every action. */
const ACCESS: Record<Role, readonly Section[]> = {
  ADMIN: [
    "dashboard",
    "new-delivery",
    "deliveries",
    "approvals",
    "payments",
    "farmers",
    "prices",
    "sms",
    "assistant",
    "bank-api",
    "logs",
    "settings",
    "models",
    "help",
  ],
  CENTER_MANAGER: [
    "dashboard",
    "deliveries",
    "approvals",
    "payments",
    "farmers",
    "prices",
    "sms",
    "assistant",
    "models",
    "help",
  ],
  OPERATOR: ["dashboard", "new-delivery", "deliveries", "farmers", "help"],
  BANK_OFFICER: ["payments", "bank-api", "help"],
  // Runs the platform, not a dairy: no access to any shop's own pages.
  PLATFORM_ADMIN: ["platform", "models", "help"],
};

export const ROLES: readonly Role[] = ["ADMIN", "CENTER_MANAGER", "OPERATOR", "BANK_OFFICER", "PLATFORM_ADMIN"];

/** Roles a shop can hand out. PLATFORM_ADMIN is never one of them: it exists only in the platform organisation. */
export const SHOP_ROLES: readonly Role[] = ["ADMIN", "CENTER_MANAGER", "OPERATOR", "BANK_OFFICER"];

export function isShopRole(value: unknown): value is Role {
  return typeof value === "string" && (SHOP_ROLES as readonly string[]).includes(value);
}

/** Who may change prices and grading rules. The `prices` section controls who can see the page;
 *  these helpers are the authoritative check for write actions. */
const PRICE_EDITORS: readonly Role[] = ["ADMIN", "CENTER_MANAGER"];
const GRADING_EDITORS: readonly Role[] = ["ADMIN", "CENTER_MANAGER"];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function canAccess(role: Role, section: Section): boolean {
  return ACCESS[role].includes(section);
}

export function canManagePrices(role: Role): boolean {
  return PRICE_EDITORS.includes(role);
}

export function canManageGrading(role: Role): boolean {
  return GRADING_EDITORS.includes(role);
}

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => canAccess(role, item.section));
}

export function sectionForPath(pathname: string): Section | null {
  const first = pathname.split("/").filter(Boolean)[0];
  return NAV_ITEMS.find((item) => item.section === first)?.section ?? null;
}

/** Where a role lands after login. */
export function homeFor(role: Role): string {
  return navFor(role)[0]?.href ?? "/login";
}
