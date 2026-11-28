# Maziwa Connect: product and technical plan

## 1. Goal

Give rural milk collection centers one dashboard to receive milk, grade it against the national
rules, fix a transparent price, get it approved, and trigger payment through a bank. Farmers get
an SMS receipt and a growing record that can later support loan applications. The platform is
multi-tenant so it can be handed over or sold to another organisation.

Actors: **Operator** (records deliveries), **Center Manager** (approves prices), **Bank officer**
(approves and pays, via API/portal), **Admin** (platform owner), **Farmer** (SMS only).

## 2. Delivery flow

```
DRAFT → GRADED → PENDING_APPROVAL → APPROVED → SENT_TO_BANK → BANK_APPROVED → PAID
                       └────────────→ REJECTED              └──→ FAILED
```

1. Operator selects the farmer and enters litres and test readings.
2. The grading engine returns a grade; the active price list gives price per litre and total.
   Grade and price come from rules, never from an AI model.
3. Center Manager approves (maker-checker: the person who recorded cannot approve).
4. A payment request is sent to the bank via the Bank API.
5. Bank approves and pays; the farmer gets an SMS (litres, price per litre, total) and a second
   SMS when payment completes.
6. Every transition is stored in `DeliveryEvent`; records are exportable.

The center never handles the money.

## 3. Grading rules (to confirm with TDB)

Source: Dairy Industry (Raw Milk Grading and Minimum Quality and Safety Requirements)
Regulations, 2007. Four grades; grade 4 is not accepted for processing. Parameters in the
regulations: fat %, pH, acidity, freezing point, resazurin, methylene blue, bacterial count,
coliform. Collection centers can realistically test temperature, smell/appearance, alcohol test,
density, fat, pH and titratable acidity.

Rules live in `GradingProfile.rules` (JSON, versioned), not in code, so they can change after TDB
confirms them. Open questions for TDB:

1. Is the 2007 regulation still current, or has it been replaced?
2. Which tests are mandatory at a collection center?
3. Is there a recommended or minimum price per grade?
4. Are there record-keeping requirements (what, how long)?

## 4. Bank API (sketch)

REST + JSON, API key per bank (stored hashed), idempotency keys on writes, signed webhooks.

| Method and path | Purpose |
|---|---|
| `GET /api/v1/payment-requests?status=PENDING` | List requests awaiting the bank |
| `POST /api/v1/payment-requests/{id}/approve` | Bank accepts the request |
| `POST /api/v1/payment-requests/{id}/reject` | Bank rejects, with reason |
| `POST /api/v1/payment-requests/{id}/paid` | Bank confirms payout, with reference |
| Webhook `payment_request.created` | Pushed to the bank, signed with HMAC-SHA256 |

An OpenAPI spec and a **mock bank** (for demos) ship with PR 6.

## 5. SMS

Provider: messaging-service.co.tz. Basic auth, `POST /api/sms/v1/text/single` with `from`, `to`,
`text`; the `/api/sms/v1/test/...` endpoints are used until go-live. Phone numbers are stored as
`255XXXXXXXXX`. Every message is logged in `SmsMessage`.

## 6. AI assistant

The organisation adds its own LLM API key in Settings; it is stored encrypted
(`APP_ENCRYPTION_KEY`) and never sent to the browser. The assistant explains grades, summarises
records and answers questions in Swahili or English. It **does not** decide grade, price or
payment, only reads scoped data, and is never given farmers' phone numbers or payout details.

## 7. Dashboard sections (Dason layout)

Dashboard · New Delivery (wizard) · Deliveries · Approvals · Payments · Farmers (profile and
history) · Prices and Grading rules · SMS · AI Assistant · Bank API (keys, webhooks, logs) ·
Settings (users, SMS, LLM key) · Login/2FA.

Note: Dason is a commercial template. Keep the repository private and check that its license
covers distributing it inside a product that will be sold.

## 8. Tech choices

| Choice | Why |
|---|---|
| Next.js 15 + TypeScript | One codebase for UI and API; team already uses it |
| PostgreSQL + Prisma | Relational data with money and audit trails; typed queries; migrations |
| Zod | Validate every API input |
| Vitest | Fast unit tests for grading and the state machine |
| Rules-based grading | Auditable and explainable to banks and regulators |

## 9. Pull request roadmap

| PR | Content |
|---|---|
| 1 | Scaffold, Prisma schema, CI, this plan |
| 2 | Auth and roles, Dason layout |
| 3 | Farmers |
| 4 | Grading engine (tested) and New Delivery wizard |
| 5 | Approvals and delivery state machine |
| 6 | Bank API and mock bank |
| 7 | SMS service |
| 8 | Dashboard, records, export |
| 9 | Settings and LLM assistant |
| 10 | Seed data, demo script, polish |

Targets: PRs 1–5 before 2 Dec (mid-point check-in); full demo on 8 Dec.
