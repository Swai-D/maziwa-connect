import { bankRoute } from "@/lib/bank/http";
import { listPayments } from "@/lib/bank/service";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return bankRoute(req, "/api/v1/payment-requests", (c) => listPayments(c, { status: q.get("status"), limit: q.get("limit"), cursor: q.get("cursor") }));
}
