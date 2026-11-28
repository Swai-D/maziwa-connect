export type Role = "ADMIN" | "CENTER_MANAGER" | "OPERATOR" | "BANK_OFFICER";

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
  | "settings";

export type NavItem = {
  section: Section;
  href: string;
  label: string;
  icon: string; // Boxicons class (bundled with the Dason icon font)
  /** PR in which the real page lands; shown on placeholder pages. */
  pr: number | null;
};

export const NAV_ITEMS: NavItem[] = [
  { section: "dashboard", href: "/dashboard", label: "Dashboard", icon: "bx-grid-alt", pr: 8 },
  { section: "new-delivery", href: "/new-delivery", label: "New Delivery", icon: "bx-plus-circle", pr: 4 },
  { section: "deliveries", href: "/deliveries", label: "Deliveries", icon: "bx-list-ul", pr: 4 },
  { section: "approvals", href: "/approvals", label: "Approvals", icon: "bx-check-circle", pr: 5 },
  { section: "payments", href: "/payments", label: "Payments", icon: "bx-wallet", pr: 6 },
  { section: "farmers", href: "/farmers", label: "Farmers", icon: "bx-user", pr: 3 },
  { section: "prices", href: "/prices", label: "Prices & Grading", icon: "bx-slider-alt", pr: 4 },
  { section: "sms", href: "/sms", label: "SMS", icon: "bx-message-square-dots", pr: 7 },
  { section: "assistant", href: "/assistant", label: "AI Assistant", icon: "bx-bot", pr: 9 },
  { section: "bank-api", href: "/bank-api", label: "Bank API", icon: "bx-transfer", pr: 6 },
  { section: "settings", href: "/settings", label: "Settings", icon: "bx-cog", pr: 9 },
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
    "settings",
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
  ],
  OPERATOR: ["dashboard", "new-delivery", "deliveries", "farmers"],
  BANK_OFFICER: ["payments", "bank-api"],
};

export const ROLES: readonly Role[] = ["ADMIN", "CENTER_MANAGER", "OPERATOR", "BANK_OFFICER"];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function canAccess(role: Role, section: Section): boolean {
  return ACCESS[role].includes(section);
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

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  CENTER_MANAGER: "Center Manager",
  OPERATOR: "Operator",
  BANK_OFFICER: "Bank Officer",
};
