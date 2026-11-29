import { bankRoute } from "@/lib/bank/http";
import { getPayment } from "@/lib/bank/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return bankRoute(req, "/api/v1/payment-requests/{id}", (c) => getPayment(c, id));
}
