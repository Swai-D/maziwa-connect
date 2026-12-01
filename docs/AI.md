# AI in Maziwa Connect

Where each number comes from, and how it is tested. The in-app page is **AI and models** (`/models`).

| What | Type | Data | How it is checked |
|---|---|---|---|
| Credit-readiness score | Transparent rules (`src/lib/scoring/core.ts`) | Deliveries | Settings shown on the page; calibrate with a bank |
| Insurance eligibility | Transparent rules (`src/lib/insurance/core.ts`) | Herd, deliveries, consent | Reason for every "no" |
| Milk forecast | Recency-weighted average (`src/lib/ai/milk.ts`) | Deliveries | Rolling backtest against "same as last week", live on the shop's own data |
| Early warning | Last 7 days vs the farmer's own previous 4 weeks | Deliveries | Simulation (no real labels yet) |
| Credit benchmark | LightGBM on Zindi loans (`ml/zindi_credit`) | External loans | Forward-in-time test; honest AUC about 0.60 |

## Rules for any new model

1. Test forward in time, never on shuffled rows.
2. Beat a simple baseline on the shop's own data, or do not ship it.
3. Remove anything recorded after the outcome (leakage).
4. Show the result on the AI page, computed, not typed.
5. Never use gender, age, location or ethnicity.

## Waiting for real outcomes

Repayment model: needs loans made through the platform with paid/late outcomes. Insurance risk model: needs claims from a partner insurer. Until then these stay rules.

## Warning texts

On the AI page an admin saves up to 5 alert phone numbers (stored encrypted in settings; only the count goes in the audit log). An admin or center manager presses **Send warning text now**: each number gets one text with the three biggest drops. The text reference is `milkwarn:<date>:<phone>`, so pressing twice on a day never double-sends. It is a manual button for now; a daily scheduler calling the same action is the next step.

## Playground

`/models` has a playground: sliders for the forecast memory and warning thresholds (run in the browser on the shop's own data, or on a simulated shop when the shop has too little history), for the scorecard weights and band cut-offs (re-scores the shop's farmers on the server with `runScoreExperiment`, nothing saved), and for the share of loans to flag on the benchmark. Each result is shown next to the standard settings. Scorecard inputs are range-checked on the server and weights are scaled to 100.
