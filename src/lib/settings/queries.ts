import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { readSettings, LLM_KEYS, PAYOUT_KEYS, SMS_KEYS } from "./store";

export type SettingsPageData = {
  org: { name: string; defaultLocale: string };
  centers: { id: string; name: string }[];
  users: { id: string; name: string; email: string; role: string; active: boolean; locale: string | null; centerId: string | null; centerName: string | null; mfa: boolean }[];
  sms: { mode: string; username: string; from: string; hasPassword: boolean };
  llm: { provider: string; model: string; hasKey: boolean; consent: boolean };
  payout: { mode: string; origin: string; hasApiKey: boolean; hasPrivateKey: boolean };
};

/** What the Settings page shows. Secrets are never sent: only whether they are set. */
export async function getSettingsPage(session: Session): Promise<SettingsPageData | null> {
  const org = session.organizationId;
  try {
    const [o, centers, users, s] = await Promise.all([
      db.organization.findUnique({ where: { id: org }, select: { name: true, defaultLocale: true } }),
      db.center.findMany({ where: { organizationId: org }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
      db.user.findMany({ where: { organizationId: org }, orderBy: [{ active: "desc" }, { name: "asc" }], include: { center: { select: { name: true } } } }),
      readSettings(org, [...SMS_KEYS, ...LLM_KEYS, ...PAYOUT_KEYS]),
    ]);
    if (!o) return null;
    type U = { id: string; name: string; email: string; role: string; active: boolean; locale: string | null; centerId: string | null; center: { name: string } | null; totpEnabledAt: Date | null };
    return {
      org: o as { name: string; defaultLocale: string },
      centers: centers as { id: string; name: string }[],
      users: (users as U[]).map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, locale: u.locale, centerId: u.centerId, centerName: u.center?.name ?? null, mfa: u.totpEnabledAt !== null })),
      sms: { mode: s["sms.mode"] ?? process.env.SMS_MODE ?? "mock", username: s["sms.username"] ?? "", from: s["sms.from"] ?? "", hasPassword: !!s["sms.pass"] },
      payout: { mode: s["payout.mode"] ?? process.env.PAYOUT_MODE ?? "off", origin: s["payout.origin"] ?? "", hasApiKey: !!(s["payout.apiKey"] || process.env.SELCOM_API_KEY), hasPrivateKey: !!(s["payout.privateKey"] || process.env.SELCOM_PRIVATE_KEY) },
      llm: { provider: s["llm.provider"] ?? "anthropic", model: s["llm.model"] ?? "", hasKey: !!s["llm.apiKey"], consent: !!s["llm.consent"] },
    };
  } catch (e) {
    console.error("Settings query failed:", e);
    return null;
  }
}
