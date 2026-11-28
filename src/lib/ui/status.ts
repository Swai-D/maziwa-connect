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

export const DELIVERY_STATUSES: { key: DeliveryStatusKey; label: string; tone: Tone }[] = [
  { key: "DRAFT", label: "Entered", tone: "secondary" },
  { key: "GRADED", label: "Graded", tone: "info" },
  { key: "PENDING_APPROVAL", label: "Awaiting approval", tone: "warning" },
  { key: "APPROVED", label: "Approved", tone: "primary" },
  { key: "SENT_TO_BANK", label: "Sent to bank", tone: "primary" },
  { key: "BANK_APPROVED", label: "Bank accepted", tone: "info" },
  { key: "PAID", label: "Paid", tone: "success" },
  { key: "REJECTED", label: "Rejected", tone: "danger" },
  { key: "FAILED", label: "Failed", tone: "danger" },
];

export function statusInfo(key: string) {
  return DELIVERY_STATUSES.find((s) => s.key === key) ?? { key, label: key, tone: "secondary" as Tone };
}

export const GRADE_TONES: Record<string, Tone> = {
  GRADE_1: "success",
  GRADE_2: "info",
  GRADE_3: "warning",
  GRADE_4: "danger",
};

export function gradeLabel(grade: string | null | undefined): string {
  return grade ? `Grade ${grade.replace("GRADE_", "")}` : "Not graded";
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
