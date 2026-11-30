# Credit-readiness scorecard

## What it is, and what it is not

A transparent score from 0 to 100 that describes how **regular, steady and good** a farmer's milk
deliveries are, built only from the deliveries recorded on this platform. Banks can read every rule.

It is **not** a prediction of repayment and **not** a lending decision. There is no repayment history yet,
so a model that claims to predict default would be guessing. The bank applies its own policy.

Why a scorecard first: we tested a machine-learning model on real African loan data (`ml/zindi_credit`).
Once columns that are recorded after the outcome were removed, forward-in-time AUC was about 0.60, and
customer history was what added signal. The platform records every delivery from day one, so behaviour is
what we can measure honestly today.

## The five parts (100 points)

| Part | Points | Full marks when | Measured as |
|---|---|---|---|
| Time delivering | 20 | 12 months or more since the first delivery | Months of history |
| Regular deliveries | 25 | Delivered on 70% or more of the last 90 days | Share of days with a delivery (scaled down if the window is under 30 days) |
| Steady monthly volume | 25 | Monthly litres vary 15% or less | Coefficient of variation over the last 6 whole months; zero at 60% or more; needs 3 whole months |
| Milk quality | 20 | 90% or more of litres in grade 1 or 2 | Share of graded litres over the last 90 days |
| Milk income | 10 | TZS 400,000 a month | Average approved income of the last 3 whole months; zero at TZS 40,000 |

- A part that cannot be measured yet (for example stability with under 3 whole months) scores 0 and is
  marked `unknown`. It is listed as a concern, so the score is cautious, not generous.
- Draft and rejected deliveries never count. Income only counts deliveries with an approved price.
- Bands: A at 80 or more, B at 65, C at 50, otherwise D.
- **Insufficient history:** fewer than 20 deliveries or under 30 days. The score is shown for information, but
  there is no band and confidence is LOW.
- Confidence: LOW under 3 months, MEDIUM from 3 to 6 months, HIGH from 6 months.

## Indicative repayment capacity

Needs 3 whole months of approved income. Conservative monthly income is the lower of the 3-month and
6-month averages. The most that could be deducted each month is 30% of it; the indicative ceiling is that
amount times the term (12 months by default), before interest and fees. `loan_check` compares a proposed
repayment (amount divided by term, no interest) with that capacity.

## Consent and privacy

- Sharing a profile with banks needs the farmer's **own, separate consent** (`creditConsentAt`). It is not
  covered by the payment and statement consent.
- Without that consent no bank can list or read the profile; the API answers 404.
- Every bank read is audited. Phone numbers and payout details are never part of a profile.
- Inside the app only admins and center managers see the card.

## What is a placeholder

These values are our starting assumptions and must be calibrated with a partner bank and with pilot data:
the weights, the income thresholds (TZS 40,000 and 400,000), the 30% deduction share, the band cut-offs and
the minimum history. They live in one object, `DEFAULT_CONFIG` in `src/lib/scoring/core.ts`.

## Fairness

The score uses delivery behaviour only. Gender, age, location and ethnicity are not inputs and must not be
added. Watch for farmers who are penalised for reasons outside their control (a drought month, a road closed
by rain) and review the thresholds when the pilot data arrives.

## After the pilot

When loans made through the platform have repayment outcomes (paid on time or not), train a model on those
outcomes, validate it forward in time (not with random splits), keep the scorecard as the explanation layer,
and compare both before anything is used for lending decisions.
