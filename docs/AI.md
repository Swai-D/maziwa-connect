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

## Data sources

The AI page lists, for every model, the data it reads and what it never uses. The credit benchmark's files are listed with size, row count and SHA-256 (`content/ai/data_sources.json`, produced by `ml/zindi_credit/datasheet.py`). The Zindi files are **not** kept in this repository or app, because the competition rules limit redistribution; the page links to the competition's data page and the checksum proves a downloaded file is the same one.
