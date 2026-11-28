import { describe, expect, it } from "vitest";
import { DELIVERY_STATUSES } from "@/lib/ui/status";
import { approvalCheck, canTransition, isFinal, nextStatuses } from "./state";

describe("delivery state machine", () => {
  it("allows the normal path, one step at a time", () => {
    expect(canTransition("GRADED", "PENDING_APPROVAL", "system")).toBe(true);
    expect(canTransition("PENDING_APPROVAL", "APPROVED", "manager")).toBe(true);
    expect(canTransition("APPROVED", "SENT_TO_BANK", "system")).toBe(true);
    expect(canTransition("SENT_TO_BANK", "BANK_APPROVED", "bank")).toBe(true);
    expect(canTransition("BANK_APPROVED", "PAID", "bank")).toBe(true);
  });

  it("refuses jumps and going backwards", () => {
    expect(canTransition("PENDING_APPROVAL", "PAID", "manager")).toBe(false);
    expect(canTransition("PENDING_APPROVAL", "SENT_TO_BANK", "system")).toBe(false);
    expect(canTransition("PAID", "APPROVED", "manager")).toBe(false);
    expect(canTransition("APPROVED", "PENDING_APPROVAL", "manager")).toBe(false);
  });

  it("keeps each step with the right actor", () => {
    expect(canTransition("PENDING_APPROVAL", "APPROVED", "bank")).toBe(false);
    expect(canTransition("BANK_APPROVED", "PAID", "manager")).toBe(false);
    expect(canTransition("APPROVED", "SENT_TO_BANK", "manager")).toBe(false);
    expect(canTransition("FAILED", "SENT_TO_BANK", "manager")).toBe(true);
  });

  it("paid and rejected deliveries are final; everything else can move on", () => {
    expect(isFinal("PAID")).toBe(true);
    expect(isFinal("REJECTED")).toBe(true);
    for (const s of DELIVERY_STATUSES.filter((x) => !["PAID", "REJECTED"].includes(x.key))) expect(nextStatuses(s.key).length, s.key).toBeGreaterThan(0);
  });

  it("maker-checker: nobody approves their own delivery, and operators and bank cannot approve", () => {
    expect(approvalCheck({ role: "CENTER_MANAGER", userId: "m1" }, "o1")).toBe("ok");
    expect(approvalCheck({ role: "ADMIN", userId: "a1" }, "o1")).toBe("ok");
    expect(approvalCheck({ role: "CENTER_MANAGER", userId: "m1" }, "m1")).toBe("own");
    expect(approvalCheck({ role: "ADMIN", userId: "a1" }, "a1")).toBe("own");
    expect(approvalCheck({ role: "OPERATOR", userId: "o1" }, "x")).toBe("role");
    expect(approvalCheck({ role: "BANK_OFFICER", userId: "b1" }, "x")).toBe("role");
  });
});
