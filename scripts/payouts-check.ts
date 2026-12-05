/**
 * Asks Selcom whether our signed requests are accepted, without guessing. Run where the app runs, or on your laptop:
 *
 *     npm run payouts:check                         settings from the environment only
 *     npm run payouts:check -- --org <organizationId>   use the shop's saved settings (needs DATABASE_URL and the encryption key)
 *     npm run payouts:check -- --org <id> --pay 0712345678 --amount 1000    also send ONE payout (sandbox: no real money)
 *
 * Step 1 signs a status query for a transaction that does not exist. A "not found" style answer proves the API key, the signature,
 * the Origin and the server IP address are all accepted. A 401/403 or a signature error says which part to fix.
 * It never prints keys. --pay refuses to run in live mode unless you also pass --really.
 */
import { configProblem, buildProcessBody, transRefFor, walletFor, type PayoutConfig } from "../src/lib/payouts/core";
import { resolvePayoutConfig } from "../src/lib/payouts/core";
import { processPayout, queryPayout } from "../src/lib/payouts/selcom";
import { normalizeTzPhone } from "../src/lib/phone";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const flag = (n: string) => process.argv.includes(`--${n}`);
const line = (l: string, v: string) => console.log(`${l.padEnd(20)} ${v}`);

async function config(): Promise<PayoutConfig> {
  const org = arg("org");
  if (!org) return resolvePayoutConfig({}, process.env);
  const { getPayoutConfig } = await import("../src/lib/settings/store");
  return getPayoutConfig(org);
}

async function main() {
  const cfg = await config();
  console.log("\nPayout settings the app would use");
  line("mode", cfg.mode ?? "off  <- payments go to the bank");
  line("api key", cfg.apiKey ? `set (${cfg.apiKey.length} characters)` : "NOT SET");
  line("private key", cfg.privateKey ? "set" : "NOT SET");
  line("origin", cfg.origin ?? "NOT SET");
  line("provider", cfg.mode === "mock" ? "(mock: nothing leaves this machine)" : cfg.baseUrl);
  const problem = configProblem(cfg);
  if (problem) {
    console.log(`\nStop here: ${problem === "off" ? "set mode to sandbox (or mock)" : `missing ${problem}`}.`);
    process.exitCode = 1;
    return;
  }

  console.log("\n1. Signed status query for a transaction that does not exist (moves no money)");
  console.log("   ", JSON.stringify(await queryPayout(cfg, `AGRCHECK${Date.now()}`)));
  console.log("   A reason like 'not found' means the key, signature, Origin and IP were accepted. 'refused the credentials' means one of them was not.");

  const to = arg("pay");
  if (!to) return void console.log("\n2. Skipped the payout. Add --pay <wallet number> --amount <TZS> to send one.");
  if (cfg.mode === "live" && !flag("really")) {
    console.log("\nMode is live: this would pay REAL money. Add --really if that is what you want.");
    process.exitCode = 1;
    return;
  }
  const phone = normalizeTzPhone(to);
  const wallet = phone ? walletFor(phone) : null;
  const amount = Number(arg("amount") ?? 1000);
  if (!phone || !wallet || !Number.isInteger(amount) || amount < 1) {
    console.log("\n--pay must be a Tanzanian wallet number (07XXXXXXXX) on a known network, and --amount a whole number of shillings.");
    process.exitCode = 1;
    return;
  }
  const transRef = transRefFor(`check${Date.now()}`, 1);
  console.log(`\n2. Payout of ${amount} TZS to ${phone.slice(0, 3)}*****${phone.slice(-3)} (${wallet}), transaction ${transRef}`);
  const out = await processPayout(cfg, buildProcessBody({ transRef, wallet, phone, name: "Agrismart Check", amount, deliveryNumber: "CHECK" }));
  console.log("   ", JSON.stringify(out));
  if (out.state === "PENDING" || out.state === "UNKNOWN") {
    await new Promise((r) => setTimeout(r, 5000));
    console.log("3. Status after 5 seconds:", JSON.stringify(await queryPayout(cfg, transRef, phone)));
  }
}

main().catch((e) => {
  console.error("payouts:check failed:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
