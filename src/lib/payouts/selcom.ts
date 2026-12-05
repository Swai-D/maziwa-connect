import { PROCESS_FIELDS, configProblem, readOutcome, signRequest, type PayoutConfig, type PayoutOutcome, type ProcessBody } from "./core";

/** The only place that talks to Selcom. In mock mode nothing leaves the server and the answer is made up in a predictable way:
 *  a wallet number ending in 00 fails, one ending in 99 stays "in progress" the first time it is asked, everything else is paid. */

const unknown = (reason: string): PayoutOutcome => ({ state: "UNKNOWN", receipt: null, code: null, reason });
const failed = (reason: string): PayoutOutcome => ({ state: "FAILED", receipt: null, code: null, reason });

function mockOutcome(phone: string, transRef: string, asking: "process" | "query"): PayoutOutcome {
  const receipt = `MOCK${transRef.slice(-10).toUpperCase()}`;
  if (phone.endsWith("00")) return { state: "FAILED", receipt: null, code: "MOCK", reason: "Mock: this wallet number always fails (ends in 00)" };
  if (phone.endsWith("99") && asking === "process") return { state: "PENDING", receipt: null, code: "111", reason: null };
  return { state: "PAID", receipt, code: "000", reason: null };
}

async function call(cfg: PayoutConfig, method: "GET" | "POST", path: string, fields: readonly string[], values: Record<string, unknown>): Promise<PayoutOutcome> {
  const problem = configProblem(cfg);
  if (problem) return failed(`Mobile-money payouts are not set up (${problem})`);
  const headers = signRequest({ apiKey: cfg.apiKey!, privateKey: cfg.privateKey!, origin: cfg.origin!, fields, values });
  const full = cfg.baseUrl.endsWith("/v1") ? path.replace(/^\/v1/, "") : path; // the live base already ends in /v1
  const url = method === "GET" ? `${cfg.baseUrl}${full}?${new URLSearchParams(Object.entries(values).map(([k, v]) => [k, String(v)]))}` : `${cfg.baseUrl}${full}`;
  try {
    const res = await fetch(url, {
      method,
      headers: { ...headers, Accept: "application/json", ...(method === "POST" ? { "Content-Type": "application/json" } : {}) },
      body: method === "POST" ? JSON.stringify(values) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const raw = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(raw);
    } catch {
      /* not JSON */
    }
    // The request was refused before any money could move: safe to call it failed.
    if (res.status === 401 || res.status === 403) return failed(`Selcom refused the credentials (HTTP ${res.status}). Check the API key, the private key, the Origin and the server IP address.`);
    if (json === null) return unknown(`Selcom answered HTTP ${res.status} with something that is not JSON`);
    const out = readOutcome(json);
    if (res.status >= 500) return { ...out, state: out.state === "PAID" ? "PAID" : "UNKNOWN", reason: out.reason ?? `Selcom answered HTTP ${res.status}` };
    return out;
  } catch (e) {
    // Timeout or network drop: the payment may or may not have happened. Never treat this as a failure.
    return unknown(`No answer from Selcom (${(e as Error).name})`);
  }
}

/** Ask Selcom to pay one wallet. */
export async function processPayout(cfg: PayoutConfig, body: ProcessBody): Promise<PayoutOutcome> {
  if (cfg.mode === "mock") return mockOutcome(body.recipientAccount, body.transId, "process");
  return call(cfg, "POST", "/v1/transaction/process", PROCESS_FIELDS, body);
}

/** Ask Selcom what happened to a payment, by the same transaction id. The phone is only used by mock mode. */
export async function queryPayout(cfg: PayoutConfig, transRef: string, phone = ""): Promise<PayoutOutcome> {
  if (cfg.mode === "mock") return mockOutcome(phone, transRef, "query");
  return call(cfg, "GET", "/v1/transaction/query", ["transId"], { transId: transRef });
}
