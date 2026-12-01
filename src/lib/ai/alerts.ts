import { createT, type Locale } from "@/i18n";
import { normalizeTzPhone } from "@/lib/phone";

export const ALERT_PHONES_KEY = "alerts.phones";
export const MAX_ALERT_PHONES = 5;
const SHOWN = 3;

/** The text a manager receives: how many farmers dropped, the three biggest drops, and where to look. */
export function buildWarningSms(locale: Locale, items: { name: string; drop: number }[]): string {
  const t = createT(locale);
  const list = items.slice(0, SHOWN).map((i) => `${i.name} -${Math.round(i.drop * 100)}%`).join(", ");
  const more = items.length > SHOWN ? t("sms.msg.milkWarnMore", { n: items.length - SHOWN }) : "";
  return t("sms.msg.milkWarn", { n: items.length, list, more });
}

/** Phone numbers typed by an admin (commas, spaces or new lines between them). Numbers that are not Tanzanian mobiles are returned separately. */
export function parseAlertPhones(raw: string): { phones: string[]; invalid: string[] } {
  const phones: string[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const p = normalizeTzPhone(part);
    if (!p) invalid.push(part);
    else if (!phones.includes(p)) phones.push(p);
  }
  return { phones, invalid };
}
