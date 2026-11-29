/**
 * A pretend bank for demos. It uses the REAL bank API, exactly as a real bank's system would:
 * it polls for pending payment requests, approves each one, waits a little, then marks it paid.
 *
 *   API_KEY=mzw_... BASE_URL=http://localhost:3000 npm run mock-bank
 *
 * Optional: POLL_MS (default 5000), PAY_DELAY_MS (default 10000).
 * Safe to stop and restart: every write carries a fixed Idempotency-Key, so nothing is done twice.
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const KEY = process.env.API_KEY;
const POLL_MS = Number(process.env.POLL_MS ?? 5000);
const PAY_DELAY_MS = Number(process.env.PAY_DELAY_MS ?? 10000);

if (!KEY) {
  console.error("Set API_KEY to the bank API key (shown once when it was created).");
  process.exit(1);
}

type Payment = { id: string; reference: string; amount: string; currency: string; farmer: { name: string }; decided_at: string | null };

async function call(method: "GET" | "POST", path: string, body?: object, idem?: string): Promise<{ status: number; json: any }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(body ? { "Content-Type": "application/json" } : {}), ...(idem ? { "Idempotency-Key": idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

async function tick() {
  const pending = await call("GET", "/api/v1/payment-requests?status=PENDING");
  if (pending.status !== 200) return console.error(`Cannot list requests (${pending.status}):`, pending.json?.error?.message);
  for (const p of pending.json.data as Payment[]) {
    const r = await call("POST", `/api/v1/payment-requests/${p.id}/approve`, {}, `mock-approve-${p.id}`);
    console.log(`approve ${p.reference} ${p.amount} ${p.currency} for ${p.farmer.name}: ${r.status}`);
  }
  const approved = await call("GET", "/api/v1/payment-requests?status=APPROVED");
  if (approved.status !== 200) return;
  for (const p of approved.json.data as Payment[]) {
    if (p.decided_at && Date.now() - Date.parse(p.decided_at) < PAY_DELAY_MS) continue;
    const r = await call("POST", `/api/v1/payment-requests/${p.id}/paid`, { reference: `MOCK-${p.id.slice(-8)}` }, `mock-paid-${p.id}`);
    console.log(`paid ${p.reference}: ${r.status}`);
  }
}

console.log(`Mock bank watching ${BASE} every ${POLL_MS / 1000}s. Ctrl+C to stop.`);
const loop = () => tick().catch((e) => console.error("tick failed:", e.message)).finally(() => setTimeout(loop, POLL_MS));
loop();
