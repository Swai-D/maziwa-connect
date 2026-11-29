import { describe, expect, it } from "vitest";
import { resolveSmsConfig } from "./config";

describe("SMS settings", () => {
  it("defaults to practice mode with no login", () => {
    expect(resolveSmsConfig({}, {})).toEqual({ mode: "mock", username: null, password: null, from: "MAZIWA", baseUrl: "https://messaging-service.co.tz" });
  });
  it("uses the environment when nothing is saved", () => {
    expect(resolveSmsConfig({}, { SMS_MODE: "live", SMS_USERNAME: "u", SMS_PASSWORD: "p", SMS_FROM: "DAIRY", SMS_BASE_URL: "https://x.test/" })).toEqual({ mode: "live", username: "u", password: "p", from: "DAIRY", baseUrl: "https://x.test" });
  });
  it("lets saved settings win, and ignores unknown modes", () => {
    const c = resolveSmsConfig({ "sms.mode": "test", "sms.username": "saved" }, { SMS_MODE: "live", SMS_USERNAME: "env", SMS_PASSWORD: "envp" });
    expect(c).toMatchObject({ mode: "test", username: "saved", password: "envp" });
    expect(resolveSmsConfig({ "sms.mode": "wild" }, {}).mode).toBe("mock");
  });
});
