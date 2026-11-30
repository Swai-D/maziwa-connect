"""Run with: python -m pytest ml/zindi_credit  (checks that history features never look into the future)."""
import pandas as pd

import features as F


def _loans():
    rows = [
        # customer 1: loan a (defaulted, due 10 Jan), loan b (disbursed 5 Jan, before a is resolved), loan c (disbursed 20 Jan)
        ("a", 1, "2024-01-01", "2024-01-10", 1000, 1),
        ("b", 1, "2024-01-05", "2024-01-12", 2000, 0),
        ("c", 1, "2024-01-20", "2024-01-27", 3000, 0),
        ("d", 2, "2024-01-03", "2024-01-10", 500, 0),
    ]
    df = pd.DataFrame(rows, columns=["ID", "customer_id", "disbursement_date", "due_date", "Total_Amount", "target"])
    df["disbursement_date"] = pd.to_datetime(df["disbursement_date"])
    df["due_date"] = pd.to_datetime(df["due_date"])
    df["duration"] = (df["due_date"] - df["disbursement_date"]).dt.days
    return df.sort_values(["disbursement_date", "ID"]).reset_index(drop=True)


def test_outcome_known_only_after_due_date():
    df = _loans()
    h = F._history(df, has_target=True).set_index(df["ID"])
    assert h.loc["a", "prior_loans"] == 0
    # loan b starts on 5 Jan, before loan a is due (10 Jan): a's default must not be visible yet
    assert h.loc["b", "prior_resolved"] == 0 and h.loc["b", "prior_defaults"] == 0
    # loan c starts on 20 Jan: a and b are resolved, a defaulted
    assert h.loc["c", "prior_resolved"] == 2 and h.loc["c", "prior_defaults"] == 1
    assert h.loc["c", "prior_default_rate"] == 0.5


def test_customers_do_not_mix():
    df = _loans()
    h = F._history(df, has_target=True).set_index(df["ID"])
    assert h.loc["d", "prior_loans"] == 0
