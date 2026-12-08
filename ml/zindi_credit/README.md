# Credit-default pipeline on the Zindi African Credit Scoring data

Purpose: learn, on **real African loan data with real repayment outcomes**, how to build and test a
credit-risk model properly (feature engineering without leakage, time-based validation,
explanations). This is a methodology and benchmark exercise. **It is not the model used to score
farmers.** Farmers are scored by the transparent scorecard (see `docs/SCORING.md`) until the pilot
produces our own repayment data.

## Data and licence

Download `Train.csv` yourself from the competition page (Zindi account and acceptance of the
competition rules required). Zindi data is either open (CC BY-SA 4.0) or owned by Zindi and the
host and not to be redistributed, depending on the competition: read the rules page of this
competition before using it. **Do not commit the data** (`.gitignore` blocks `*.csv` and `*.zip`)
and do not upload it to third-party tools. Only aggregate metrics are kept here.

## Run

```bash
pip install -r requirements.txt
python train.py --data /path/to/folder/with/Train.csv     # writes reports/metrics.json
python -m pytest .                                        # leakage tests (no data needed)
```

## What the data looks like

68,654 loans, 6,540 customers, all Kenya (the test file adds Ghana, which has no labels here),
Oct 2021 to Nov 2024, **1.8% defaults**. Most loans are 7-day loans. One batch from July to
November 2022 holds about 92% of the loans at a default rate near 1%; before and after it, default
rates are 5% to 20%. A model that learns the calendar learns that batch, not credit risk.

## Results (time-based test: loans from 1 May 2024, 2,833 loans, 243 defaults)

| Feature set | ROC-AUC (95% CI) | PR-AUC | Customer-grouped CV AUC |
|---|---|---|---|
| A. All columns, including suspected leakage | 0.938 (0.92 to 0.95) | 0.69 | 0.996 |
| B. Only what is known at origination | 0.607 (0.57 to 0.64) | 0.12 | 0.872 |
| C. B without calendar features | 0.603 (0.56 to 0.64) | 0.12 | 0.856 |
| D. Loan terms only, no customer history | 0.495 (0.46 to 0.53) | 0.09 | 0.794 |
| C with logistic regression | 0.631 | 0.13 | n/a |

Full numbers: `reports/metrics.json`.

## What we learned

1. **Suspected leakage.** `Total_Amount_to_Repay` and `Lender_portion_to_be_repaid` look like they are
   recorded after the outcome: defaulters show a median "interest" of 22% on short loans against
   0.8% for repaid loans. Using them lifts AUC from 0.60 to 0.94. This is an inference from the
   data, not a confirmed fact; check with the competition discussion or the data owner.
2. **Random or customer-grouped validation flatters the model** (0.86 to 0.99). Validating forward in
   time gives 0.60. Always report the forward-in-time number.
3. **Customer history helps** (0.50 without it, 0.60 with it) and loan terms alone do not transfer
   across time. This is the argument for our approach: a dairy platform records every delivery, so
   behaviour features (regularity, stability, tenure) can exist from day one.
4. The honest ceiling here is a weak model. That is why farmers get an explainable scorecard first,
   and why the pilot must record repayment outcomes before any ML model is trusted with lending.

## Files

- `features.py`: features per loan; history uses only outcomes whose due date has passed.
- `train.py`: time-based and grouped validation, feature-set comparison, SHAP.
- `test_features.py`: proves history features cannot see the future.
