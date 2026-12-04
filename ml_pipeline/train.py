"""Command-line entry point: python ml_pipeline/train.py"""

from pathlib import Path
import sys

PACKAGE_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PACKAGE_ROOT / "src"))

from churn_ml.training import train_and_evaluate  # noqa: E402


if __name__ == "__main__":
    result = train_and_evaluate(
        PACKAGE_ROOT / "data" / "Telco-Customer-Churn.csv",
        PACKAGE_ROOT / "artifacts",
    )
    print(f"Selected model: {result['selection']['selected_model']}")
    print(f"Holdout metrics: {result['test_metrics']}")
    print(f"Saved evaluation: {result['model_artifact'].replace('churn_model.joblib', 'evaluation.json')}")
