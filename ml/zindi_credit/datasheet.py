"""Describe the data files the benchmark used: name, size, SHA-256, rows, columns, date range.

    python datasheet.py --data /path/to/folder --out ../../content/ai/data_sources.json

Aggregates only. The SHA-256 lets anyone confirm they hold the same file we used, without us redistributing it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib

import pandas as pd

FILES = {
    "Train.csv": "Loans with the outcome (target 1 = defaulted). Used to train and test the benchmark.",
    "Test.csv": "Loans without outcomes (competition test set). Not used for our scores.",
    "economic_indicators.csv": "Federal Reserve Bank indicators by country. Not used.",
    "VariableDefinitions.txt": "Zindi's description of each column.",
}


def sha256(p: pathlib.Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    d = pathlib.Path(a.data)
    files = []
    for name, what in FILES.items():
        p = d / name
        if not p.exists():
            continue
        row = {"name": name, "bytes": p.stat().st_size, "sha256": sha256(p), "what": what}
        if name.endswith(".csv"):
            df = pd.read_csv(p)
            row["rows"] = int(len(df))
            row["columns"] = list(df.columns)
            if "disbursement_date" in df:
                dt = pd.to_datetime(df["disbursement_date"])
                row["disbursed_from"], row["disbursed_to"] = str(dt.min().date()), str(dt.max().date())
            if "country_id" in df:
                row["countries"] = {str(k): int(v) for k, v in df["country_id"].value_counts().items()}
            if "customer_id" in df:
                row["customers"] = int(df["customer_id"].nunique())
            if "target" in df:
                row["default_rate"] = round(float(df["target"].mean()), 4)
        files.append(row)
    out = {
        "benchmark": {
            "name": "Zindi African Credit Scoring Challenge",
            "page": "https://zindi.africa/competitions/african-credit-scoring-challenge",
            "data_page": "https://zindi.africa/competitions/african-credit-scoring-challenge/data",
            "rules": "https://zindi.africa/rules",
            "published": "2024-11",
            "files": files,
        }
    }
    pathlib.Path(a.out).write_text(json.dumps(out, indent=2))
    print(json.dumps(out, indent=2)[:1500])


if __name__ == "__main__":
    main()
