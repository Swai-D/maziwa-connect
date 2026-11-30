import { bankRoute } from "@/lib/bank/http";
import { getCreditProfile } from "@/lib/scoring/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const q = new URL(req.url).searchParams;
  return bankRoute(req, "/api/v1/credit-profiles/{code}", (c) => getCreditProfile(c, code, { loanAmount: q.get("loan_amount"), termMonths: q.get("term_months") }));
}
