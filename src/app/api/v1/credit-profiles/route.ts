import { bankRoute } from "@/lib/bank/http";
import { listCreditProfiles } from "@/lib/scoring/api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return bankRoute(req, "/api/v1/credit-profiles", (c) => listCreditProfiles(c, { limit: q.get("limit"), cursor: q.get("cursor") }));
}
