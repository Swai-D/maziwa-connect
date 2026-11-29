import { after } from "next/server";
import { deliverSms } from "@/lib/sms/service";
import { bankRoute } from "@/lib/bank/http";
import { isBankAction } from "@/lib/bank/payment-state";
import { apiError, decidePayment } from "@/lib/bank/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  return bankRoute(req, `/api/v1/payment-requests/{id}/${isBankAction(action) ? action : "unknown"}`, async (client) => {
    if (!isBankAction(action)) return apiError(404, "not_found", "Unknown action. Use approve, reject, paid or fail");
    let body: unknown = {};
    const text = await req.text();
    if (text.trim()) {
      try {
        body = JSON.parse(text);
      } catch {
        return apiError(400, "invalid_json", "The request body is not valid JSON");
      }
    }
    const result = await decidePayment(client, id, action, body, req.headers.get("idempotency-key"));
    if (result.smsId) {
      const smsId = result.smsId;
      after(() => deliverSms(smsId));
    }
    return result;
  });
}
