"""Leakage-safe training and exploratory holdout comparison for the PyTorch MLP."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
import json
from math import isfinite
import platform
from pathlib import Path
import random
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
import torch
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from torch import nn
from torch.utils.data import DataLoader, TensorDataset

from .data import build_preprocessor, load_dataset
from .pytorch_model import TelcoChurnMLP, to_dense_float32

RANDOM_STATE = 42


@dataclass
class TrainingConfig:
    """Beginner-visible settings for the MLP and its validation procedure."""

    learning_rate: float = 0.001
    batch_size: int = 64
    max_epochs: int = 200
    validation_fraction: float = 0.20
    early_stopping_patience: int = 15
    min_delta: float = 0.0001
    hidden_dim_1: int = 128
    hidden_dim_2: int = 64
    dropout: float = 0.30
    threshold: float = 0.50
    random_seed: int = RANDOM_STATE
    device: str = "cpu"


def set_random_seeds(seed: int) -> None:
    """Seed Python, NumPy, Torch, and data-loader shuffling for repeatability."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False


def _metrics(labels: np.ndarray, probabilities: np.ndarray, threshold: float) -> dict[str, Any]:
    predicted = (probabilities >= threshold).astype(np.int64)
    matrix = confusion_matrix(labels, predicted, labels=[0, 1])
    return {
        "accuracy": float(accuracy_score(labels, predicted)),
        "precision": float(precision_score(labels, predicted, zero_division=0)),
        "recall": float(recall_score(labels, predicted, zero_division=0)),
        "f1": float(f1_score(labels, predicted, zero_division=0)),
        "roc_auc": float(roc_auc_score(labels, probabilities)),
        "confusion_matrix": {
            "labels": [0, 1],
            "matrix": matrix.tolist(),
            "true_negative": int(matrix[0, 0]),
            "false_positive": int(matrix[0, 1]),
            "false_negative": int(matrix[1, 0]),
            "true_positive": int(matrix[1, 1]),
        },
    }


def _epoch_loss(model: nn.Module, loader: DataLoader, loss_function: nn.Module, device: torch.device) -> float:
    """Compute a row-weighted average loss without updating model parameters."""
    model.eval()
    loss_total = 0.0
    row_count = 0
    with torch.inference_mode():
        for inputs, labels in loader:
            inputs = inputs.to(device)
            labels = labels.to(device)
            loss = loss_function(model(inputs), labels)
            loss_total += loss.item() * len(inputs)
            row_count += len(inputs)
    return loss_total / row_count


def _save_loss_plot(training_losses: list[float], validation_losses: list[float], path: Path) -> None:
    """Write the recorded training/validation loss history as a PNG chart."""
    figure, axis = plt.subplots(figsize=(7, 4))
    axis.plot(range(1, len(training_losses) + 1), training_losses, label="Training loss")
    axis.plot(range(1, len(validation_losses) + 1), validation_losses, label="Validation loss")
    axis.set(xlabel="Epoch", ylabel="Binary cross-entropy loss", title="PyTorch MLP learning curve")
    axis.legend()
    axis.grid(alpha=0.2)
    figure.tight_layout()
    figure.savefig(path, dpi=140)
    plt.close(figure)


def _preprocessing_schema(preprocessor: Any, features: pd.DataFrame) -> dict[str, Any]:
    """Describe raw and one-hot-expanded feature order for later model reload."""
    return {
        "dataset": "IBM Telco Customer Churn sample",
        "target_column": "Churn",
        "identifier_columns_removed": ["customerID"],
        "raw_feature_columns": features.columns.tolist(),
        "numeric_feature_columns": features.select_dtypes(include="number").columns.tolist(),
        "categorical_feature_columns": [
            column for column in features.columns if column not in features.select_dtypes(include="number").columns
        ],
        "processed_feature_names": preprocessor.get_feature_names_out().tolist(),
        "processed_feature_count": int(len(preprocessor.get_feature_names_out())),
    }


def train_and_compare_pytorch(
    dataset_path: str | Path,
    gradient_boosting_artifact: str | Path,
    output_dir: str | Path,
    *,
    config: TrainingConfig | None = None,
) -> dict[str, Any]:
    """Train on an inner training/validation split and compare on Phase 1's holdout.

    The outer split exactly reuses Phase 1's seed and 80:20 stratification. The
    holdout is only scored after training and early stopping have finished. Since
    Phase 1 already evaluated Gradient Boosting on that holdout, this comparison
    is explicitly exploratory and is not an independent benchmark.
    """
    config = config or TrainingConfig()
    if config.max_epochs < 1 or config.batch_size < 1 or not isfinite(config.learning_rate) or config.learning_rate <= 0:
        raise ValueError("Epochs, batch size, and learning rate must be positive finite values.")
    if not 0 <= config.threshold <= 1:
        raise ValueError("threshold must be between 0 and 1.")
    if not isfinite(config.min_delta) or config.min_delta < 0:
        raise ValueError("min_delta must be a non-negative finite value.")
    if not 0 <= config.dropout < 1:
        raise ValueError("dropout must be in the range [0, 1).")
    if not 0 < config.validation_fraction < 1:
        raise ValueError("validation_fraction must be between 0 and 1.")
    if config.early_stopping_patience < 1:
        raise ValueError("early_stopping_patience must be at least 1.")
    if config.device != "cpu" and not (config.device.startswith("cuda") and torch.cuda.is_available()):
        raise ValueError(f"Requested device {config.device!r} is unavailable.")

    set_random_seeds(config.random_seed)
    X, y = load_dataset(dataset_path)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=RANDOM_STATE, stratify=y
    )
    X_fit, X_validation, y_fit, y_validation = train_test_split(
        X_train,
        y_train,
        test_size=config.validation_fraction,
        random_state=config.random_seed,
        stratify=y_train,
    )

    # Fit imputers, scaling, and one-hot categories only on the inner training data.
    preprocessor = build_preprocessor(X_fit)
    X_fit_array = to_dense_float32(preprocessor.fit_transform(X_fit))
    X_validation_array = to_dense_float32(preprocessor.transform(X_validation))
    X_test_array = to_dense_float32(preprocessor.transform(X_test))
    y_fit_array = y_fit.to_numpy(dtype=np.float32)
    y_validation_array = y_validation.to_numpy(dtype=np.float32)
    y_test_array = y_test.to_numpy(dtype=np.int64)

    device = torch.device(config.device)
    model = TelcoChurnMLP(
        input_dim=X_fit_array.shape[1],
        hidden_dim_1=config.hidden_dim_1,
        hidden_dim_2=config.hidden_dim_2,
        dropout=config.dropout,
    ).to(device)
    loss_function = nn.BCEWithLogitsLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=config.learning_rate)
    generator = torch.Generator().manual_seed(config.random_seed)
    training_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_fit_array), torch.from_numpy(y_fit_array)),
        batch_size=config.batch_size,
        shuffle=True,
        generator=generator,
    )
    validation_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_validation_array), torch.from_numpy(y_validation_array)),
        batch_size=config.batch_size,
        shuffle=False,
    )

    best_validation_loss = float("inf")
    best_epoch = 0
    epochs_without_improvement = 0
    best_state: dict[str, torch.Tensor] | None = None
    training_losses: list[float] = []
    validation_losses: list[float] = []

    for epoch in range(1, config.max_epochs + 1):
        model.train()
        epoch_loss_total = 0.0
        row_count = 0
        for inputs, labels in training_loader:
            inputs = inputs.to(device)
            labels = labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = loss_function(model(inputs), labels)
            loss.backward()
            optimizer.step()
            epoch_loss_total += loss.item() * len(inputs)
            row_count += len(inputs)
        training_loss = epoch_loss_total / row_count
        validation_loss = _epoch_loss(model, validation_loader, loss_function, device)
        training_losses.append(float(training_loss))
        validation_losses.append(float(validation_loss))

        if validation_loss < best_validation_loss - config.min_delta:
            best_validation_loss = validation_loss
            best_epoch = epoch
            best_state = {name: value.detach().cpu().clone() for name, value in model.state_dict().items()}
            epochs_without_improvement = 0
        else:
            epochs_without_improvement += 1
            if epochs_without_improvement >= config.early_stopping_patience:
                break

    if best_state is None:
        raise RuntimeError("Training did not produce a valid best checkpoint.")
    model.load_state_dict(best_state)
    model.eval()

    with torch.inference_mode():
        logits = model(torch.from_numpy(X_test_array).to(device))
        pytorch_probabilities = torch.sigmoid(logits).cpu().numpy()

    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    weights_path = output / "model_state_dict.pt"
    torch.save(best_state, weights_path)
    preprocessor_path = output / "preprocessor.joblib"
    joblib.dump(preprocessor, preprocessor_path)

    schema = _preprocessing_schema(preprocessor, X_fit)
    (output / "feature_schema.json").write_text(json.dumps(schema, indent=2), encoding="utf-8")
    training_config = {
        **asdict(config),
        "input_dim": int(X_fit_array.shape[1]),
        "best_epoch": int(best_epoch),
        "epochs_run": len(training_losses),
        "best_validation_loss": float(best_validation_loss),
        "optimizer": "Adam",
        "loss_function": "BCEWithLogitsLoss",
        "random_seed_outer_split": RANDOM_STATE,
        "validation_rows": int(len(X_validation)),
        "fit_rows": int(len(X_fit)),
        "device_used": str(device),
        "torch_num_threads": torch.get_num_threads(),
        "software_versions": {
            "python": platform.python_version(),
            "numpy": np.__version__,
            "pandas": pd.__version__,
            "scikit_learn": sklearn.__version__,
            "joblib": joblib.__version__,
            "matplotlib": matplotlib.__version__,
            "torch": torch.__version__,
        },
    }
    (output / "training_config.json").write_text(json.dumps(training_config, indent=2), encoding="utf-8")
    _save_loss_plot(training_losses, validation_losses, output / "loss_curve.png")

    # Score the existing saved model without refitting it. The test rows are exactly
    # those produced by Phase 1's train_test_split(seed=42, test_size=0.2).
    gb_artifact = joblib.load(gradient_boosting_artifact)
    if gb_artifact.get("selected_model") != "Gradient Boosting":
        raise ValueError("The comparison artifact must be the existing Gradient Boosting model.")
    if gb_artifact.get("feature_columns") != X.columns.tolist():
        raise ValueError("Dataset columns do not match the saved Gradient Boosting feature schema.")
    gb_pipeline = gb_artifact["model"]
    churn_index = list(gb_pipeline.classes_).index(1)
    gb_probabilities = gb_pipeline.predict_proba(X_test)[:, churn_index]

    comparison = {
        "dataset": "IBM Telco Customer Churn sample",
        "split": {
            "method": "train_test_split, stratified 80:20, random_state=42 (same as Phase 1)",
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "fit_rows": int(len(X_fit)),
            "validation_rows": int(len(X_validation)),
            "test_indices_sha256": hashlib.sha256(
                ",".join(str(index) for index in sorted(X_test.index)).encode("utf-8")
            ).hexdigest(),
        },
        "methodology": {
            "gradient_boosting_source": "Existing fitted Phase 1 artifact; not retrained.",
            "gradient_boosting_previously_evaluated_on_holdout": True,
            "neural_network_selection": "Early stopping used only validation loss from the Phase 1 training partition.",
            "test_set_used_for_tuning": False,
            "interpretation": "Exploratory comparison only: Gradient Boosting was already evaluated on this holdout, so this is not an independent final benchmark.",
        },
        "metrics": {
            "Gradient Boosting": _metrics(y_test_array, gb_probabilities, float(gb_artifact.get("threshold", 0.5))),
            "PyTorch MLP": _metrics(y_test_array, pytorch_probabilities, config.threshold),
        },
        "neural_network_training": {
            "best_epoch": int(best_epoch),
            "epochs_run": len(training_losses),
            "best_validation_loss": float(best_validation_loss),
            "loss_curve": "loss_curve.png",
        },
        "artifacts": {
            "weights": weights_path.name,
            "preprocessing_pipeline": preprocessor_path.name,
            "feature_schema": "feature_schema.json",
            "training_configuration": "training_config.json",
        },
    }

    # Confirm the checked-in Phase 1 metric record still describes these same rows
    # and the saved model. This is a consistency check, not a new benchmark claim.
    evaluation_path = Path(gradient_boosting_artifact).with_name("evaluation.json")
    if evaluation_path.is_file():
        phase1_metrics = json.loads(evaluation_path.read_text(encoding="utf-8"))["test_metrics"]
        gb_metrics = comparison["metrics"]["Gradient Boosting"]
        for name in ("accuracy", "precision", "recall", "f1", "roc_auc"):
            if not np.isclose(gb_metrics[name], phase1_metrics[name], rtol=0, atol=1e-12):
                raise ValueError(f"Saved Gradient Boosting holdout metric {name} does not match evaluation.json.")
        if gb_metrics["confusion_matrix"] != phase1_metrics["confusion_matrix"]:
            raise ValueError("Saved Gradient Boosting holdout confusion matrix does not match evaluation.json.")
        comparison["gradient_boosting_matches_phase1_evaluation"] = True
    else:
        comparison["gradient_boosting_matches_phase1_evaluation"] = None

    (output / "comparison.json").write_text(json.dumps(comparison, indent=2), encoding="utf-8")
    (output / "training_history.json").write_text(
        json.dumps({"training_loss": training_losses, "validation_loss": validation_losses}, indent=2),
        encoding="utf-8",
    )
    return comparison
