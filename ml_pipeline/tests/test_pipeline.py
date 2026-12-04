import joblib
import pandas as pd
import pytest
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from churn_ml.data import build_preprocessor, load_dataset
from churn_ml.predict import load_model, predict_customer


def test_preprocessing_handles_missing_values_and_drops_identifier(tmp_path):
    path = tmp_path / "sample.csv"
    pd.DataFrame(
        {
            "customerID": ["a", "b", "c", "d"],
            "tenure": [1, None, 8, 9],
            "Contract": ["Month-to-month", "One year", None, "Two year"],
            "Churn": ["No", "Yes", "No", "Yes"],
        }
    ).to_csv(path, index=False)
    X, y = load_dataset(path)
    assert "customerID" not in X.columns
    assert y.tolist() == [0, 1, 0, 1]
    transformed = build_preprocessor(X).fit_transform(X)
    assert transformed.shape[0] == 4


def test_prediction_and_artifact_loading(tmp_path):
    X = pd.DataFrame({"tenure": [1, 2, 20, 24], "Contract": ["Month", "Month", "Year", "Year"]})
    y = pd.Series([1, 1, 0, 0])
    model = Pipeline([("preprocessor", build_preprocessor(X)), ("model", LogisticRegression(random_state=42))]).fit(X, y)
    path = tmp_path / "model.joblib"
    joblib.dump({"model": model, "feature_columns": X.columns.tolist(), "selected_model": "Logistic Regression", "threshold": 0.5}, path)

    result = predict_customer({"tenure": 4, "Contract": "Month"}, path)
    assert 0 <= result["churn_probability"] <= 1
    assert result["predicted_class"] in (0, 1)
    assert result["predicted_label"] in ("Churn", "No Churn")
    assert load_model(path)["selected_model"] == "Logistic Regression"


@pytest.mark.parametrize("customer", [{}, None, {"revenueCurrentMonth": 10}])
def test_invalid_prediction_inputs_fail(tmp_path, customer):
    # The artifact is not needed when the input itself is invalid.
    if isinstance(customer, dict) and "revenueCurrentMonth" in customer:
        X = pd.DataFrame({"tenure": [1, 2, 3, 4]})
        y = [0, 0, 1, 1]
        model = Pipeline([("preprocessor", build_preprocessor(X)), ("model", LogisticRegression())]).fit(X, y)
        path = tmp_path / "model.joblib"
        joblib.dump({"model": model, "feature_columns": X.columns.tolist()}, path)
    else:
        path = tmp_path / "unused.joblib"
    with pytest.raises(ValueError):
        predict_customer(customer, path)


def test_missing_model_file_fails_clearly(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_model(tmp_path / "missing.joblib")
