"""Focused unit checks for the beginner-sized PyTorch model and saved bundle."""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
import torch
from sklearn.model_selection import train_test_split

from churn_ml.data import build_preprocessor, load_dataset
from churn_ml.pytorch_model import (
    TelcoChurnMLP,
    load_pytorch_model,
    predict_customer_probability,
    to_dense_float32,
)


DATASET_PATH = Path(__file__).resolve().parents[1] / "data" / "Telco-Customer-Churn.csv"


def test_model_initialization_forward_shape_and_probability_range():
    model = TelcoChurnMLP(input_dim=7, hidden_dim_1=8, hidden_dim_2=4, dropout=0.2)
    inputs = torch.randn(5, 7)
    logits = model(inputs)
    probabilities = torch.sigmoid(logits)

    assert logits.shape == (5,)
    assert probabilities.shape == (5,)
    assert torch.all((probabilities >= 0) & (probabilities <= 1))


def test_model_rejects_invalid_dimensions_and_dropout():
    with pytest.raises(ValueError, match="dimensions"):
        TelcoChurnMLP(input_dim=0)
    with pytest.raises(ValueError, match="Dropout"):
        TelcoChurnMLP(input_dim=3, dropout=1.0)


def test_preprocessing_matches_training_columns_and_outputs_finite_float32():
    X, y = load_dataset(DATASET_PATH)
    X_train, X_test, y_train, _ = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )
    X_fit, _, _, _ = train_test_split(
        X_train, y_train, test_size=0.20, random_state=42, stratify=y_train
    )
    preprocessor = build_preprocessor(X_fit).fit(X_fit)
    transformed_train = to_dense_float32(preprocessor.transform(X_fit))
    transformed_test = to_dense_float32(preprocessor.transform(X_test))

    assert "customerID" not in X.columns
    assert transformed_train.shape[1] == transformed_test.shape[1]
    assert transformed_train.shape[1] == len(preprocessor.get_feature_names_out())
    assert transformed_train.dtype == np.float32
    assert np.isfinite(transformed_test).all()


def test_checkpoint_reload_and_telco_prediction(tmp_path):
    training_rows = pd.DataFrame(
        {
            "tenure": [1, 2, 12, 24],
            "MonthlyCharges": [20.0, 30.0, 50.0, 80.0],
            "Contract": ["Month-to-month", "Month-to-month", "One year", "Two year"],
        }
    )
    preprocessor = build_preprocessor(training_rows).fit(training_rows)
    processed = to_dense_float32(preprocessor.transform(training_rows))
    model = TelcoChurnMLP(input_dim=processed.shape[1], hidden_dim_1=6, hidden_dim_2=3, dropout=0.0)
    model.eval()

    torch.save(model.state_dict(), tmp_path / "model_state_dict.pt")
    joblib.dump(preprocessor, tmp_path / "preprocessor.joblib")
    (tmp_path / "training_config.json").write_text(
        json.dumps({"input_dim": processed.shape[1], "hidden_dim_1": 6, "hidden_dim_2": 3, "dropout": 0.0}),
        encoding="utf-8",
    )
    (tmp_path / "feature_schema.json").write_text(
        json.dumps({"raw_feature_columns": training_rows.columns.tolist()}), encoding="utf-8"
    )

    loaded = load_pytorch_model(tmp_path)
    probability = predict_customer_probability(
        {"tenure": 6, "MonthlyCharges": 35.0, "Contract": "Month-to-month"}, loaded
    )

    assert loaded.model.training is False
    assert 0.0 <= probability <= 1.0
    with pytest.raises(ValueError, match="Unsupported"):
        predict_customer_probability({"revenueCurrentMonth": 400}, loaded)
