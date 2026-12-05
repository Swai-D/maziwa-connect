/**
 * Asks the SMS provider what it thinks, without guessing. Run it where the app runs (production shell, or your laptop):
 *
 *     npm run sms:check                         settings from the environment only
 *     npm run sms:check -- --org <organizationId>    use the shop's saved SMS settings (needs DATABASE_URL and the encryption key)
 *     npm run sms:check -- --org <id> --to 0712345678 --send    also send ONE real message to that number
 *
 * It prints the mode, sender name, the provider's answer to a balance request and to a test message, and (with --send) to a
 * real one. It never prints the password. Without --send nothing is delivered to anyone.
 */
import { resolveSmsConfig, type SmsConfig } from "../src/lib/settings/config";
import { normalizeTzPhone } from "../src/lib/phone";
import { sendViaProvider } from "../src/lib/sms/provider";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const flag = (name: string) => process.argv.includes(`--${name}`);
const line = (label: string, value: string) => console.log(`${label.padEnd(22)} ${value}`);

async function config(): Promise<SmsConfig> {
  const org = arg("org");
  if (!org) return resolveSmsConfig({}, process.env);
  const { getSmsConfig } = await import("../src/lib/settings/store");
  return getSmsConfig(org);
}

async function main() {
  const cfg = await config();
  console.log("\nSMS settings the app would use");
  line("mode", cfg.mode + (cfg.mode === "mock" ? "   <- nothing is sent in this mode" : cfg.mode === "test" ? "   <- provider test endpoint, nothing is delivered" : ""));
  line("username", cfg.username ?? "NOT SET");
  line("password", cfg.password ? `set (${cfg.password.length} characters)` : "NOT SET");
  line("sender name (from)", cfg.from);
  line("provider", cfg.baseUrl);
  if (cfg.mode === "mock" || !cfg.username || !cfg.password) {
    console.log("\nStop here: the app is not set to send real messages (mode must be live, with a username and password).");
    process.exitCode = 1;
    return;
  }

  const basic = Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64");
  console.log("\n1. Account balance");
  try {
    const res = await fetch(`${cfg.baseUrl}/api/sms/v1/balance`, { headers: { Authorization: `Basic ${basic}`, Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(10000) });
    const text = (await res.text()).replace(/\s+/g, " ").slice(0, 300);
    line("HTTP", String(res.status));
    line("answer", text);
    if (res.status === 401 || res.status === 403) console.log("   -> The provider does not accept this username and password.");
  } catch {
    console.log("   -> Could not reach the provider from here (network, DNS or firewall).");
  }

  const to = arg("to") ? normalizeTzPhone(arg("to")!) : "255700000000";
  if (!to) {
    console.log("\n--to is not a Tanzanian mobile number (use 07XXXXXXXX or 2557XXXXXXXX).");
    process.exitCode = 1;
    return;
  }

  console.log("\n2. Test message (provider's test endpoint, delivers nothing)");
  console.log("   ", JSON.stringify(await sendViaProvider({ ...cfg, mode: "test" }, to, "Agrismart test", `check:${Date.now()}`)));

  if (flag("send")) {
    console.log(`\n3. REAL message to ${to.slice(0, 3)}*****${to.slice(-3)} with sender name ${cfg.from}`);
    console.log("   ", JSON.stringify(await sendViaProvider({ ...cfg, mode: "live" }, to, "Agrismart: SMS check. If you got this, sending works.", `check:${Date.now()}`)));
    console.log("\nIf this says ok but no message arrives, the provider took it and the network dropped it: ask the provider whether the sender name is registered for Tanzanian networks.");
  } else {
    console.log("\n3. Skipped the real message. Add --send --to <your number> to send one.");
  }
}

main().catch((e) => {
  console.error("sms:check failed:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
