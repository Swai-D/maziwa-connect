import { constants, createSign } from "node:crypto";

/** Mobile-money payouts through Selcom. This file has no database and no network, so every rule here is testable.
 *  Source: Selcom Business developer portal (Transaction API: POST /v1/transaction/process, GET /v1/transaction/query). */

export const SELCOM_BASE = { sandbox: "https://sandbox.selcom.business", live: "https://api.selcom.business/v1" } as const;

export type PayoutMode = "mock" | "sandbox" | "live";
export type PayoutConfig = { mode: PayoutMode | null; apiKey: string | null; privateKey: string | null; origin: string | null; baseUrl: string };

const modeOf = (v: string | null | undefined): PayoutMode | null => (v === "mock" || v === "sandbox" || v === "live" ? v : null);

/** What an administrator saved wins; the environment fills any gap. A null mode means "not switched on": payments go to the bank as before. */
export function resolvePayoutConfig(stored: Record<string, string | undefined>, env: Record<string, string | undefined>): PayoutConfig {
  const mode = modeOf(stored["payout.mode"] ?? env.PAYOUT_MODE);
  const override = (env.SELCOM_BASE_URL || "").trim().replace(/\/+$/, "");
  return {
    mode,
    apiKey: stored["payout.apiKey"] || env.SELCOM_API_KEY || null,
    privateKey: normalizePem(stored["payout.privateKey"] || env.SELCOM_PRIVATE_KEY || ""),
    origin: stored["payout.origin"] || env.SELCOM_ORIGIN || null,
    baseUrl: override || (mode === "live" ? SELCOM_BASE.live : SELCOM_BASE.sandbox),
  };
}

/** Keys pasted into a form or an environment variable often lose their line breaks ("\n" typed out, or one long line). */
export function normalizePem(raw: string): string | null {
  const text = raw.replace(/\\n/g, "\n").replace(/\r/g, "").trim();
  if (!text) return null;
  const m = /-----BEGIN ([A-Z ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/.exec(text);
  if (!m) return text;
  const body = m[2].replace(/\s+/g, "");
  return `-----BEGIN ${m[1]}-----\n${(body.match(/.{1,64}/g) ?? []).join("\n")}\n-----END ${m[1]}-----\n`;
}

/** The first thing missing for this mode, or null when the rail can run. Mock needs nothing. */
export function configProblem(c: PayoutConfig): "off" | "apiKey" | "privateKey" | "origin" | null {
  if (!c.mode) return "off";
  if (c.mode === "mock") return null;
  if (!c.apiKey) return "apiKey";
  if (!c.privateKey || !/PRIVATE KEY/.test(c.privateKey)) return "privateKey";
  if (!c.origin) return "origin";
  return null;
}

/** Wallet codes Selcom accepts as recipientFiCode. */
export type Wallet = "MPESA" | "AIRTELMONEY" | "MIXXBYYAS" | "HALOPESA" | "TTCLPESA";

/** Which wallet a Tanzanian number belongs to, from its prefix. Number portability means this can be wrong for a ported
 *  number, so a farmer's wallet can be set by hand later; for now an unknown prefix is refused instead of guessed. */
export function walletFor(phone: string): Wallet | null {
  const m = /^255([67]\d)\d{7}$/.exec(phone);
  if (!m) return null;
  const p = m[1];
  if (["74", "75", "76"].includes(p)) return "MPESA"; // Vodacom
  if (["68", "69", "78"].includes(p)) return "AIRTELMONEY"; // Airtel
  if (["65", "67", "71"].includes(p)) return "MIXXBYYAS"; // Yas (formerly Tigo)
  if (["61", "62"].includes(p)) return "HALOPESA"; // Halotel
  if (p === "73") return "TTCLPESA"; // TTCL
  return null;
}

/** Whole shillings only: Selcom amounts for a wallet payout are integers. */
export function wholeAmount(amount: unknown): number | null {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.round(n);
}

export type ProcessBody = { transId: string; recipientFiCode: Wallet; recipientAccount: string; recipientName: string; amount: number; purpose: string; remarks: string };
export const PROCESS_FIELDS = ["transId", "recipientFiCode", "recipientAccount", "recipientName", "amount", "purpose", "remarks"] as const;

/** Letters and digits only, 6 to 40 long. A new value for each real attempt, so a retry is never mistaken for a repeat. */
export function transRefFor(paymentId: string, attempt: number): string {
  return `AGR${paymentId.replace(/[^A-Za-z0-9]/g, "")}A${attempt}`.slice(0, 40);
}

const plain = (s: string, max: number) => s.replace(/[^\p{L}\p{N} .,'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, max);

export function buildProcessBody(a: { transRef: string; wallet: Wallet; phone: string; name: string; amount: number; deliveryNumber: string }): ProcessBody {
  return {
    transId: a.transRef,
    recipientFiCode: a.wallet,
    recipientAccount: a.phone,
    recipientName: plain(a.name, 60) || "Farmer",
    amount: a.amount,
    purpose: "Milk payment",
    remarks: plain(`Delivery ${a.deliveryNumber}`, 60),
  };
}

/** The exact text that gets signed: "timestamp=<ts>&field1=value1&field2=value2". Timestamp is always first. */
export function stringToSign(timestamp: string, fields: readonly string[], values: Record<string, unknown>): string {
  return [`timestamp=${timestamp}`, ...fields.map((f) => `${f}=${String(values[f])}`)].join("&");
}

export type SignedHeaders = { "api-key": string; timestamp: string; digest: string; "signed-fields": string; Origin: string };

/** RSA-SHA256 (PKCS#1 v1.5) over the string above, base64. */
export function signRequest(a: { apiKey: string; privateKey: string; origin: string; fields: readonly string[]; values: Record<string, unknown>; now?: Date }): SignedHeaders {
  const timestamp = (a.now ?? new Date()).toISOString();
  const signer = createSign("RSA-SHA256");
  signer.update(stringToSign(timestamp, a.fields, a.values));
  const digest = signer.sign({ key: a.privateKey, padding: constants.RSA_PKCS1_PADDING }).toString("base64");
  return { "api-key": a.apiKey, timestamp, digest, "signed-fields": a.fields.join(","), Origin: a.origin };
}

export type PayoutState = "PAID" | "PENDING" | "FAILED" | "UNKNOWN";
export type PayoutOutcome = { state: PayoutState; receipt: string | null; code: string | null; reason: string | null };

const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** Read a Selcom answer (process or query). Unknown shapes are UNKNOWN, never FAILED: a failure we are not sure about
 *  must not trigger a second payment. Result codes: 000 success, 111 and 927 in progress, 999 ambiguous, others fail. */
export function readOutcome(json: unknown): PayoutOutcome {
  const j = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const data = (j.data && typeof j.data === "object" ? j.data : {}) as Record<string, unknown>;
  const code = text(j.resultcode) || null;
  const result = text(j.result).toUpperCase();
  const status = text(data.status).toUpperCase();
  const receipt = text(data.selcom_receipt) || text(data.selcomReceipt) || null;
  const why = text(j.message).replace(/\s+/g, " ").slice(0, 200) || null;

  if (code === "000" || result === "SUCCESS" || status === "COMPLETED") return { state: "PAID", receipt, code, reason: null };
  if (code === "111" || code === "927" || result === "INPROGRESS" || status === "ACCEPTED") return { state: "PENDING", receipt, code, reason: null };
  if (code === "999" || result === "AMBIGUOUS") return { state: "UNKNOWN", receipt, code, reason: why };
  if (status === "FAILED" || result === "FAIL" || (code && /^\d{3}$/.test(code))) return { state: "FAILED", receipt, code, reason: why ?? `Selcom result ${code ?? result}` };
  return { state: "UNKNOWN", receipt, code, reason: why };
}
