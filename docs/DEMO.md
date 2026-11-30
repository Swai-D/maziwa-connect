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

## Accounts (all use SEED_PASSWORD)
| Who | Email | Sees |
|---|---|---|
| Platform admin | platform@maziwa.local | `/platform` only |
| Shop admin (Demo Dairy Cooperative) | admin@maziwa.local | settings, logs, prices, bank API, everything in this shop |
| Center manager | manager@maziwa.local | approvals, payments, farmers, SMS, assistant |
| Operator | operator@maziwa.local | new delivery, deliveries, farmers |
| Bank officer | bank@maziwa.local | payments, bank API |
| Second shop (Kilimo Fresh Dairy) | admin@kilimo.local, manager@kilimo.local, operator@kilimo.local | its own data only |

## Story to tell (about 12 minutes)
1. **Operator** records a delivery: pick farmer, litres, test readings. The grade and price appear by themselves (rules from the TDB table, configurable).
2. **Manager** opens Approvals: sees the price, approves (maker-checker: a different person from the one who recorded it). The farmer gets an SMS (mock mode shows it in the SMS page).
3. **Payments**: the approved delivery goes to the bank through the API. Show `docs/BANK_API.md`, and with the Demo Bank key call the API (or use the mock bank) to confirm payment. Status moves to PAID, the farmer gets a payment SMS and a receipt.
4. **Receipt**: open the receipt, print/preview, scan the QR to `/verify` (public page that proves the receipt is genuine).
5. **Farmer tracking**: `/track` lets a farmer check a delivery with phone and number.
6. **Statements and export**: monthly farmer statement, CSV export of deliveries.
7. **Assistant**: ask "milk today", "what is waiting for approval", "how much is unpaid".
8. **Logs** (shop admin): every step above is in the audit trail.
9. **Multi-tenancy** (the finale): sign in as `admin@kilimo.local` in a private window and show a different farmer list and numbers. Then sign in as `platform@maziwa.local`: counts per shop, add a new shop (temporary password shown once), suspend it, show that its users are locked out at once, resume it. Say plainly: *the platform can switch a shop off but can never read its farmers or payments.*

## Check before the demo
- [ ] `npm run db:migrate` and seed done on the machine you will present from, with internet and power tested.
- [ ] `APP_ENCRYPTION_KEY`, `AUTH_SECRET` set (the app refuses weak secrets).
- [ ] SMS stays in `mock` mode unless you have tested the live provider.
- [ ] Prices and grading rules are **illustrative** until confirmed with TDB / the cooperative.
- [ ] Keep the repository private (the UI template has its own licence).
- [ ] Nothing has been run against a real thermal printer or a live SMS provider yet.

## Decisions to confirm with the client
Grade 4 is rejected automatically; Logs are admin-only; managers may reject deliveries they recorded; the farmer's consent is required before payment details go to the bank; statements are issued by managers and admins only.
