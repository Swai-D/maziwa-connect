/** Ask Selcom about every mobile-money payment still waiting for an answer. Safe to run any time (it never sends money).
 *  Run it every few minutes from a scheduler:   npm run payouts:reconcile            or for one shop:   -- --org <organizationId> */
import { reconcileAll } from "../src/lib/payouts/service";

const i = process.argv.indexOf("--org");
reconcileAll(i >= 0 ? process.argv[i + 1] : undefined)
  .then((r) => console.log(`Checked ${r.checked}, updated ${r.changed}.`))
  .catch((e) => {
    console.error("payouts:reconcile failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
