"""SHAP explanations for the saved IBM Telco Gradient Boosting pipeline.

Explanations are calculated on demand in raw model-score (log-odds) space.
The configured JSON metadata is generated offline and contains only model and
feature-schema details; no customer requests or SHAP payloads are persisted.
"""

from __future__ import annotations

import hashlib
import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Mapping

import numpy as np
from sklearn.ensemble import GradientBoostingClassifier

from .predict import load_model

METADATA_VERSION = 1
OUTPUT_SCALE = "raw_log_odds"
TOP_POSITIVE = 3
TOP_NEGATIVE = 3


class ExplanationUnavailableError(RuntimeError):
    """Raised when trusted explanation metadata or compatible SHAP is absent."""


def _sha256(path: Path) -> str:
    """Hash the trusted saved model so metadata cannot silently drift from it."""
    digest = hashlib.sha256()
    with path.open("rb") as model_file:
        for block in iter(lambda: model_file.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _pipeline_schema(artifact: dict[str, Any]) -> tuple[list[str], list[str]]:
    """Return transformed names and original field name for each encoded column."""
    pipeline = artifact.get("model")
    if getattr(pipeline, "steps", None) is None:
        raise ExplanationUnavailableError("The saved model is not a supported pipeline.")
    preprocessor = pipeline.named_steps.get("preprocessor")
    estimator = pipeline.named_steps.get("model")
    if preprocessor is None or not isinstance(estimator, GradientBoostingClassifier):
        raise ExplanationUnavailableError("The saved pipeline is not the supported Gradient Boosting model.")

    try:
        transformed_names = [str(name) for name in preprocessor.get_feature_names_out()]
        original_fields: list[str | None] = [None] * len(transformed_names)
        numeric_columns = list(preprocessor.transformers_[0][2])
        numeric_slice = preprocessor.output_indices_["numeric"]
        for offset, field in enumerate(numeric_columns):
            original_fields[numeric_slice.start + offset] = str(field)

        categorical_columns = list(preprocessor.transformers_[1][2])
        categorical_pipe = preprocessor.named_transformers_["categorical"]
        encoder = categorical_pipe.named_steps["onehot"]
        cursor = preprocessor.output_indices_["categorical"].start
        for field, categories in zip(categorical_columns, encoder.categories_):
            for _category in categories:
                original_fields[cursor] = str(field)
                cursor += 1
    except (AttributeError, IndexError, KeyError, TypeError, ValueError) as exc:
        raise ExplanationUnavailableError("The saved preprocessing schema is incompatible.") from exc

    if len(transformed_names) != len(original_fields) or any(field is None for field in original_fields):
        raise ExplanationUnavailableError("The transformed feature mapping is incomplete.")
    if len(transformed_names) != int(estimator.n_features_in_):
        raise ExplanationUnavailableError("The model and preprocessing feature dimensions do not match.")
    return transformed_names, [str(field) for field in original_fields]


def build_explanation_metadata(model_path: str | Path, output_path: str | Path) -> dict[str, Any]:
    """Create JSON-only compatibility metadata from an existing model artifact.

    This command does not retrain the model. The tree-path background is the
    training population recorded inside the fitted trees, so no customer rows
    or separate background dataset need to be written to disk.
    """
    model_file = Path(model_path).expanduser().resolve()
    try:
        artifact = load_model(model_file)
        transformed_names, original_fields = _pipeline_schema(artifact)
        import shap

        estimator = artifact["model"].named_steps["model"]
        explainer = shap.TreeExplainer(
            estimator,
            feature_perturbation="tree_path_dependent",
            model_output="raw",
        )
        baseline_array = np.asarray(explainer.expected_value, dtype=float).reshape(-1)
        if baseline_array.size != 1 or not np.isfinite(baseline_array[0]):
            raise ExplanationUnavailableError("The model produced an unsupported SHAP baseline.")
    except ExplanationUnavailableError:
        raise
    except Exception as exc:
        raise ExplanationUnavailableError("SHAP could not inspect the saved model.") from exc

    metadata = {
        "metadata_version": METADATA_VERSION,
        "model_sha256": _sha256(model_file),
        "method": "Tree SHAP",
        "feature_perturbation": "tree_path_dependent",
        "model_output": "raw",
        "output_scale": OUTPUT_SCALE,
        "baseline_value": float(baseline_array[0]),
        "transformed_features": transformed_names,
        "transformed_to_original_field": original_fields,
        "original_feature_fields": list(artifact["feature_columns"]),
        "shap_version": shap.__version__,
        "note": "Contributions describe this model output; they are not causal effects or merchant insights.",
    }
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


@lru_cache(maxsize=4)
def _load_explainer(model_path: str, metadata_path: str) -> tuple[dict[str, Any], dict[str, Any], Any]:
    """Load and cache the trusted model, validated JSON metadata, and TreeExplainer."""
    model_file = Path(model_path)
    metadata_file = Path(metadata_path)
    if not metadata_file.is_file():
        raise ExplanationUnavailableError("SHAP explanation metadata is missing.")
    try:
        artifact = load_model(model_file)
        metadata = json.loads(metadata_file.read_text(encoding="utf-8"))
        if not isinstance(metadata, dict) or metadata.get("metadata_version") != METADATA_VERSION:
            raise ExplanationUnavailableError("SHAP explanation metadata version is unsupported.")
        transformed_names, original_fields = _pipeline_schema(artifact)
        if metadata.get("model_sha256") != _sha256(model_file):
            raise ExplanationUnavailableError("SHAP metadata does not match the configured model.")
        if metadata.get("transformed_features") != transformed_names:
            raise ExplanationUnavailableError("SHAP transformed feature names do not match the model.")
        if metadata.get("transformed_to_original_field") != original_fields:
            raise ExplanationUnavailableError("SHAP original feature mapping does not match the model.")
        if metadata.get("original_feature_fields") != list(artifact["feature_columns"]):
            raise ExplanationUnavailableError("SHAP input fields do not match the model.")
        if metadata.get("output_scale") != OUTPUT_SCALE or metadata.get("model_output") != "raw":
            raise ExplanationUnavailableError("SHAP output scale metadata is unsupported.")

        import shap

        estimator = artifact["model"].named_steps["model"]
        explainer = shap.TreeExplainer(
            estimator,
            feature_perturbation="tree_path_dependent",
            model_output="raw",
        )
        baseline = float(np.asarray(explainer.expected_value, dtype=float).reshape(-1)[0])
        if not np.isclose(baseline, float(metadata["baseline_value"]), rtol=0, atol=1e-10):
            raise ExplanationUnavailableError("SHAP baseline metadata does not match the model.")
        return artifact, metadata, explainer
    except ExplanationUnavailableError:
        raise
    except Exception as exc:
        raise ExplanationUnavailableError("SHAP components could not be loaded safely.") from exc


def clear_explanation_cache() -> None:
    """Clear cached explainers in tests and after a controlled model rollout."""
    _load_explainer.cache_clear()


def _one_row_values(explainer: Any, transformed: Any) -> np.ndarray:
    """Return a dense one-row SHAP vector across supported SHAP return shapes."""
    if hasattr(transformed, "toarray"):
        transformed = transformed.toarray()
    values = explainer.shap_values(transformed, check_additivity=True)
    array = np.asarray(values, dtype=float)
    if array.ndim == 3 and array.shape[0] == 1 and array.shape[-1] == 1:
        array = array[:, :, 0]
    if array.ndim != 2 or array.shape[0] != 1:
        raise ExplanationUnavailableError("SHAP returned an unsupported output shape.")
    return array[0]


def explain_customer(
    customer: Mapping[str, Any],
    model_path: str | Path,
    metadata_path: str | Path,
) -> dict[str, Any]:
    """Explain a Telco prediction and return only the largest field contributions.

    One-hot encoded category contributions are summed back into their original
    IBM field. Positive values increase the raw churn log-odds score; negative
    values decrease it. Summed contributions plus the baseline equal the model
    decision score, while the API's probability is a sigmoid transform of that
    score. This association is not a causal claim.
    """
    if not isinstance(customer, Mapping) or not customer:
        raise ValueError("customer must be a non-empty mapping of IBM Telco feature names to values.")
    resolved_model = str(Path(model_path).expanduser().resolve())
    resolved_metadata = str(Path(metadata_path).expanduser().resolve())
    artifact, metadata, explainer = _load_explainer(resolved_model, resolved_metadata)
    columns = artifact["feature_columns"]
    unexpected = sorted(set(customer) - set(columns))
    if unexpected:
        raise ValueError(f"Unexpected feature(s): {', '.join(unexpected)}. Merchant fields are not model inputs.")

    import pandas as pd

    row = pd.DataFrame([{column: customer.get(column, None) for column in columns}], columns=columns)
    pipeline = artifact["model"]
    transformed = pipeline.named_steps["preprocessor"].transform(row)
    if hasattr(transformed, "toarray"):
        transformed = transformed.toarray()
    values = _one_row_values(explainer, transformed)
    grouped: dict[str, float] = {field: 0.0 for field in metadata["original_feature_fields"]}
    for original_field, contribution in zip(metadata["transformed_to_original_field"], values):
        grouped[original_field] += float(contribution)

    baseline = float(metadata["baseline_value"])
    predicted_value = float(pipeline.named_steps["model"].decision_function(transformed)[0])
    all_contributions = sorted(grouped.items(), key=lambda item: abs(item[1]), reverse=True)
    # Keep up to three fields on either side, so a large effect in one direction
    # cannot hide all countervailing factors.
    positive = sorted((item for item in all_contributions if item[1] > 0), key=lambda item: item[1], reverse=True)[:TOP_POSITIVE]
    negative = sorted((item for item in all_contributions if item[1] < 0), key=lambda item: item[1])[:TOP_NEGATIVE]
    selected = positive + negative
    selected_names = {name for name, _value in selected}
    remaining = sum(value for name, value in all_contributions if name not in selected_names)
    explanation = {
        "available": True,
        "method": metadata["method"],
        "output_scale": OUTPUT_SCALE,
        "baseline_value": baseline,
        "model_score": predicted_value,
        "contributions": [
            {
                "feature": name,
                "direction": "toward_churn" if value > 0 else "away_from_churn",
                "value": float(value),
            }
            for name, value in selected
        ],
        "remaining_contribution": float(remaining),
        "remaining_feature_count": len(grouped) - len(selected),
        "caveat": "SHAP shows how fields contributed to this model score; it does not show causes and is not merchant-specific.",
    }
    if not np.isclose(
        baseline + sum(grouped.values()), predicted_value, rtol=1e-6, atol=1e-6
    ):
        raise ExplanationUnavailableError("SHAP contributions did not add up to the model score.")
    return explanation
