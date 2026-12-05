"""Generate compatibility metadata for on-demand explanations of the saved model.

Run from the repository root after installing backend-django/requirements.txt.
This does not retrain or modify the production Gradient Boosting model.
"""

from __future__ import annotations

import sys
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PACKAGE_ROOT / "src"))

from churn_ml.explain import build_explanation_metadata  # noqa: E402


if __name__ == "__main__":
    metadata = build_explanation_metadata(
        PACKAGE_ROOT / "artifacts" / "churn_model.joblib",
        PACKAGE_ROOT / "artifacts" / "shap_explainer.json",
    )
    print(f"Wrote SHAP metadata for {len(metadata['transformed_features'])} transformed features.")
