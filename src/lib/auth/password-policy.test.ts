import { describe, expect, it } from "vitest";
import { validateNewPassword } from "./password-policy";

const me = { email: "asha.mushi@kilimo.co.tz", name: "Asha Mushi" };

describe("validateNewPassword", () => {
  it("accepts a long, uncommon password", () => {
    expect(validateNewPassword("blue-ladder-quietly-7-tomatoes", me)).toBeNull();
    expect(validateNewPassword("Xk9#mQ2vLp4wRt8z", me)).toBeNull();
  });
  it("needs 12 characters", () => {
    expect(validateNewPassword("short1", me)).toBe("account.err.length");
    expect(validateNewPassword("elevenchar1", me)).toBe("account.err.length");
    expect(validateNewPassword("twelvechars9", me)).toBeNull();
    expect(validateNewPassword("x".repeat(201), me)).toBe("account.err.length");
    expect(validateNewPassword(undefined, me)).toBe("account.err.length");
    expect(validateNewPassword(123456789012, me)).toBe("account.err.length");
  });
  it("refuses the same password as the current one", () => {
    expect(validateNewPassword("blue-ladder-quietly-7", { ...me, current: "blue-ladder-quietly-7" })).toBe("account.err.same");
    expect(validateNewPassword("blue-ladder-quietly-8", { ...me, current: "blue-ladder-quietly-7" })).toBeNull();
  });
  it("refuses very common passwords, however they are dressed up", () => {
    for (const p of ["Password12345!", "passwordpassword", "qwertyuiop123", "AgriSmart-2026", "Welcome1234567", "iloveyou123456", "temporary-0000", "123456789012", "Tanzania@2026!!"]) {
      expect(validateNewPassword(p, me), p).toBe("account.err.weak");
    }
  });
  it("refuses plain runs and passwords with almost no variety", () => {
    for (const p of ["aaaaaaaaaaaaaa", "abababababab", "abcdefghijklmn", "012345678901"]) expect(validateNewPassword(p, me), p).toBe("account.err.weak");
  });
  it("refuses a password built from the person's own name or email", () => {
    expect(validateNewPassword("Mushi-loves-2026-cows", me)).toBe("account.err.personal");
    expect(validateNewPassword("my-asha.mushi-pass-99", me)).toBe("account.err.personal");
    expect(validateNewPassword("purple-asha-fields-77", me)).toBe("account.err.personal");
  });
  it("does not trip on short name fragments", () => {
    expect(validateNewPassword("Xk9#mQ2vLp4wRt8z", { email: "al@x.co", name: "Al Li" })).toBeNull();
  });
});
