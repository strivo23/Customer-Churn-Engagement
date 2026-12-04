"""Reproducible candidate comparison, final evaluation, and model persistence."""

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier

from .data import build_preprocessor, load_dataset

RANDOM_STATE = 42
SELECTION_METRIC = "roc_auc"


def build_candidate_models() -> dict[str, Any]:
    """Return four standard classifiers with fixed seeds for repeatable runs."""
    return {
        "Logistic Regression": LogisticRegression(max_iter=2000, class_weight="balanced", random_state=RANDOM_STATE),
        "Decision Tree": DecisionTreeClassifier(class_weight="balanced", random_state=RANDOM_STATE),
        "Random Forest": RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=RANDOM_STATE, n_jobs=1),
        "Gradient Boosting": GradientBoostingClassifier(random_state=RANDOM_STATE),
    }


def _json_metric(mean: float, std: float) -> dict[str, float]:
    return {"mean": float(mean), "std": float(std)}


def train_and_evaluate(
    dataset_path: str | Path,
    artifacts_dir: str | Path,
    *,
    permutation_repeats: int = 10,
) -> dict[str, Any]:
    """Compare models on training folds, then score only the selected model on holdout."""
    X, y = load_dataset(dataset_path)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=RANDOM_STATE, stratify=y
    )
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    scoring = {"accuracy": "accuracy", "precision": "precision", "recall": "recall", "f1": "f1", "roc_auc": "roc_auc"}
    comparisons: dict[str, Any] = {}
    fitted_candidates: dict[str, Pipeline] = {}

    for name, estimator in build_candidate_models().items():
        pipeline = Pipeline(
            steps=[("preprocessor", build_preprocessor(X_train)), ("model", estimator)]
        )
        scores = cross_validate(pipeline, X_train, y_train, cv=cv, scoring=scoring, n_jobs=1)
        comparisons[name] = {
            "cross_validation": {
                metric: _json_metric(scores[f"test_{metric}"].mean(), scores[f"test_{metric}"].std(ddof=1))
                for metric in scoring
            }
        }
        pipeline.fit(X_train, y_train)
        fitted_candidates[name] = pipeline

    # The untouched holdout set is not used for selection. Ties follow candidate order.
    selected_name = max(
        comparisons,
        key=lambda name: comparisons[name]["cross_validation"][SELECTION_METRIC]["mean"],
    )
    selected_pipeline = fitted_candidates[selected_name]
    y_pred = selected_pipeline.predict(X_test)
    churn_column = list(selected_pipeline.classes_).index(1)
    churn_probability = selected_pipeline.predict_proba(X_test)[:, churn_column]
    matrix = confusion_matrix(y_test, y_pred, labels=[0, 1])
    test_metrics = {
        "accuracy": float(accuracy_score(y_test, y_pred)),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
        "recall": float(recall_score(y_test, y_pred, zero_division=0)),
        "f1": float(f1_score(y_test, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_test, churn_probability)),
        "confusion_matrix": {
            "labels": [0, 1],
            "matrix": matrix.tolist(),
            "true_negative": int(matrix[0, 0]),
            "false_positive": int(matrix[0, 1]),
            "false_negative": int(matrix[1, 0]),
            "true_positive": int(matrix[1, 1]),
        },
    }

    # Permuting original columns on holdout data gives readable global explanations.
    # It is descriptive only and is not used to choose or refit the model.
    permutation = permutation_importance(
        selected_pipeline,
        X_test,
        y_test,
        scoring=SELECTION_METRIC,
        n_repeats=permutation_repeats,
        random_state=RANDOM_STATE,
        n_jobs=1,
    )
    feature_importance = [
        {"feature": str(name), "importance_mean": float(mean), "importance_std": float(std)}
        for name, mean, std in zip(X.columns, permutation.importances_mean, permutation.importances_std)
    ]
    feature_importance.sort(key=lambda item: item["importance_mean"], reverse=True)

    artifact = {
        "artifact_version": 1,
        "selected_model": selected_name,
        "selection_metric": f"training_5_fold_cv_{SELECTION_METRIC}_mean",
        "threshold": 0.5,
        "feature_columns": X.columns.tolist(),
        "target_column": "Churn",
        "model": selected_pipeline,
        "global_permutation_importance": feature_importance,
    }

    output_dir = Path(artifacts_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    model_path = output_dir / "churn_model.joblib"
    joblib.dump(artifact, model_path)

    results: dict[str, Any] = {
        "dataset": {
            "name": "IBM Telco Customer Churn sample",
            "source": "https://github.com/IBM/telco-customer-churn-on-icp4d/tree/master/data",
            "license": "Apache-2.0 (source repository license)",
            "rows": int(len(X)),
            "features": X.columns.tolist(),
            "identifier_columns_removed": [column for column in ("customerID",) if column in pd.read_csv(dataset_path, nrows=0).columns],
            "target_column": "Churn",
            "class_counts": {"no_churn": int((y == 0).sum()), "churn": int((y == 1).sum())},
            "missing_feature_values": int(X.isna().sum().sum()),
        },
        "split": {"train_rows": int(len(X_train)), "test_rows": int(len(X_test)), "test_fraction": 0.2, "stratified": True, "random_state": RANDOM_STATE},
        "cross_validation": {"folds": 5, "stratified": True, "shuffle": True, "random_state": RANDOM_STATE, "training_only": True},
        "selection": {"metric": SELECTION_METRIC, "selected_model": selected_name, "candidate_cv": comparisons},
        "test_metrics": test_metrics,
        "explainability": {
            "method": "Permutation importance on the untouched test set using ROC-AUC decrease",
            "features": feature_importance,
            "caveat": "Associations describe this benchmark; they are not causal effects or merchant-specific explanations.",
        },
        "model_artifact": f"{output_dir.name}/{model_path.name}",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    results_path = output_dir / "evaluation.json"
    results_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    _save_confusion_plot(matrix, output_dir / "confusion_matrix.png")
    return results


def _save_confusion_plot(matrix: np.ndarray, path: Path) -> None:
    """Save a small labeled confusion matrix image for quick visual review."""
    figure, axis = plt.subplots(figsize=(5, 4))
    axis.imshow(matrix, cmap="Blues")
    axis.set(xticks=[0, 1], yticks=[0, 1], xticklabels=["No churn", "Churn"], yticklabels=["No churn", "Churn"], xlabel="Predicted", ylabel="Actual", title="Selected model: holdout confusion matrix")
    for row in range(2):
        for column in range(2):
            axis.text(column, row, str(matrix[row, column]), ha="center", va="center", color="black")
    figure.tight_layout()
    figure.savefig(path, dpi=140)
    plt.close(figure)
