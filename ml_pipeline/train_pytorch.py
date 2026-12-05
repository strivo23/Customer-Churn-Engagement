"""Train and compare the optional PyTorch Telco churn model."""

import argparse
from pathlib import Path
import sys

PACKAGE_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PACKAGE_ROOT / "src"))

from churn_ml.pytorch_training import TrainingConfig, train_and_compare_pytorch  # noqa: E402

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", default=REPOSITORY_ROOT / "ml_pipeline/data/Telco-Customer-Churn.csv")
    parser.add_argument("--gradient-boosting-artifact", default=REPOSITORY_ROOT / "ml_pipeline/artifacts/churn_model.joblib")
    parser.add_argument("--output-dir", default=REPOSITORY_ROOT / "ml_pipeline/artifacts/pytorch_nn")
    parser.add_argument("--learning-rate", type=float, default=0.001)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--max-epochs", type=int, default=200)
    parser.add_argument("--patience", type=int, default=15)
    parser.add_argument("--dropout", type=float, default=0.30)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", default="cpu", help="Use cpu for repeatable runs; cuda is optional when available.")
    args = parser.parse_args()

    config = TrainingConfig(
        learning_rate=args.learning_rate,
        batch_size=args.batch_size,
        max_epochs=args.max_epochs,
        early_stopping_patience=args.patience,
        dropout=args.dropout,
        random_seed=args.seed,
        device=args.device,
    )
    result = train_and_compare_pytorch(args.dataset, args.gradient_boosting_artifact, args.output_dir, config=config)
    print(f"Saved exploratory comparison to: {Path(args.output_dir)}")
    print("Gradient Boosting:", result["metrics"]["Gradient Boosting"])
    print("PyTorch MLP:", result["metrics"]["PyTorch MLP"])
    print("Best epoch:", result["neural_network_training"]["best_epoch"])


if __name__ == "__main__":
    main()
