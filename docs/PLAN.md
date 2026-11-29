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

## 3. Grading rules (TDB GN 534/2020, amending GN 211/2007)

Source: The Dairy Industry (Raw Milk Grading and Minimum Quality and Safety Requirements)
(Amendment) Regulations, 2020 (GN 534/2020), which amend GN 211/2007. Four grades; grade 4 is
not accepted for processing. The rules implemented in `src/lib/grading/default-rules.ts`:

| Test | Grade 1 | Grade 2 | Grade 3 | Grade 4 |
|---|---|---|---|---|
| Density (g/ml @ 20 °C) | 1.030–1.034 | 1.028–1.030 | 1.026–1.028 | ≤ 1.025 |
| Alcohol (APT) | negative at 75% | negative at 72% | negative at 68% | positive at 68% |
| Odour | normal | normal | slight (feed/dung) | bad |
| Colour/appearance | white / light cream | white / light cream | slight change (e.g. reddish) | abnormal |
| pH | 6.6–6.8 | 6.4–6.6 | 6.2–6.4 | < 6.2 |
| Acidity (% LA) | 0.14–0.18 | 0.18–0.20 | 0.20–0.22 | > 0.22 |
| Methylene blue (h) | ≥ 5 | ≥ 3 | ≥ 1 | < 1 |
| Total plate count (CFU/ml) | ≤ 200,000 | ≤ 1,000,000 | ≤ 5,000,000 | > 5,000,000 |

Adjacent bands share their boundary values because the engine takes the best grade first;
this keeps every in-range reading in exactly one band while preserving the official cut-offs.

Fat is not a grading parameter. TBS TZS 626 / EAS 67 sets a minimum of 3.25% for raw cow milk,
so a lower reading is rejected (Grade 4). Temperature is recorded for traceability but does not
decide the grade.

The worst test decides the final grade. Rules live in `GradingProfile.rules` (JSON, versioned),
not in code, so they can change without a release. Open questions for TDB:

1. Which tests are mandatory at a collection center (e.g. lactometer + alcohol only)?
2. Is there a recommended or minimum price per grade?
3. Are there record-keeping requirements (what, how long)?

## 4. Bank API (built; see docs/BANK_API.md)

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

## 5b. Order numbers, receipts, statements, tracking, logs, languages

These follow patterns already proven in Odessa POS (`Swai-D/Odessa-POS`): document numbers from a locked
counter, frozen and verifiable documents, an audit trail, and English/Swahili everywhere.

**Order number (Order#).** Every delivery gets a number such as `DL-000042`, unique per organisation, from
`DocumentSequence` (a counter row locked and incremented inside the same transaction that creates the delivery,
so a rolled-back delivery burns no number). The number appears on every screen, receipt and SMS and is what
people quote when they call.

**Receipts ("Kutoa risiti").** Two kinds, both frozen when issued (`Receipt.data` + HMAC `checksum`) and never edited:

| Kind | When | Shows |
|---|---|---|
| Delivery receipt | The operator hands it over when the milk is received | Order#, farmer, litres, test readings, grade; price and total once approved |
| Payment receipt | After the bank confirms payment | Order#, litres, price per litre, total, bank reference, date |

Formats: A4 and thermal (58/80 mm) from the same page with print CSS, plus raw ESC/POS bytes for thermal printers
(as in Odessa POS `EscPosReceipt`). Each receipt has a number (`RC-000017`), a code (`K7M2-9QXA-4TBE`) and a QR code
that opens a public verify page which shows only what is printed on the paper and whether the record is intact.
Reprints are counted (`printCount`) and logged. The farmer also gets the SMS receipt.

**Transaction statement.** A farmer's statement for a period (this month, 3, 6 or 12 months): every delivery with
Order#, date, litres, grade, price, total, status, plus totals for litres, gross, paid and still pending. Printable
(A4), frozen and verifiable like a receipt (`FarmerStatement`, number `ST-000005`, code, QR). It is the record a
bank or lender can rely on for a loan. Issuing one needs the farmer's consent (`Farmer.consentAt`). Centers also get
a transaction list with CSV export for their own books.

**Tracking.** Each delivery page shows a timeline built from `DeliveryEvent` (entered, graded, awaiting approval,
approved, sent to bank, bank accepted, paid, or rejected/failed) with who and when. A **public tracking page**
(`/track`) lets a farmer check status with the Order# and the phone number's last four digits; it shows only the
status and amounts, never other farmers' data. Lookups are throttled.

**Logs.** (1) **Audit log**: who did what and when, with old and new values, for every create, change, delete,
approval, receipt print and export; entries cannot be edited or removed; filter by person, action, record and date.
(2) **SMS log** (every message, status, error). (3) **Bank API log** (every call from a bank: path, result, time).
Secrets and phone numbers are never written to logs in full.

**Languages (English and Swahili).** Every screen, receipt, statement and SMS exists in both. Language is chosen
per user (falling back to the organisation default) and switched from the top bar. A farmer's SMS and receipts use
`Farmer.locale` (default Swahili); a statement is stored with the language it was issued in. Text lives in
dictionaries, never inside components, and a test fails if a key exists in one language but not the other.

## 6. AI assistant

The organisation adds its own LLM API key in Settings; it is stored encrypted
(`APP_ENCRYPTION_KEY`) and never sent to the browser. The assistant explains grades, summarises
records and answers questions in Swahili or English. It **does not** decide grade, price or
payment, only reads scoped data, and is never given farmers' phone numbers or payout details.

## 7. Dashboard sections (Dason layout)

Dashboard · New Delivery (wizard) · Deliveries (with Order#, tracking timeline and receipt) · Approvals ·
Payments · Farmers (profile, history and transaction statement) · Prices and Grading rules · SMS (with log) ·
Receipts and Statements · Logs (audit, SMS, bank API) · AI Assistant · Bank API (keys, webhooks) ·
Settings (users, language, SMS, LLM key) · Login, lock screen.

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

| PR | Content | Status |
|---|---|---|
| 1 | Scaffold, Prisma schema, CI, this plan | merged |
| 2 | Auth, roles, Dason layout | merged |
| 2b | BRELA Desk design system, lock screen, dashboard | in review |
| 2c | Plan and data model for Order#, receipts, statements, languages, logs (this document and `schema.prisma`) | in review |
| 2d | Languages: EN/SW dictionaries, switcher, missing-key test | next |
| 3 | Farmers (with language and consent) | |
| 4 | Grading engine (tested), Order# counter, New Delivery wizard | |
| 5 | Approvals, delivery state machine, tracking timeline, audit recorder and Logs page | |
| 6 | Bank API, mock bank, bank API log | |
| 7a | SMS service and log (approved and paid messages) | done |
| 7b | Receipts (A4, thermal, ESC/POS, QR verify), public tracking page | done |
| 8a | Farmer transaction statements (frozen, verifiable), CSV export | done |
| 8b | Dashboard figures (7-day litres, grade mix, money) | done |
| 9a | Settings: users, organisation language, SMS login, AI key | done |
| 9b | AI assistant | |
| 10 | Seed data, demo script, polish | |

Targets: PRs 1-5 before 2 Dec (mid-point check-in); full demo on 8 Dec. Receipts, statements and public tracking
moved into PRs 7-8, so the 2 Dec check-in shows farmers, grading, Order# and approvals but not yet printed receipts.

### SMS settings (until Settings lands in PR 9)
Environment: `SMS_MODE` = `mock` (default, nothing is sent) | `test` | `live`; `SMS_USERNAME`, `SMS_PASSWORD`, optional `SMS_FROM` (default MAZIWA) and `SMS_BASE_URL`.

### Receipts and tracking: settings
- `RECEIPT_SECRET` (falls back to `AUTH_SECRET`): seals each receipt. Changing it later makes old receipts fail the check, so set it once and keep it.
- `APP_URL` (optional): the address inside the QR code. Otherwise taken from the request.
- Public pages: `/verify` (receipt code) and `/track` (order number + last 4 digits). Wrong tries are throttled per visitor and per order or code (in memory, single instance).
- Schema: `Receipt` now has a unique `(deliveryId, kind)`; run `npm run db:migrate`.

### Settings (9a)
Administrators manage users (role, centre, language, active, temporary password), the organisation name and default language, the SMS login and the AI key. Secrets are stored encrypted (`Setting`) and never sent back to the browser. Saved SMS settings win over the `SMS_*` environment variables. You cannot stop or demote yourself or the last active administrator. A stopped or re-roled user loses access on their next request (the session is re-checked against the database), not when the 8-hour session ends.
