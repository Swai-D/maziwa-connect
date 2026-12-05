import { randomBytes, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { normalizeTzPhone } from "@/lib/phone";
import { getPayoutConfig } from "@/lib/settings/store";
import { deliverSms } from "@/lib/sms/service";
import { decidePayment, type BankClientCtx } from "@/lib/bank/service";
import { buildProcessBody, configProblem, transRefFor, walletFor, wholeAmount, type PayoutOutcome } from "./core";
import { processPayout, queryPayout } from "./selcom";

/** Runs one mobile-money payout and walks the payment request through the same states a bank would:
 *  PENDING (sent) -> APPROVED (Selcom accepted it) -> PAID (Selcom confirmed) or FAILED.
 *  It reuses the bank's own transition code, so the delivery, the history, the audit trail and the "paid" SMS all behave the same. */
export const AGGREGATOR_NAME = "Selcom (mobile money)";
const ACTOR = "aggregator:selcom";

/** The built-in client that owns aggregator payments. Its key hash is random and its key was never shown, so no outside caller can use it. */
export async function ensureAggregatorClient(tx: Tx | typeof db, organizationId: string): Promise<{ id: string }> {
  const found = (await tx.bankClient.findFirst({ where: { organizationId, kind: "AGGREGATOR" }, select: { id: true } })) as { id: string } | null;
  if (found) return found;
  const apiKeyHash = createHash("sha256").update(randomBytes(32)).digest("hex");
  return (await tx.bankClient.create({ data: { organizationId, name: AGGREGATOR_NAME, apiKeyHash, kind: "AGGREGATOR" }, select: { id: true } })) as { id: string };
}

type Row = {
  id: string;
  status: string;
  amount: unknown;
  attempts: number;
  transRef: string | null;
  providerStatus: string | null;
  bankClient: { id: string; name: string; organizationId: string; kind: string };
  delivery: { number: string; farmer: { fullName: string; payoutAccountEnc: string | null } };
};

const LOAD = {
  id: true, status: true, amount: true, attempts: true, transRef: true, providerStatus: true,
  bankClient: { select: { id: true, name: true, organizationId: true, kind: true } },
  delivery: { select: { number: true, farmer: { select: { fullName: true, payoutAccountEnc: true } } } },
} as const;

const keyFor = (paymentId: string, action: string, n: number) => `agg-${paymentId}-${action}-${n}`.slice(0, 64);
const ctx = (r: Row): BankClientCtx => ({ id: r.bankClient.id, organizationId: r.bankClient.organizationId, name: r.bankClient.name });

async function move(r: Row, action: "approve" | "paid" | "fail", body: object): Promise<boolean> {
  const res = await decidePayment(ctx(r), r.id, action, body, keyFor(r.id, action, r.attempts), ACTOR);
  if (res.smsId) await deliverSms(res.smsId);
  return res.status === 200;
}

const setProvider = (id: string, providerStatus: string) => db.paymentRequest.updateMany({ where: { id }, data: { providerStatus } });

const reasonText = (o: PayoutOutcome, fallback: string) => (o.reason ?? fallback).replace(/\s+/g, " ").trim().slice(0, 280).padEnd(3, ".");

/** Apply what Selcom said to our records. Safe to call again: each step only happens from the state it expects. */
async function apply(r: Row, o: PayoutOutcome): Promise<void> {
  if (o.state === "PAID") {
    if (r.status === "PENDING") await move(r, "approve", {});
    await setProvider(r.id, "COMPLETED");
    const ref = (o.receipt ?? r.transRef ?? r.id).replace(/[^A-Za-z0-9._/-]/g, "").slice(0, 64).padEnd(3, "0");
    await move(r, "paid", { reference: ref });
  } else if (o.state === "PENDING") {
    if (r.status === "PENDING") await move(r, "approve", {});
    await setProvider(r.id, "ACCEPTED");
  } else if (o.state === "FAILED") {
    await setProvider(r.id, "FAILED");
    await move(r, "fail", { reason: reasonText(o, "Selcom did not pay this request") });
  } else {
    // Unknown outcome: do nothing that could cause a second payment. Reconcile asks again with the same transaction id.
    await setProvider(r.id, "UNKNOWN");
  }
}

/** Send one payment request to Selcom. Called after the approval has been saved. Never throws; every failure ends up on the record. */
export async function runPayout(paymentId: string): Promise<void> {
  try {
    const first = (await db.paymentRequest.findFirst({ where: { id: paymentId, status: "PENDING", bankClient: { kind: "AGGREGATOR" } }, select: LOAD })) as Row | null;
    if (!first) return;
    // Only one caller may submit. If another call already claimed it (or an answer is unknown) nobody sends it again.
    const claim = await db.paymentRequest.updateMany({
      where: { id: paymentId, status: "PENDING", provider: null, OR: [{ providerStatus: null }, { providerStatus: "FAILED" }] },
      data: { providerStatus: "SUBMITTING", provider: "selcom", attempts: { increment: 1 } },
    });
    if (claim.count !== 1) return;
    const r = (await db.paymentRequest.findFirst({ where: { id: paymentId }, select: LOAD })) as Row;
    const transRef = transRefFor(r.id, r.attempts);
    await db.paymentRequest.updateMany({ where: { id: r.id }, data: { transRef } });
    r.transRef = transRef;

    const cfg = await getPayoutConfig(r.bankClient.organizationId);
    const problem = configProblem(cfg);
    if (problem) return void (await apply(r, { state: "FAILED", receipt: null, code: null, reason: `Mobile-money payouts are not set up (${problem})` }));

    let phone: string | null = null;
    try {
      phone = r.delivery.farmer.payoutAccountEnc ? normalizeTzPhone(decrypt(r.delivery.farmer.payoutAccountEnc)) : null;
    } catch {
      phone = null;
    }
    const wallet = phone ? walletFor(phone) : null;
    const amount = wholeAmount(r.amount);
    if (!phone || !wallet || amount === null) {
      const why = !phone ? "The farmer's payout number is not a valid Tanzanian mobile number" : !wallet ? "The mobile network of the payout number is not recognised" : "The amount is not a payable amount";
      return void (await apply(r, { state: "FAILED", receipt: null, code: null, reason: why }));
    }

    const out = await processPayout(cfg, buildProcessBody({ transRef, wallet, phone, name: r.delivery.farmer.fullName, amount, deliveryNumber: r.delivery.number }));
    await apply(r, out);
    // Most wallets settle within seconds: ask once more so the demo (and the farmer) does not wait for a manual refresh.
    if (out.state === "PENDING") {
      await new Promise((ok) => setTimeout(ok, Number(process.env.PAYOUT_RECHECK_MS ?? 4000)));
      await reconcileOne(paymentId);
    }
  } catch (e) {
    console.error("Mobile-money payout failed:", e);
  } finally {
    revalidate();
  }
}

/** Ask Selcom about a payment we already sent, using the same transaction id. Never sends money. */
export async function reconcileOne(paymentId: string): Promise<"changed" | "same" | "none"> {
  const r = (await db.paymentRequest.findFirst({ where: { id: paymentId, bankClient: { kind: "AGGREGATOR" }, status: { in: ["PENDING", "APPROVED"] }, transRef: { not: null } }, select: LOAD })) as Row | null;
  if (!r || !r.transRef) return "none";
  const cfg = await getPayoutConfig(r.bankClient.organizationId);
  let phone = "";
  try {
    phone = r.delivery.farmer.payoutAccountEnc ? (normalizeTzPhone(decrypt(r.delivery.farmer.payoutAccountEnc)) ?? "") : "";
  } catch {
    phone = "";
  }
  const o = await queryPayout(cfg, r.transRef, phone);
  if (o.state === "UNKNOWN" || (o.state === "PENDING" && r.providerStatus === "ACCEPTED")) return "same";
  await apply(r, o);
  revalidate();
  return "changed";
}

/** All payments still waiting for an answer in one organisation (or everywhere when none is given). */
export async function reconcileAll(organizationId?: string): Promise<{ checked: number; changed: number }> {
  const rows = (await db.paymentRequest.findMany({
    where: { bankClient: { kind: "AGGREGATOR", ...(organizationId ? { organizationId } : {}) }, status: { in: ["PENDING", "APPROVED"] }, transRef: { not: null }, providerStatus: { in: ["ACCEPTED", "UNKNOWN", "SUBMITTING"] } },
    select: { id: true },
    take: 200,
  })) as { id: string }[];
  let changed = 0;
  for (const x of rows) if ((await reconcileOne(x.id)) === "changed") changed++;
  return { checked: rows.length, changed };
}

function revalidate() {
  try {
    for (const p of ["/payments", "/approvals", "/deliveries", "/dashboard"]) revalidatePath(p);
  } catch {
    /* not inside a request (a script): nothing to refresh */
  }
}
