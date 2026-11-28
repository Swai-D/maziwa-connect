import type { Key, TFn } from "@/i18n";
import type { Tone } from "./format";

export type DeliveryStatusKey =
  | "DRAFT"
  | "GRADED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SENT_TO_BANK"
  | "BANK_APPROVED"
  | "PAID"
  | "REJECTED"
  | "FAILED";

export const DELIVERY_STATUSES: { key: DeliveryStatusKey; tone: Tone }[] = [
  { key: "DRAFT", tone: "secondary" },
  { key: "GRADED", tone: "info" },
  { key: "PENDING_APPROVAL", tone: "warning" },
  { key: "APPROVED", tone: "primary" },
  { key: "SENT_TO_BANK", tone: "primary" },
  { key: "BANK_APPROVED", tone: "info" },
  { key: "PAID", tone: "success" },
  { key: "REJECTED", tone: "danger" },
  { key: "FAILED", tone: "danger" },
];

export function statusInfo(key: string) {
  return DELIVERY_STATUSES.find((s) => s.key === key) ?? { key, tone: "secondary" as Tone };
}

/** The status in the reader's language (an unknown status shows as itself). */
export function statusLabel(key: string, t: TFn): string {
  return DELIVERY_STATUSES.some((s) => s.key === key) ? t(`status.${key}` as Key) : key;
}

export const GRADE_TONES: Record<string, Tone> = {
  GRADE_1: "success",
  GRADE_2: "info",
  GRADE_3: "warning",
  GRADE_4: "danger",
};

export function gradeLabel(grade: string | null | undefined, t: TFn): string {
  return grade ? t("grade.label", { n: grade.replace("GRADE_", "") }) : t("grade.none");
}

/** Hex colours for bars and legends (same palette as BRELA Desk). */
export const TONE_HEX: Record<Tone, string> = {
  secondary: "#8f98b3",
  info: "#50a5f1",
  warning: "#f1b44c",
  primary: "#556ee6",
  danger: "#f46a6a",
  success: "#34c38f",
};
