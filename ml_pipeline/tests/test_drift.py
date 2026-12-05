"""Deterministic tests for aggregate-only Telco input monitoring."""

import json
from pathlib import Path

import pytest
from sklearn.model_selection import train_test_split

from churn_ml.data import load_dataset
from churn_ml.drift import build_drift_reference, create_drift_report

PIPELINE_ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = PIPELINE_ROOT / "data" / "Telco-Customer-Churn.csv"


def test_same_training_partition_has_zero_distribution_drift(tmp_path):
    reference_path = tmp_path / "reference.json"
    reference = build_drift_reference(DATASET_PATH, reference_path)
    features, labels = load_dataset(DATASET_PATH)
    training, _holdout, _train_labels, _holdout_labels = train_test_split(
        features, labels, test_size=0.20, random_state=42, stratify=labels
    )

    report = create_drift_report(reference, training)
    assert report["overall_status"] == "low"
    assert report["comparison_rows"] == reference["reference_rows"]
    assert report["production_conclusion"].startswith("not_assessed")
    assert all(item["score"] == pytest.approx(0, abs=1e-12) for item in report["feature_reports"].values())
    serialized = json.loads(reference_path.read_text(encoding="utf-8"))
    assert "customerID" not in serialized["feature_columns"]
    assert "Churn" not in serialized["feature_columns"]
    assert "counts" in serialized["monitored_numeric_features"]["tenure"]


def test_holdout_report_is_aggregate_and_uses_monitored_field_names(tmp_path):
    reference = build_drift_reference(DATASET_PATH, tmp_path / "reference.json")
    features, labels = load_dataset(DATASET_PATH)
    _training, holdout, _train_labels, _holdout_labels = train_test_split(
        features, labels, test_size=0.20, random_state=42, stratify=labels
    )
    report = create_drift_report(
        reference,
        holdout,
        source_scope="test-only public-data fixture",
    )
    assert report["comparison_rows"] == 1409
    assert set(report["feature_reports"]) == {"tenure", "MonthlyCharges", "TotalCharges", "Contract", "InternetService", "PaymentMethod"}
    assert "customerID" not in json.dumps(report)
    assert "production_conclusion" in report


def test_merchant_and_incomplete_schemas_are_rejected(tmp_path):
    reference = build_drift_reference(DATASET_PATH, tmp_path / "reference.json")
    features, _labels = load_dataset(DATASET_PATH)
    with pytest.raises(ValueError, match="schema"):
        create_drift_report(reference, features.assign(merchantRevenue=100))
    with pytest.raises(ValueError, match="schema"):
        create_drift_report(reference, features.drop(columns=["Contract"]))
    with pytest.raises(ValueError, match="at least 30"):
        create_drift_report(reference, features.iloc[:1])
