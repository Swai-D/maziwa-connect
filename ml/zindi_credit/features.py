"""Feature engineering for the Zindi African Credit Scoring data (one row per loan).

Leakage rule: a loan's features may only use information known on its disbursement date. The
outcome of an earlier loan counts as known only once that loan's due date has passed.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

CATEGORICAL = ["loan_type", "lender_id", "New_versus_Repeat"]

# Columns built from Total_Amount_to_Repay / Lender_portion_to_be_repaid. Defaulters show 20-200% "interest"
# on 7-day loans against about 2% for repaid loans, which looks like penalties added after the default.
# They are very likely recorded after the outcome, so they are left out of the honest model.
SUSPECTED_LEAKAGE = ["interest_ratio", "lender_repay_ratio"]
# Calendar features act as cohort labels (one July-Nov 2022 batch holds 92% of loans at a 1% default rate).
CALENDAR = ["dow", "day_of_month", "month"]
DATE_COLS = ["disbursement_date", "due_date"]


def load(path: str) -> pd.DataFrame:
    df = pd.read_csv(path)
    for c in DATE_COLS:
        df[c] = pd.to_datetime(df[c])
    return df.sort_values(["disbursement_date", "ID"]).reset_index(drop=True)


def _history(df: pd.DataFrame, has_target: bool) -> pd.DataFrame:
    """Per-customer history up to each loan's disbursement date."""
    n = len(df)
    prior_loans = np.zeros(n)
    prior_resolved = np.zeros(n)
    prior_defaults = np.zeros(n)
    days_since_prev = np.full(n, np.nan)
    prior_avg_amount = np.full(n, np.nan)
    prior_avg_duration = np.full(n, np.nan)

    disb = df["disbursement_date"].to_numpy("datetime64[D]").astype("int64")
    due = df["due_date"].to_numpy("datetime64[D]").astype("int64")
    amount = df["Total_Amount"].to_numpy(float)
    duration = df["duration"].to_numpy(float)
    target = df["target"].to_numpy(float) if has_target else None

    for _, idx in df.groupby("customer_id").indices.items():
        idx = np.sort(idx)  # df is already ordered by disbursement date
        for k, i in enumerate(idx):
            if k == 0:
                continue
            prev = idx[:k]
            prior_loans[i] = k
            days_since_prev[i] = disb[i] - disb[prev].max()
            prior_avg_amount[i] = amount[prev].mean()
            prior_avg_duration[i] = duration[prev].mean()
            resolved = prev[due[prev] < disb[i]]
            prior_resolved[i] = len(resolved)
            if has_target and len(resolved):
                prior_defaults[i] = target[resolved].sum()

    out = pd.DataFrame(
        {
            "prior_loans": prior_loans,
            "prior_resolved": prior_resolved,
            "days_since_prev": days_since_prev,
            "prior_avg_amount": prior_avg_amount,
            "prior_avg_duration": prior_avg_duration,
        },
        index=df.index,
    )
    if has_target:
        out["prior_defaults"] = prior_defaults
        out["prior_default_rate"] = np.where(prior_resolved > 0, prior_defaults / np.maximum(prior_resolved, 1), np.nan)
    return out


def build(df: pd.DataFrame, has_target: bool = True) -> pd.DataFrame:
    x = pd.DataFrame(index=df.index)
    total = df["Total_Amount"].clip(lower=1)
    x["log_amount"] = np.log1p(df["Total_Amount"].clip(lower=0))
    x["interest_ratio"] = (df["Total_Amount_to_Repay"] - df["Total_Amount"]) / total
    x["duration"] = df["duration"]
    x["lender_funded_share"] = df["Lender_portion_Funded"]
    x["funded_ratio"] = df["Amount_Funded_By_Lender"] / total
    x["lender_repay_ratio"] = df["Lender_portion_to_be_repaid"] / df["Amount_Funded_By_Lender"].clip(lower=1)
    x["dow"] = df["disbursement_date"].dt.dayofweek
    x["day_of_month"] = df["disbursement_date"].dt.day
    x["month"] = df["disbursement_date"].dt.month
    for c in CATEGORICAL:
        x[c] = df[c].astype("category")

    hist = _history(df, has_target)
    x = pd.concat([x, hist], axis=1)
    x["amount_vs_prior"] = df["Total_Amount"] / x["prior_avg_amount"]
    return x
