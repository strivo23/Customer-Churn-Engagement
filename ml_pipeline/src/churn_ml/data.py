"""Dataset loading and leakage-safe preprocessing for the IBM Telco sample."""

from pathlib import Path
from typing import Tuple

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

TARGET_COLUMN = "Churn"
IDENTIFIER_COLUMNS = ("customerID",)


def load_dataset(path: str | Path) -> Tuple[pd.DataFrame, pd.Series]:
    """Read and validate IBM's labelled Telco CSV; identifiers never enter X."""
    frame = pd.read_csv(path)
    if frame.empty:
        raise ValueError("The dataset contains no rows.")
    if TARGET_COLUMN not in frame.columns:
        raise ValueError(f"Required target column {TARGET_COLUMN!r} is missing.")

    target = frame[TARGET_COLUMN].astype("string").str.strip().str.lower()
    label_map = {"no": 0, "yes": 1}
    if target.isna().any() or not target.isin(label_map).all():
        raise ValueError("Churn target must contain only 'Yes' or 'No' labels.")

    features = frame.drop(columns=[TARGET_COLUMN, *IDENTIFIER_COLUMNS], errors="ignore")
    if features.shape[1] == 0:
        raise ValueError("No predictive features remain after removing target and IDs.")
    # Convert TotalCharges (stored as text in the source) to numeric. Invalid blanks
    # become NaN and are imputed inside the training pipeline.
    if "TotalCharges" in features.columns:
        features["TotalCharges"] = pd.to_numeric(features["TotalCharges"], errors="coerce")
    if features.columns.duplicated().any():
        raise ValueError("Feature column names must be unique.")
    return features, target.map(label_map).astype("int64").rename(TARGET_COLUMN)


def build_preprocessor(features: pd.DataFrame) -> ColumnTransformer:
    """Build preprocessing steps that are fitted only inside each CV/train split."""
    numeric_columns = features.select_dtypes(include="number").columns.tolist()
    categorical_columns = [column for column in features.columns if column not in numeric_columns]

    numeric_pipeline = Pipeline(
        steps=[("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]
    )
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("numeric", numeric_pipeline, numeric_columns),
            ("categorical", categorical_pipeline, categorical_columns),
        ],
        remainder="drop",
    )
