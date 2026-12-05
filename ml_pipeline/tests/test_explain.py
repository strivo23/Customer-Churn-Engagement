"""Checks grouped SHAP math and validation for the saved serving pipeline."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

from churn_ml.explain import (
    ExplanationUnavailableError,
    build_explanation_metadata,
    clear_explanation_cache,
    explain_customer,
)

PIPELINE_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = PIPELINE_ROOT / "artifacts" / "churn_model.joblib"
METADATA_PATH = PIPELINE_ROOT / "artifacts" / "shap_explainer.json"
CUSTOMER = {
    "gender": "Female",
    "SeniorCitizen": 0,
    "Partner": "Yes",
    "Dependents": "No",
    "tenure": 12,
    "PhoneService": "Yes",
    "MultipleLines": "No",
    "InternetService": "DSL",
    "OnlineSecurity": "No",
    "OnlineBackup": "Yes",
    "DeviceProtection": "No",
    "TechSupport": "No",
    "StreamingTV": "No",
    "StreamingMovies": "No",
    "Contract": "Month-to-month",
    "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check",
    "MonthlyCharges": 29.85,
    "TotalCharges": 358.2,
}


@pytest.fixture(autouse=True)
def clear_cache():
    clear_explanation_cache()
    yield
    clear_explanation_cache()


def test_grouped_contributions_add_to_model_score_and_use_original_fields():
    explanation = explain_customer(CUSTOMER, MODEL_PATH, METADATA_PATH)

    assert explanation["available"] is True
    assert explanation["output_scale"] == "raw_log_odds"
    assert (
        explanation["baseline_value"]
        + sum(item["value"] for item in explanation["contributions"])
        + explanation["remaining_contribution"]
    ) == pytest.approx(explanation["model_score"], abs=1e-6)
    assert len(explanation["contributions"]) <= 6
    assert {item["feature"] for item in explanation["contributions"]} <= set(CUSTOMER)
    assert all(item["direction"] in {"toward_churn", "away_from_churn"} for item in explanation["contributions"])
    assert not any("__" in item["feature"] for item in explanation["contributions"])


def test_merchant_fields_are_not_explanation_inputs():
    with pytest.raises(ValueError, match="Unexpected feature"):
        explain_customer({**CUSTOMER, "merchantRevenue": 2000}, MODEL_PATH, METADATA_PATH)


def test_incompatible_feature_map_metadata_is_rejected():
    metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
    metadata["transformed_to_original_field"][0] = "merchantRevenue"
    with TemporaryDirectory() as temp_dir:
        bad_metadata = Path(temp_dir) / "incompatible.json"
        bad_metadata.write_text(json.dumps(metadata), encoding="utf-8")
        with pytest.raises(ExplanationUnavailableError):
            explain_customer(CUSTOMER, MODEL_PATH, bad_metadata)


def test_metadata_is_derived_from_saved_model_without_retraining():
    with TemporaryDirectory() as temp_dir:
        generated = build_explanation_metadata(MODEL_PATH, Path(temp_dir) / "metadata.json")
        assert generated["model_sha256"] == json.loads(METADATA_PATH.read_text(encoding="utf-8"))["model_sha256"]
        assert len(generated["transformed_features"]) == len(generated["transformed_to_original_field"]) == 45
        assert generated["original_feature_fields"] == list(CUSTOMER)
