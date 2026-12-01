/** The help topics, in the order they appear. Titles and descriptions live in the dictionaries under help.cat.<key>. */
export const HELP_CATEGORIES = [
  { key: "getting-started", icon: "bx-rocket" },
  { key: "daily-work", icon: "bx-grid-alt" },
  { key: "deliveries", icon: "bx-droplet" },
  { key: "payments", icon: "bx-wallet" },
  { key: "farmers", icon: "bx-user" },
  { key: "admin", icon: "bx-cog" },
  { key: "platform", icon: "bx-buildings" },
  { key: "troubleshooting", icon: "bx-support" },
] as const;

export type HelpCategory = (typeof HELP_CATEGORIES)[number]["key"];
export const isCategory = (v: string): v is HelpCategory => HELP_CATEGORIES.some((c) => c.key === v);
