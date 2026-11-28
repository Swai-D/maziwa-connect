import type { Role } from "@/lib/auth/permissions";
import type { DeliveryStatusKey } from "@/lib/ui/status";

/** The delivery life cycle in one place. Every status change in the app goes through this table,
 *  so a delivery can never jump (for example from "Awaiting approval" straight to "Paid"). */
export type ActorKind = "manager" | "bank" | "system";

const TRANSITIONS: readonly { from: DeliveryStatusKey; to: DeliveryStatusKey; by: readonly ActorKind[] }[] = [
  { from: "DRAFT", to: "GRADED", by: ["system"] }, // not used yet: deliveries are graded as they are saved
  { from: "GRADED", to: "PENDING_APPROVAL", by: ["manager", "system"] }, // a price now exists
  { from: "GRADED", to: "REJECTED", by: ["system"] }, // grade 4 at recording
  { from: "PENDING_APPROVAL", to: "APPROVED", by: ["manager"] },
  { from: "PENDING_APPROVAL", to: "REJECTED", by: ["manager"] },
  { from: "APPROVED", to: "SENT_TO_BANK", by: ["system"] },
  { from: "SENT_TO_BANK", to: "BANK_APPROVED", by: ["bank"] },
  { from: "SENT_TO_BANK", to: "REJECTED", by: ["bank"] },
  { from: "SENT_TO_BANK", to: "FAILED", by: ["bank", "system"] },
  { from: "BANK_APPROVED", to: "PAID", by: ["bank"] },
  { from: "BANK_APPROVED", to: "FAILED", by: ["bank", "system"] },
  { from: "FAILED", to: "SENT_TO_BANK", by: ["manager"] }, // retry
];

export function canTransition(from: DeliveryStatusKey, to: DeliveryStatusKey, by: ActorKind): boolean {
  return TRANSITIONS.some((t) => t.from === from && t.to === to && t.by.includes(by));
}

export function nextStatuses(from: DeliveryStatusKey): DeliveryStatusKey[] {
  return TRANSITIONS.filter((t) => t.from === from).map((t) => t.to);
}

/** Nothing moves after these. */
export function isFinal(status: DeliveryStatusKey): boolean {
  return nextStatuses(status).length === 0;
}

/** Maker-checker: only a manager or admin approves, and never the person who recorded the delivery. */
export function approvalCheck(who: { role: Role; userId: string }, recordedById: string): "ok" | "role" | "own" {
  if (who.role !== "CENTER_MANAGER" && who.role !== "ADMIN") return "role";
  return who.userId === recordedById ? "own" : "ok";
}
