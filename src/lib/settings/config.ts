/** Stored settings (decrypted, server only) merged with the environment. Pure, so it can be tested. */
export type SmsConfig = { mode: "mock" | "test" | "live"; username: string | null; password: string | null; from: string; baseUrl: string };

const mode = (v: string | null | undefined): SmsConfig["mode"] => (v === "live" || v === "test" ? v : "mock");

/** What an administrator saved in Settings wins; the environment fills any gap. */
export function resolveSmsConfig(stored: Record<string, string | undefined>, env: Record<string, string | undefined>): SmsConfig {
  return {
    mode: mode(stored["sms.mode"] ?? env.SMS_MODE),
    username: stored["sms.username"] || env.SMS_USERNAME || null,
    password: stored["sms.password"] || env.SMS_PASSWORD || null,
    from: stored["sms.from"] || env.SMS_FROM || "MAZIWA",
    baseUrl: (env.SMS_BASE_URL || "https://messaging-service.co.tz").replace(/\/+$/, ""),
  };
}
