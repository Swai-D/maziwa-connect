# Demo guide (8 December 2026)

## One-time setup
```bash
cp .env.example .env            # set DATABASE_URL, AUTH_SECRET, APP_ENCRYPTION_KEY (and optionally RECEIPT_SECRET, APP_URL)
npm install
npm run db:migrate              # creates the tables (no migration files are committed yet)
SEED_PASSWORD='choose-a-long-password' npm run db:seed
npm run dev
```
No real bank yet? Run `npm run mock-bank` in a second terminal: it plays the bank (see `scripts/mock-bank.ts`).

The seed prints each demo bank's API key **once**. Copy the Demo Bank key for the "bank" part of the demo.

## What the seed gives you
A full year of activity, so every screen has real-looking data (the numbers are generated and the same every time the seed runs on the same day):

| Shop | Farmers | Deliveries | Notes |
|---|---|---|---|
| Demo Dairy Cooperative | about 110 | about 15,800 | Most farmers have more than six months of history; animals, SMS, audit lines and bank API calls included |
| Kilimo Fresh Dairy | 18 | about 2,600 | A smaller shop, to show that one shop never sees the other |

The farmers are of different kinds on purpose, so the scorecard and the insurance card show every case:

| Kind | What it looks like | Credit-readiness card |
|---|---|---|
| Star | Delivers almost every day for over a year, good grades | Band A |
| Steady | Regular, a year of history, average grades | Band B |
| Seasonal, recent, dormant | Volume swings, only about 3 months, or stopped delivering 2 months ago | Band B or C |
| Irregular, poor quality | Delivers some days only, or mostly grade 3 and 4 | Band C or D |
| New | Only a week or two of history | "Not enough history" |
| No deliveries | Registered, nothing delivered yet | "No deliveries yet" |

Deliveries sit in every stage: awaiting approval, sent to the bank, approved by the bank, paid, failed, and some rejected (grade 4 or a price dispute). Consents are mixed (payments, credit profile, insurance), so you can show both a farmer whose profile banks can see and one whose profile they cannot.

To rebuild the activity from scratch (it deletes that shop's farmers, deliveries and logs, and keeps users, rules, prices and the bank): `SEED_RESET=1 SEED_PASSWORD='...' npm run db:seed`. Without it, a shop that already has 200 or more deliveries is left alone.

## Accounts (all use SEED_PASSWORD)
| Who | Email | Sees |
|---|---|---|
| Platform admin | platform@agrismart.local | `/platform` only |
| Shop admin (Demo Dairy Cooperative) | admin@agrismart.local | settings, logs, prices, bank API, everything in this shop |
| Center manager | manager@agrismart.local | approvals, payments, farmers, SMS, assistant |
| Operator | operator@agrismart.local | new delivery, deliveries, farmers |
| Bank officer | bank@agrismart.local | payments, bank API |
| Second shop (Kilimo Fresh Dairy) | admin@kilimo.local, manager@kilimo.local, operator@kilimo.local | its own data only |

## Story to tell (about 12 minutes)
1. **Operator** records a delivery: pick farmer, litres, test readings. The grade and price appear by themselves (rules from the TDB table, configurable).
2. **Manager** opens Approvals: sees the price, approves (maker-checker: a different person from the one who recorded it). The farmer gets an SMS (mock mode shows it in the SMS page).
3. **Payments**: the approved delivery goes to the bank through the API. Show `docs/BANK_API.md`, and with the Demo Bank key call the API (or use the mock bank) to confirm payment. Status moves to PAID, the farmer gets a payment SMS and a receipt.
4. **Receipt**: open the receipt, print/preview, scan the QR to `/verify` (public page that proves the receipt is genuine).
5. **Farmer tracking**: `/track` lets a farmer check a delivery with phone and number.
6. **Statements and export**: monthly farmer statement, CSV export of deliveries.
7. **Farmers, herd, credit and insurance**: open a Band A farmer (credit-readiness card, herd, insurance eligibility), then a new farmer, then one with no consent, to show why each decision came out as it did.
8. **Assistant**: ask "milk today", "what is waiting for approval", "how much is unpaid".
9. **Logs** (shop admin): every step above is in the audit trail.
10. **Multi-tenancy** (the finale): sign in as `admin@kilimo.local` in a private window and show a different farmer list and numbers. Then sign in as `platform@agrismart.local`: counts per shop, add a new shop (temporary password shown once), suspend it, show that its users are locked out at once, resume it. Say plainly: *the platform can switch a shop off but can never read its farmers or payments.*

## Check before the demo
- [ ] `npm run db:migrate` and seed done on the machine you will present from, with internet and power tested.
- [ ] `APP_ENCRYPTION_KEY`, `AUTH_SECRET` set (the app refuses weak secrets).
- [ ] SMS stays in `mock` mode unless you have tested the live provider.
- [ ] Prices and grading rules are **illustrative** until confirmed with TDB / the cooperative.
- [ ] Keep the repository private (the UI template has its own licence).
- [ ] Nothing has been run against a real thermal printer or a live SMS provider yet.

## Decisions to confirm with the client
Grade 4 is rejected automatically; Logs are admin-only; managers may reject deliveries they recorded; the farmer's consent is required before payment details go to the bank; statements are issued by managers and admins only.
