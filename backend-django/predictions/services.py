"""Model-serving boundary: reuse Phase 1 inference and never train in a request."""

from pathlib import Path

from django.conf import settings
from churn_ml.predict import predict_customer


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
