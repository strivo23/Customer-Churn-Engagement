"""Prediction helpers that load the fitted model and its preprocessing together."""

from pathlib import Path
from functools import lru_cache
from typing import Any, Mapping

import joblib
import pandas as pd


@lru_cache(maxsize=4)
def _load_model_cached(resolved_path: str) -> dict[str, Any]:
    """Cache trusted artifacts by absolute path for the lifetime of a process."""
    path = Path(resolved_path)
    if not path.is_file():
        raise FileNotFoundError(f"Model artifact does not exist: {path}")
    artifact = joblib.load(path)
    if not isinstance(artifact, dict) or "model" not in artifact or "feature_columns" not in artifact:
        raise ValueError("File is not a supported churn model artifact.")
    return artifact


def load_model(model_path: str | Path) -> dict[str, Any]:
    """Load a trusted artifact once per path; restart workers after replacing it."""
    path = Path(model_path).expanduser().resolve()
    return _load_model_cached(str(path))


def clear_model_cache() -> None:
    """Clear cached artifacts, mainly for tests and controlled model rollouts."""
    _load_model_cached.cache_clear()


def predict_customer(customer: Mapping[str, Any], model_path: str | Path) -> dict[str, Any]:
    """Return the model's churn probability and thresholded class for one row."""
    if not isinstance(customer, Mapping) or not customer:
        raise ValueError("customer must be a non-empty mapping of IBM Telco feature names to values.")
    artifact = load_model(model_path)
    columns = artifact["feature_columns"]
    unexpected = sorted(set(customer) - set(columns))
    if unexpected:
        raise ValueError(f"Unexpected feature(s): {', '.join(unexpected)}. IDs and merchant fields are not model inputs.")

    row = pd.DataFrame([{column: customer.get(column, None) for column in columns}], columns=columns)
    model = artifact["model"]
    churn_index = list(model.classes_).index(1)
    probability = float(model.predict_proba(row)[0, churn_index])
    threshold = float(artifact.get("threshold", 0.5))
    predicted_class = int(probability >= threshold)
    return {
        "churn_probability": probability,
        "predicted_class": predicted_class,
        "predicted_label": "Churn" if predicted_class else "No Churn",
        "threshold": threshold,
        "model": artifact.get("selected_model", "unknown"),
    }
