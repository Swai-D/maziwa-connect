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
- Webhook signature: `X-Agrismart-Signature: t=<ts>,v1=hex(HMAC_SHA256(secret, "<ts>.<body>"))`. Reject if `t` is old.

## Try it locally
`npm run db:seed` prints the Demo Bank key once, then `API_KEY=mzw_... npm run mock-bank`.

```
curl -H "Authorization: Bearer $KEY" localhost:3000/api/v1/payment-requests?status=PENDING
curl -X POST -H "Authorization: Bearer $KEY" -H "Idempotency-Key: demo-0001-abc" localhost:3000/api/v1/payment-requests/ID/approve
```

## Credit-readiness profiles

Two read-only endpoints let a bank see how regular, steady and good a farmer's milk deliveries are.
They need the same API key as the payment endpoints.

| Endpoint | Returns |
|---|---|
| `GET /api/v1/credit-profiles?limit=25&cursor=...` | One page of profiles (code, name, score, band, confidence, concerns) |
| `GET /api/v1/credit-profiles/{code}` | Full profile: points per component, history, indicative repayment capacity |
| `GET /api/v1/credit-profiles/{code}?loan_amount=600000&term_months=12` | The same, plus `loan_check` |

Rules the API enforces:

- **Only farmers who gave the separate credit-profile consent** are visible. For anyone else the detail
  endpoint returns `404`, exactly as for a farmer that does not exist.
- The profile never contains a phone number or payout details.
- **Every detail read is recorded** in the audit log (action `CREDIT_PROFILE_READ`, with the bank as the actor).
- The score describes delivery behaviour. It is not a prediction of repayment and not a lending decision.
  `band` is `null` while the history is too short (`status: INSUFFICIENT_HISTORY`).

See [SCORING.md](SCORING.md) for how the score is built.
