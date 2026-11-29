# Bank API

Spec: `public/assets/openapi.yaml` (served at `/assets/openapi.yaml`).

## Flow
1. Manager approves a delivery. If the farmer has consent and a payout account, a payment request is created (delivery `SENT_TO_BANK`) and a signed webhook is sent. Otherwise the delivery stays `APPROVED` and the manager is told why; they can press "Send to bank" later.
2. Bank: `approve` then `paid` (with its own reference), or `reject` / `fail` with a reason. Delivery status moves with the payment in the same transaction. A failed payment can be retried by the manager.
3. Everything is in the delivery timeline, audit log and Bank API log.

## Rules
- `Authorization: Bearer mzw_...`; keys are stored hashed, shown once. 5 failed attempts per IP per 15 min gives 429.
- Every POST needs `Idempotency-Key`. Same key and same request replays the first answer; same key, different request gives 422.
- Farmer account number is only shown while PENDING/APPROVED.
- Webhook signature: `X-Maziwa-Signature: t=<ts>,v1=hex(HMAC_SHA256(secret, "<ts>.<body>"))`. Reject if `t` is old.

## Try it locally
`npm run db:seed` prints the Demo Bank key once, then `API_KEY=mzw_... npm run mock-bank`.

```
curl -H "Authorization: Bearer $KEY" localhost:3000/api/v1/payment-requests?status=PENDING
curl -X POST -H "Authorization: Bearer $KEY" -H "Idempotency-Key: demo-0001-abc" localhost:3000/api/v1/payment-requests/ID/approve
```
