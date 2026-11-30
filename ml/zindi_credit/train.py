"""Train and evaluate credit-default models on the Zindi African Credit Scoring data.

    python train.py --data /path/to/folder/with/Train.csv

Validation is time-based: train on loans that were fully resolved before the cut-off date, test on
loans disbursed after it. A customer-grouped cross-validation is also reported. Only aggregate
metrics are written (reports/metrics.json); no row-level data leaves the data folder.
"""
from __future__ import annotations

import argparse
import json
import pathlib

import lightgbm as lgb
import numpy as np
import pandas as pd
import shap
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score, roc_curve
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

import features as F

SEED = 42


def ks(y, p) -> float:
    fpr, tpr, _ = roc_curve(y, p)
    return float(np.max(tpr - fpr))


def top_decile_capture(y, p) -> float:
    """Share of all defaults found in the riskiest 10% of loans."""
    n = max(1, len(y) // 10)
    order = np.argsort(-np.asarray(p))[:n]
    return float(np.asarray(y)[order].sum() / max(1, np.sum(y)))


def metrics(y, p) -> dict:
    return {
        "n": int(len(y)),
        "default_rate": round(float(np.mean(y)), 4),
        "roc_auc": round(float(roc_auc_score(y, p)), 4),
        "pr_auc": round(float(average_precision_score(y, p)), 4),
        "ks": round(ks(y, p), 4),
        "top_decile_capture": round(top_decile_capture(y, p), 4),
        "brier": round(float(brier_score_loss(y, p)), 5),
    }


def lgbm() -> lgb.LGBMClassifier:
    return lgb.LGBMClassifier(
        n_estimators=400, learning_rate=0.03, num_leaves=31, min_child_samples=40,
        subsample=0.8, subsample_freq=1, colsample_bytree=0.8, reg_lambda=2.0,
        random_state=SEED, verbose=-1,
    )


def logistic(x: pd.DataFrame) -> Pipeline:
    cat = F.CATEGORICAL
    num = [c for c in x.columns if c not in cat]
    pre = ColumnTransformer(
        [
            ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num),
            ("cat", OneHotEncoder(handle_unknown="ignore", min_frequency=20), cat),
        ]
    )
    return Pipeline([("pre", pre), ("lr", LogisticRegression(max_iter=2000, class_weight="balanced"))])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="folder that contains Train.csv")
    ap.add_argument("--cutoff", default="2024-05-01", help="loans disbursed on/after this date are the test set")
    ap.add_argument("--out", default="reports")
    a = ap.parse_args()

    df = F.load(str(pathlib.Path(a.data) / "Train.csv"))
    x = F.build(df, has_target=True)
    y = df["target"].to_numpy()
    cut = pd.Timestamp(a.cutoff)

    train = (df["due_date"] < cut).to_numpy()  # outcome fully known before the cut-off
    test = (df["disbursement_date"] >= cut).to_numpy()
    print(f"time split: train {train.sum()} loans, test {test.sum()} loans (default rate {y[test].mean():.3%})")

    report: dict = {"cutoff": a.cutoff, "n_loans": int(len(df)), "n_defaults": int(y.sum()), "time_split": {}, "grouped_cv": {}}
    report["time_split"]["test_defaults"] = int(y[test].sum())

    hist = ["prior_loans", "prior_resolved", "days_since_prev", "prior_avg_amount", "prior_avg_duration",
            "prior_defaults", "prior_default_rate", "amount_vs_prior"]
    sets = {
        "A_all_columns_incl_suspected_leakage": list(x.columns),
        "B_origination_only": [c for c in x.columns if c not in F.SUSPECTED_LEAKAGE],
        "C_origination_no_calendar": [c for c in x.columns if c not in F.SUSPECTED_LEAKAGE + F.CALENDAR],
        "D_loan_terms_only_no_history": [c for c in x.columns if c not in F.SUSPECTED_LEAKAGE + F.CALENDAR + hist],
    }

    rng = np.random.default_rng(SEED)

    def auc_ci(yt, p, n=300):
        yt = np.asarray(yt)
        vals = []
        for _ in range(n):
            i = rng.integers(0, len(yt), len(yt))
            if yt[i].min() != yt[i].max():
                vals.append(roc_auc_score(yt[i], p[i]))
        return [round(float(np.percentile(vals, 2.5)), 3), round(float(np.percentile(vals, 97.5)), 3)]

    models = {}
    for name, cols in sets.items():
        gb = lgbm().fit(x.loc[train, cols], y[train])
        p = gb.predict_proba(x.loc[test, cols])[:, 1]
        m = metrics(y[test], p)
        m["roc_auc_95ci"] = auc_ci(y[test], p)
        report["time_split"][name] = m
        models[name] = (gb, cols)
        oof = np.zeros(len(df))
        for tr_i, va_i in GroupKFold(n_splits=5).split(x, y, groups=df["customer_id"]):
            oof[va_i] = lgbm().fit(x.iloc[tr_i][cols], y[tr_i]).predict_proba(x.iloc[va_i][cols])[:, 1]
        report["grouped_cv"][name] = metrics(y, oof)

    lr_cols = sets["C_origination_no_calendar"]
    lr = logistic(x[lr_cols]).fit(x.loc[train, lr_cols], y[train])
    report["time_split"]["C_logistic_baseline"] = metrics(y[test], lr.predict_proba(x.loc[test, lr_cols])[:, 1])

    gb, cols = models["C_origination_no_calendar"]
    sample = x.loc[test, cols].sample(min(2000, int(test.sum())), random_state=SEED)
    sv = shap.TreeExplainer(gb).shap_values(sample)
    sv = sv[1] if isinstance(sv, list) else sv
    imp = pd.Series(np.abs(sv).mean(axis=0), index=cols).sort_values(ascending=False)
    report["top_features_C_mean_abs_shap"] = {k: round(float(v), 4) for k, v in imp.head(10).items()}

    out = pathlib.Path(a.out)
    out.mkdir(exist_ok=True)
    (out / "metrics.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
