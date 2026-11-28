import { describe, expect, it } from "vitest";
import { createT } from "@/i18n";
import { AVATAR_COLORS, avatarTone, formatLitres, formatTzs, greetingKey, initials, startOfTodayEAT, timeAgo } from "./format";
import { DELIVERY_STATUSES, GRADE_TONES, TONE_HEX, gradeLabel, statusInfo, statusLabel } from "./status";

const en = createT("en");
const sw = createT("sw");

describe("format", () => {
  it("makes initials from one, two or many words", () => {
    expect(initials("Asha")).toBe("A");
    expect(initials("Asha Mwakyusa")).toBe("AM");
    expect(initials("  John  Peter  Kimaro ")).toBe("JK");
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
  });

  it("gives the same name the same colour", () => {
    expect(avatarTone("Asha Mwakyusa")).toBe(avatarTone("Asha Mwakyusa"));
    expect(AVATAR_COLORS).toContain(avatarTone("Someone"));
  });

  it("greets by hour", () => {
    expect(en(greetingKey(6), { name: "A" })).toBe("Good morning, A");
    expect(en(greetingKey(13), { name: "A" })).toBe("Good afternoon, A");
    expect(sw(greetingKey(20), { name: "A" })).toBe("Habari za jioni, A");
  });

  it("says how long ago", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    expect(timeAgo(new Date("2026-11-28T09:59:40Z"), en, now)).toBe("just now");
    expect(timeAgo(new Date("2026-11-28T09:30:00Z"), en, now)).toBe("30 min ago");
    expect(timeAgo(new Date("2026-11-28T07:00:00Z"), en, now)).toBe("3 h ago");
    expect(timeAgo(new Date("2026-11-25T10:00:00Z"), en, now)).toBe("3 d ago");
    expect(timeAgo(new Date("2026-11-28T07:00:00Z"), sw, now)).toBe("saa 3 zilizopita");
  });

  it("finds midnight in Tanzania (UTC+3)", () => {
    // 22:30 UTC on the 27th is 01:30 on the 28th in Dar es Salaam
    expect(startOfTodayEAT(new Date("2026-11-27T22:30:00Z")).toISOString()).toBe("2026-11-27T21:00:00.000Z");
    // 10:00 UTC on the 28th is 13:00 on the 28th
    expect(startOfTodayEAT(new Date("2026-11-28T10:00:00Z")).toISOString()).toBe("2026-11-27T21:00:00.000Z");
  });

  it("formats numbers", () => {
    expect(formatLitres(1234.56)).toBe("1,234.6");
    expect(formatTzs(1500000)).toBe("TZS 1,500,000");
    expect(formatLitres(1234.5, "sw")).toMatch(/1[.,\s\u00a0]?234[.,]5/);
  });
});

describe("status", () => {
  it("covers every delivery status in the database enum, in order", () => {
    expect(DELIVERY_STATUSES.map((s) => s.key)).toEqual([
      "DRAFT",
      "GRADED",
      "PENDING_APPROVAL",
      "APPROVED",
      "SENT_TO_BANK",
      "BANK_APPROVED",
      "PAID",
      "REJECTED",
      "FAILED",
    ]);
    for (const s of DELIVERY_STATUSES) expect(TONE_HEX[s.tone]).toMatch(/^#/);
  });

  it("falls back for an unknown status and labels grades", () => {
    expect(statusLabel("WHATEVER", en)).toBe("WHATEVER");
    expect(statusInfo("WHATEVER").tone).toBe("secondary");
    expect(statusLabel("PAID", sw)).toBe("Imelipwa");
    for (const s of DELIVERY_STATUSES) expect(statusLabel(s.key, en)).not.toBe(s.key);
    expect(gradeLabel("GRADE_2", en)).toBe("Grade 2");
    expect(gradeLabel("GRADE_2", sw)).toBe("Daraja 2");
    expect(gradeLabel(null, en)).toBe("Not graded");
    expect(Object.keys(GRADE_TONES)).toHaveLength(4);
  });
});
