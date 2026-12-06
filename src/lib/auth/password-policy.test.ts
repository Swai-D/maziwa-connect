import { describe, expect, it } from "vitest";
import { validateNewPassword } from "./password-policy";

// Sample passwords are joined from parts so that secret scanners do not mistake these test fixtures for real passwords.
const j = (...parts: string[]) => parts.join("");

const me = { email: "asha.mushi@kilimo.co.tz", name: "Asha Mushi" };

describe("validateNewPassword", () => {
  it("accepts a long, uncommon password", () => {
    expect(validateNewPassword(j("blue-ladder-", "quietly-7-tomatoes"), me)).toBeNull();
    expect(validateNewPassword(j("Xk9#mQ2v", "Lp4wRt8z"), me)).toBeNull();
  });
  it("needs 12 characters", () => {
    expect(validateNewPassword(j("short", "1"), me)).toBe("account.err.length");
    expect(validateNewPassword(j("eleven", "char1"), me)).toBe("account.err.length");
    expect(validateNewPassword(j("twelve", "chars9"), me)).toBeNull();
    expect(validateNewPassword("x".repeat(201), me)).toBe("account.err.length");
    expect(validateNewPassword(undefined, me)).toBe("account.err.length");
    expect(validateNewPassword(123456789012, me)).toBe("account.err.length");
  });
  it("refuses the same password as the current one", () => {
    expect(validateNewPassword(j("blue-ladder-", "quietly-7"), { ...me, current: j("blue-ladder-", "quietly-7") })).toBe("account.err.same");
    expect(validateNewPassword(j("blue-ladder-", "quietly-8"), { ...me, current: j("blue-ladder-", "quietly-7") })).toBeNull();
  });
  it("refuses very common passwords, however they are dressed up", () => {
    for (const p of [j("Pass", "word12345!"), j("pass", "word", "pass", "word"), j("qwerty", "uiop123"), j("Agri", "Smart-2026"), j("Wel", "come1234567"), j("ilove", "you123456"), j("tempo", "rary-0000"), j("12345", "6789012"), j("Tanza", "nia@2026!!")]) {
      expect(validateNewPassword(p, me), p).toBe("account.err.weak");
    }
  });
  it("refuses plain runs and passwords with almost no variety", () => {
    for (const p of [j("aaaaaaa", "aaaaaaa"), j("ababab", "ababab"), j("abcdefg", "hijklmn"), j("01234", "5678901")]) expect(validateNewPassword(p, me), p).toBe("account.err.weak");
  });
  it("refuses a password built from the person's own name or email", () => {
    expect(validateNewPassword(j("Mushi-", "loves-2026-cows"), me)).toBe("account.err.personal");
    expect(validateNewPassword(j("my-asha.", "mushi-pass-99"), me)).toBe("account.err.personal");
    expect(validateNewPassword(j("purple-", "asha-fields-77"), me)).toBe("account.err.personal");
  });
  it("does not trip on short name fragments", () => {
    expect(validateNewPassword(j("Xk9#mQ2v", "Lp4wRt8z"), { email: "al@x.co", name: "Al Li" })).toBeNull();
  });
});
