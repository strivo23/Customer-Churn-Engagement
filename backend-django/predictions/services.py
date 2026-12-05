"""Model-serving boundary: reuse Phase 1 inference and never train in a request."""

from pathlib import Path

from django.conf import settings
from churn_ml.predict import predict_customer
from churn_ml.explain import ExplanationUnavailableError, explain_customer


class ModelUnavailableError(RuntimeError):
    """The trusted model artifact is absent or cannot be loaded."""


def predict_telco_customer(features: dict) -> dict:
    """Call the Phase 1 predictor using the configured trusted artifact path."""
    model_path = Path(settings.CHURN_MODEL_PATH)
    try:
        return predict_customer(features, model_path)
    except Exception as exc:
        # Keep deserialization/version errors and estimator details out of API responses.
        raise ModelUnavailableError("The configured churn model is unavailable.") from exc


def explain_telco_customer(features: dict) -> dict:
    """Explain one IBM Telco result without persisting customer input or output."""
    try:
        return explain_customer(
            features,
            settings.CHURN_MODEL_PATH,
            settings.CHURN_EXPLANATION_PATH,
        )
    except Exception as exc:
        # Explanation failure must not expose model or customer details in the API.
        raise ExplanationUnavailableError("The configured explanation is unavailable.") from exc
