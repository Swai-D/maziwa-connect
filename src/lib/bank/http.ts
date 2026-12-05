import { db } from "@/lib/db";
import { clientIp } from "@/lib/security/client-ip";
import { checkLimit, clearFailures, forIp, POLICIES, recordFailure } from "@/lib/security/rate-limit";
import { accessState, canSignIn } from "@/lib/platform/subscription";
import { bearerToken, hashApiKey } from "./keys";
import { apiError, type ApiResult, type BankClientCtx } from "./service";

/** A suspended or closed shop cannot use the API. Read-only shops still can: a bank confirming money already sent must not be blocked. */
async function shopMayUseApi(organizationId: string): Promise<boolean> {
  const o = (await db.organization.findUnique({ where: { id: organizationId }, select: { status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, isPlatform: true } })) as { status: "ACTIVE" | "TRIAL" | "SUSPENDED"; paidUntil: Date | null; trialEndsAt: Date | null; deletedAt: Date | null; isPlatform: boolean } | null;
  return !!o && canSignIn(accessState(o));
}

type Authed = BankClientCtx & { active: boolean };

/** Shared wrapper for every /api/v1 route: check the API key, run the handler, log the call, answer in JSON. */
export async function bankRoute(req: Request, path: string, run: (client: BankClientCtx) => Promise<ApiResult>): Promise<Response> {
  const started = Date.now();
  const ip = clientIp(req.headers);
  const policy = forIp(POLICIES.bankIp, ip);
  let client = null as Authed | null;
  let result: ApiResult;

  try {
    const throttle = `bank|${ip}`;
    const token = bearerToken(req.headers.get("authorization"));
    const limit = await checkLimit(throttle, policy);
    if (limit === "limited") {
      result = apiError(429, "rate_limited", "Too many failed attempts. Try again in 15 minutes");
    } else if (limit === "unavailable") {
      // The counter store is down: refuse the call (fail closed) but say it is our problem, not the bank's key.
      result = apiError(503, "service_unavailable", "The API is temporarily unavailable. Please try again shortly");
    } else {
      client = token ? ((await db.bankClient.findUnique({ where: { apiKeyHash: hashApiKey(token) }, select: { id: true, organizationId: true, name: true, active: true } })) as Authed | null) : null;
      if (!client || !client.active) {
        await recordFailure(throttle, policy);
        client = null;
        result = apiError(401, "invalid_api_key", "Missing, wrong or disabled API key");
      } else if (!(await shopMayUseApi(client.organizationId))) {
        await clearFailures(throttle); // the key is right; the shop is switched off
        result = apiError(403, "organization_suspended", "This organisation's access is switched off. Contact the platform team");
      } else {
        await clearFailures(throttle);
        result = await run(client);
      }
    }
  } catch (e) {
    console.error("Bank API error:", e);
    result = apiError(500, "server_error", "Something went wrong. Please try again");
  }

  try {
    await db.bankApiLog.create({
      data: {
        organizationId: client?.organizationId ?? null,
        bankClientId: client?.id ?? null,
        direction: "IN",
        method: req.method,
        path, // the route pattern (e.g. /api/v1/payment-requests/{id}/paid), never the raw URL or query
        status: result.status,
        ok: result.status < 400,
        durationMs: Date.now() - started,
        ip,
        note: result.note ?? null,
      },
    });
  } catch (e) {
    console.error("Could not write the bank API log:", e);
  }

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...(result.replayed ? { "Idempotent-Replayed": "true" } : {}), ...(result.status === 429 ? { "Retry-After": "900" } : {}) },
  });
}
