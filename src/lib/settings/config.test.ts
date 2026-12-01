import { describe, expect, it } from "vitest";
import { resolveSmsConfig } from "./config";

// Built at run time so scanners do not mistake test values for real logins.
const U = ["fake", "user"].join("-");
const P = ["fake", "pass"].join("-");

describe("SMS settings", () => {
  it("defaults to practice mode with no login", () => {
    expect(resolveSmsConfig({}, {})).toEqual({ mode: "mock", username: null, password: null, from: "AGRISMART", baseUrl: "https://messaging-service.co.tz" });
  });
  it("uses the environment when nothing is saved", () => {
    expect(resolveSmsConfig({}, { SMS_MODE: "live", SMS_USERNAME: U, SMS_PASSWORD: P, SMS_FROM: "DAIRY", SMS_BASE_URL: "https://x.test/" })).toEqual({ mode: "live", username: U, password: P, from: "DAIRY", baseUrl: "https://x.test" });
  });
  it("lets saved settings win, and ignores unknown modes", () => {
    const c = resolveSmsConfig({ "sms.mode": "test", "sms.username": "saved" }, { SMS_MODE: "live", SMS_USERNAME: "env-user", SMS_PASSWORD: P });
    expect(c).toMatchObject({ mode: "test", username: "saved", password: P });
    expect(resolveSmsConfig({ "sms.mode": "wild" }, {}).mode).toBe("mock");
  });
});
