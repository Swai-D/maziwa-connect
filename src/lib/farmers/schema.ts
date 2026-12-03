import { z } from "zod";
import { isLocale, type Key, type Locale } from "@/i18n";
import { normalizeTzPhone } from "@/lib/phone";

export const ERR = {
  name: "farmers.err.name",
  phone: "farmers.err.phone",
  phoneTaken: "farmers.err.phoneTaken",
  account: "farmers.err.account",
  accountMobile: "farmers.err.accountMobile",
  forbidden: "farmers.err.forbidden",
  notFound: "farmers.err.notFound",
  noCenter: "farmers.err.noCenter",
  server: "farmers.err.server",
} as const satisfies Record<string, Key>;

export type FieldErrors = Partial<Record<"fullName" | "phone" | "payoutAccount", Key>>;

export type FarmerInput = {
  fullName: string;
  phone: string; // 255XXXXXXXXX
  locale: Locale;
  payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT";
  /** null = leave the stored account as it is (edit) or none (create) */
  payoutAccount: string | null;
  consent: boolean;
  /** Separate consent to share a credit-readiness profile with banks. */
  creditConsent: boolean;
  /** Separate consent to share herd and delivery data with insurers. */
  insuranceConsent: boolean;
  /** Separate consent to use de-identified data for analysis and for improving models. */
  analysisConsent: boolean;
};

const shape = z.object({
  id: z.string().optional(),
  fullName: z.string().max(300),
  phone: z.string().max(40),
  locale: z.string().max(10),
  payoutChannel: z.enum(["MOBILE_MONEY", "BANK_ACCOUNT"]),
  payoutAccount: z.string().max(60).nullish(),
  consent: z.boolean(),
  creditConsent: z.boolean().optional().default(false),
  insuranceConsent: z.boolean().optional().default(false),
  analysisConsent: z.boolean().optional().default(false),
});

export type Validated =
  | { ok: true; id?: string; data: FarmerInput }
  | { ok: false; fields: FieldErrors; error?: Key };

/** Check and clean what the form sent. Runs on the server; the browser is never trusted. */
export function validateFarmer(input: unknown): Validated {
  const parsed = shape.safeParse(input);
  if (!parsed.success) return { ok: false, fields: {}, error: ERR.server };
  const v = parsed.data;
  const fields: FieldErrors = {};

  const fullName = v.fullName.replace(/\s+/g, " ").trim();
  if (fullName.length < 2 || fullName.length > 120) fields.fullName = ERR.name;

  const phone = normalizeTzPhone(v.phone);
  if (!phone) fields.phone = ERR.phone;

  let payoutAccount: string | null = null;
  const rawAccount = (v.payoutAccount ?? "").trim();
  if (rawAccount) {
    if (v.payoutChannel === "MOBILE_MONEY") {
      payoutAccount = normalizeTzPhone(rawAccount);
      if (!payoutAccount) fields.payoutAccount = ERR.accountMobile;
    } else {
      const digits = rawAccount.replace(/[\s-]/g, "");
      if (/^\d{6,20}$/.test(digits)) payoutAccount = digits;
      else fields.payoutAccount = ERR.account;
    }
  }

  if (Object.keys(fields).length || !phone) return { ok: false, fields };
  return {
    ok: true,
    id: v.id,
    data: {
      fullName,
      phone,
      locale: isLocale(v.locale) ? v.locale : "sw",
      payoutChannel: v.payoutChannel,
      payoutAccount,
      consent: v.consent,
      creditConsent: v.creditConsent,
      insuranceConsent: v.insuranceConsent,
      analysisConsent: v.analysisConsent,
    },
  };
}
