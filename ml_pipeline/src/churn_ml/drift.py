"""Small, aggregate-only data-drift monitor for selected IBM Telco inputs.

This module compares input distributions. It does not score churn, retain raw
rows, retrain models, or claim that drift has occurred in production.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from .data import load_dataset

RANDOM_STATE = 42
NUMERIC_FEATURES = ("tenure", "MonthlyCharges", "TotalCharges")
CATEGORICAL_FEATURES = ("Contract", "InternetService", "PaymentMethod")
WARNING_THRESHOLD = 0.10
HIGH_THRESHOLD = 0.25
SMOOTHING = 1e-6
MINIMUM_COMPARISON_ROWS = 30
MISSING_LABEL = "<MISSING>"
OTHER_LABEL = "<OTHER>"


def _status(score: float) -> str:
    """Map an aggregate drift score to documented heuristic bands."""
    if score >= HIGH_THRESHOLD:
        return "high"
    if score >= WARNING_THRESHOLD:
        return "warning"
    return "low"


def _source_features(frame: pd.DataFrame, expected: list[str]) -> pd.DataFrame:
    """Validate profile columns and drop IDs/target so they cannot be reported."""
    safe = frame.drop(columns=["customerID", "Churn"], errors="ignore").copy()
    if safe.columns.duplicated().any():
        raise ValueError("Input feature names must be unique.")
    unexpected = sorted(set(safe.columns) - set(expected))
    missing = sorted(set(expected) - set(safe.columns))
    if unexpected or missing:
        raise ValueError(f"Input fields do not match the IBM Telco schema (missing={missing}, unexpected={unexpected}).")
    return safe.loc[:, expected]


def _quantile_edges(values: pd.Series) -> list[float | None]:
    """Build reproducible quintile bins; null endpoints mean negative/positive infinity."""
    numeric = pd.to_numeric(values, errors="coerce")
    finite = numeric[np.isfinite(numeric)].to_numpy(dtype=float)
    if finite.size == 0:
        return [None, None]
    quantiles = np.quantile(finite, [0.0, 0.2, 0.4, 0.6, 0.8, 1.0])
    interior = sorted(set(float(value) for value in quantiles[1:-1]))
    return [None, *interior, None]


def _edges_for_histogram(serialized_edges: list[float | None]) -> np.ndarray:
    """Convert JSON null outer bounds into histogram infinities."""
    edges = list(serialized_edges)
    edges[0] = -np.inf
    edges[-1] = np.inf
    return np.asarray(edges, dtype=float)


def _numeric_counts(values: pd.Series, serialized_edges: list[float | None]) -> list[int]:
    numeric = pd.to_numeric(values, errors="coerce")
    finite_mask = np.isfinite(numeric.to_numpy(dtype=float, na_value=np.nan))
    finite_values = numeric.to_numpy(dtype=float, na_value=np.nan)[finite_mask]
    counts, _ = np.histogram(finite_values, bins=_edges_for_histogram(serialized_edges))
    missing = int((~finite_mask).sum())
    return [int(value) for value in counts] + [missing]


def _categorical_counts(values: pd.Series, categories: list[str]) -> list[int]:
    allowed = set(categories) - {MISSING_LABEL, OTHER_LABEL}
    normalized = values.astype("string").str.strip().fillna(MISSING_LABEL).astype(str)
    normalized = normalized.map(lambda value: value if value == MISSING_LABEL or value in allowed else OTHER_LABEL)
    counts = normalized.value_counts()
    return [int(counts.get(category, 0)) for category in categories]


def _json_write(payload: dict[str, Any], destination: Path) -> dict[str, Any]:
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(payload, indent=2, allow_nan=False), encoding="utf-8")
    return payload


def build_drift_reference(dataset_path: str | Path, output_path: str | Path) -> dict[str, Any]:
    """Build an aggregate reference from Phase 1's training partition only.

    `customerID` and `Churn` are removed by `load_dataset`; only quantile
    boundaries and category counts are persisted, never row-level data.
    """
    features, labels = load_dataset(dataset_path)
    train_features, _unused, _train_labels, _unused_labels = train_test_split(
        features,
        labels,
        test_size=0.20,
        random_state=RANDOM_STATE,
        stratify=labels,
    )
    reference: dict[str, Any] = {
        "schema_version": 1,
        "dataset": "IBM Telco Customer Churn sample",
        "split": "Stratified 80:20 training partition, random_state=42",
        "reference_rows": int(len(train_features)),
        "feature_columns": list(train_features.columns),
        "monitored_numeric_features": {},
        "monitored_categorical_features": {},
        "thresholds": {
            "warning": WARNING_THRESHOLD,
            "high": HIGH_THRESHOLD,
            "numeric_metric": "Population Stability Index (PSI)",
            "categorical_metric": "Total Variation Distance (TVD)",
        },
        "limitations": [
            "Threshold bands are heuristic alerts and are not calibrated against business outcomes.",
            "This reference describes one public IBM telecom sample, not a merchant population.",
            "Drift measures input distribution change; it does not prove model quality loss or causal change.",
            f"Batches smaller than {MINIMUM_COMPARISON_ROWS} rows are not reported; aggregate files should still be access-controlled.",
        ],
    }
    for feature in NUMERIC_FEATURES:
        edges = _quantile_edges(train_features[feature])
        reference["monitored_numeric_features"][feature] = {
            "bin_edges": edges,
            "bin_labels": [
                f"bin_{index + 1}" for index in range(len(edges) - 1)
            ] + [MISSING_LABEL],
            "counts": _numeric_counts(train_features[feature], edges),
        }
    for feature in CATEGORICAL_FEATURES:
        observed = sorted(
            train_features[feature].astype("string").str.strip().dropna().astype(str).unique().tolist()
        )
        categories = observed + [MISSING_LABEL, OTHER_LABEL]
        reference["monitored_categorical_features"][feature] = {
            "categories": categories,
            "counts": _categorical_counts(train_features[feature], categories),
        }
    return _json_write(reference, Path(output_path))


def _smoothed_shares(counts: list[int]) -> np.ndarray:
    values = np.asarray(counts, dtype=float) + SMOOTHING
    return values / values.sum()


def _psi(reference_counts: list[int], current_counts: list[int]) -> float:
    reference_share = _smoothed_shares(reference_counts)
    current_share = _smoothed_shares(current_counts)
    return float(np.sum((current_share - reference_share) * np.log(current_share / reference_share)))


def _tvd(reference_counts: list[int], current_counts: list[int]) -> float:
    return float(0.5 * np.abs(_smoothed_shares(current_counts) - _smoothed_shares(reference_counts)).sum())


def create_drift_report(
    reference: dict[str, Any],
    current_frame: pd.DataFrame,
    *,
    source_scope: str = "provided comparison sample; not production evidence",
) -> dict[str, Any]:
    """Compare a feature-only batch with aggregate reference distributions."""
    if not isinstance(current_frame, pd.DataFrame) or len(current_frame) < MINIMUM_COMPARISON_ROWS:
        raise ValueError(f"The current comparison batch must contain at least {MINIMUM_COMPARISON_ROWS} rows.")
    if reference.get("schema_version") != 1:
        raise ValueError("Unsupported drift reference schema version.")
    expected_columns = list(reference.get("feature_columns", []))
    all_reference_fields = list(reference["monitored_numeric_features"]) + list(reference["monitored_categorical_features"])
    safe = _source_features(current_frame, expected_columns)

    feature_reports: dict[str, Any] = {}
    for feature, item in reference["monitored_numeric_features"].items():
        counts = _numeric_counts(safe[feature], item["bin_edges"])
        score = _psi(item["counts"], counts)
        feature_reports[feature] = {
            "type": "numeric",
            "metric": "psi",
            "score": score,
            "status": _status(score),
            "reference_counts": item["counts"],
            "current_counts": counts,
            "bin_labels": item["bin_labels"],
        }
    for feature, item in reference["monitored_categorical_features"].items():
        counts = _categorical_counts(safe[feature], item["categories"])
        score = _tvd(item["counts"], counts)
        feature_reports[feature] = {
            "type": "categorical",
            "metric": "total_variation_distance",
            "score": score,
            "status": _status(score),
            "reference_counts": item["counts"],
            "current_counts": counts,
            "categories": item["categories"],
        }
    statuses = [item["status"] for item in feature_reports.values()]
    overall = "high" if "high" in statuses else "warning" if "warning" in statuses else "low"
    return {
        "report_version": 1,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source_scope": source_scope,
        "production_conclusion": "not_assessed; no production evidence was supplied",
        "reference_rows": int(reference["reference_rows"]),
        "comparison_rows": int(len(safe)),
        "thresholds": reference["thresholds"],
        "overall_status": overall,
        "feature_reports": feature_reports,
        "limitations": reference["limitations"],
    }


def monitor_csv(reference_path: str | Path, current_csv: str | Path, output_path: str | Path) -> dict[str, Any]:
    """Read aggregate reference and a caller-authorized CSV, then save only summary counts."""
    reference = json.loads(Path(reference_path).read_text(encoding="utf-8"))
    current = pd.read_csv(current_csv)
    report = create_drift_report(reference, current)
    return _json_write(report, Path(output_path))
