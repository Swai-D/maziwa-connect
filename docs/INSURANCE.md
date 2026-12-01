# Insurance eligibility

## What it is, and what it is not

A check of whether a farmer and their animals meet the rules of an insurance product, with the reason for
every "no". It is **not** an insurance decision. The insurer underwrites, sets the premium and pays claims.
The platform is a source of verified records, not an insurer. Before selling or collecting premiums for any
product, check with TIRA whether an agent or broker registration is needed.

The rules are plain and explainable. There is no model: without claims history there is nothing honest to
learn from. If an insurer shares claims data later, a risk model can be trained and compared against these rules.

## Data it uses

- Delivery history from the credit-readiness scorecard (months on the platform, number of deliveries).
- The herd recorded on the farmer page (sex, birth date, status, last vaccination).
- The farmer's **own, separate consent** to share herd and delivery data with insurers (`insuranceConsentAt`).
  It is independent of the payment and credit-profile consents.

## Rules of the starting product (`DAIRY_COW_STANDARD`)

These are **placeholders** in `PRODUCTS` (`src/lib/insurance/core.ts`). Replace them with the partner insurer's rules.

| Rule | Value |
|---|---|
| Animals covered | Females |
| Age of an animal | 12 to 96 months, birth date known |
| Vaccination | Within the last 365 days |
| Animals that must qualify | At least 1 |
| Active animals per farmer | Up to 20 |
| Delivery history | At least 3 months and 20 deliveries |
| Farmer consent | Required |

## Decisions

| Decision | Meaning |
|---|---|
| `ELIGIBLE` | Consent given, history long enough, enough animals qualify |
| `REVIEW` | Not yet, but adding missing birth dates or vaccination records would qualify an animal |
| `NOT_YET` | Only time is missing: the delivery history is too short |
| `NOT_ELIGIBLE` | No consent, herd too large, or no animal could qualify even with complete records |

Animal reasons: `NOT_ACTIVE`, `WRONG_SEX`, `AGE_UNKNOWN`, `TOO_YOUNG`, `TOO_OLD`, `VACCINATION_NOT_CURRENT`,
`VACCINATION_NOT_RECORDED`. Only `AGE_UNKNOWN` and `VACCINATION_NOT_RECORDED` count as fixable by completing the records.

## Milk signal

The card also shows the early-warning signal from `src/lib/ai/milk.ts` when a farmer's last 7 days of milk are sharply below their own usual week. It is a prompt to check the animals' health. It never changes the decision.

## In the app

The card appears on the farmer page for admins and center managers, next to the credit-readiness card.

## Next steps

1. Replace the placeholder rules with the insurer's own, and add the products the insurer offers.
2. An insurer partner type on the Bank API and `GET /api/v1/insurance-eligibility`, visible only for farmers
   with insurance consent, every read audited (the same pattern as credit profiles).
3. Premium collection as a deduction from milk payments, and claims records, once a partner is agreed.
