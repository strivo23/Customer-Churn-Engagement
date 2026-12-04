# Standalone churn model pipeline

This directory contains Phase 1 only: a reproducible Python pipeline trained on IBM's labelled telecom sample. It does **not** map telecom variables to merchant properties, train on merchant records, or integrate with the existing dashboard/API. The existing 200-row `Telco_Churn_dataset.csv` has a different schema and is not substituted for IBM's sample.

## Dataset, source, and compatibility

- **Source:** [IBM Telco Customer Churn sample](https://github.com/IBM/telco-customer-churn-on-icp4d/tree/master/data), downloaded from IBM's public repository into `data/Telco-Customer-Churn.csv` so training works offline.
- **License:** the source repository declares Apache License 2.0; a copy is kept at `data/IBM-LICENSE.txt`. Preserve that notice when redistributing the copied sample. See the [source repository](https://github.com/IBM/telco-customer-churn-on-icp4d) and [license](https://github.com/IBM/telco-customer-churn-on-icp4d/blob/master/LICENSE).
- **Dataset shape:** 7,043 rows; one row per fictional telecom customer; `Churn` is the labelled target (`Yes` or `No`).
- **Merchant compatibility:** this is telecom data, not labelled merchant data. Contract, subscriptions, charges and telecom usage have no direct merchant equivalents here. Predictions must only be interpreted as telecom benchmark predictions until a properly labelled merchant dataset is available.

### IBM sample fields

| Field(s) | Meaning |
| --- | --- |
| `customerID` | Row/customer identifier; excluded from model inputs. |
| `gender` | Recorded gender category. |
| `SeniorCitizen` | IBM sample senior-citizen indicator (0/1). |
| `Partner`, `Dependents` | Whether the customer has a partner or dependents. |
| `tenure` | Number of months with the telecom provider. |
| `PhoneService`, `MultipleLines` | Phone subscription and multiple-line status. |
| `InternetService` | Internet service type (DSL, fiber optic, or none). |
| `OnlineSecurity`, `OnlineBackup`, `DeviceProtection`, `TechSupport` | Add-on service status. |
| `StreamingTV`, `StreamingMovies` | Streaming add-on status. |
| `Contract` | Contract term (month-to-month, one year, two year). |
| `PaperlessBilling` | Paperless billing status. |
| `PaymentMethod` | Recorded payment method. |
| `MonthlyCharges`, `TotalCharges` | Monthly and accumulated charges; `TotalCharges` is numeric after parsing and invalid blanks are imputed. |
| `Churn` | Target: `Yes` means churn, `No` means did not churn. Never passed as a feature. |

The classes are imbalanced. `class_counts` in the generated evaluation JSON records their observed counts; classifiers that support class weights use balanced weights. No resampling is performed.

## Pipeline and model choice

1. `data.py` removes `customerID` and separates the target before splitting. It parses `TotalCharges`; other numeric and categorical columns are inferred from the training frame.
2. An 80:20 stratified split with seed 42 creates one held-out test set. Numeric median imputation and standard scaling, plus categorical most-frequent imputation and one-hot encoding, live in a scikit-learn `Pipeline`. Each fold fits preprocessing only on that fold's training partition, avoiding preprocessing leakage.
3. Logistic Regression, Decision Tree, Random Forest, and Gradient Boosting are each evaluated with 5-fold shuffled stratified cross-validation on the training partition. Accuracy, precision, recall, F1, and ROC-AUC mean and sample standard deviation are recorded.
4. The highest mean cross-validation ROC-AUC selects the model. ROC-AUC compares ranking across thresholds and is useful when churn is the smaller class; precision and recall remain visible for retention tradeoffs. The holdout labels do not select the model.
5. Only the selected model is evaluated on the untouched test set at threshold 0.5. JSON includes all requested metrics and the labelled confusion matrix. Permutation importance reports global feature associations on the holdout set; it does not change or select the model.
6. Joblib saves the **entire fitted pipeline**, including preprocessing, together with feature order and threshold. The prediction helper applies that saved preprocessing and returns probability and class.

### Algorithms

- **Logistic Regression:** regularized linear baseline; compact and easier to inspect.
- **Decision Tree:** simple nonlinear baseline, useful for comparing rule-like splits.
- **Random Forest:** averages many trees to capture nonlinear interactions with less dependence on one tree.
- **Gradient Boosting:** sequential trees can capture patterns missed by a single tree while keeping the comparison to familiar scikit-learn estimators.

All results are empirical output of the training script. No accuracy values are assumed in this documentation.

## Files

- `requirements.txt` lists this pipeline's Python packages.
- `data/Telco-Customer-Churn.csv` is the local IBM sample used by the default command.
- `data/IBM-LICENSE.txt` is the Apache 2.0 license notice from the source repository.
- `src/churn_ml/data.py` validates the dataset, drops identifiers, parses a numeric field, and builds leakage-safe imputing/encoding/scaling preprocessing.
- `src/churn_ml/training.py` builds candidates, cross-validates, selects by CV ROC-AUC, evaluates the holdout, calculates permutation importance, and saves the Joblib artifact, JSON metrics and plot.
- `src/churn_ml/predict.py` loads and validates the saved model and predicts one labelled-schema customer input.
- `src/churn_ml/__init__.py` exposes the prediction helper.
- `train.py` runs the pipeline with repository-relative data and artifact paths.
- `tests/conftest.py` adds the package source folder for tests.
- `tests/test_pipeline.py` covers preprocessing, prediction, invalid inputs, and artifact loading.
- `artifacts/churn_model.joblib`, `artifacts/evaluation.json`, and `artifacts/confusion_matrix.png` are generated by training; the JSON is the source of reported metrics.

## Reproduce

From the repository root, using Python 3.10+:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r ml_pipeline/requirements.txt
python ml_pipeline/train.py
python -m pytest ml_pipeline/tests -q
```

To score one IBM-schema input after training:

```powershell
$env:PYTHONPATH = "ml_pipeline/src"
python -c "from churn_ml import predict_customer; print(predict_customer({'tenure': 12, 'Contract': 'Month-to-month'}, 'ml_pipeline/artifacts/churn_model.joblib'))"
```

Unspecified features are accepted and imputed by the fitted pipeline. Unexpected columns (including IDs or merchant fields) are rejected to help prevent accidental schema mixing. Never load a Joblib file from an untrusted source.

## Current run results

Measured with Python 3.12.9, pandas 3.0.2, NumPy 2.4.4, scikit-learn 1.8.0, and random seed 42 on the included IBM CSV (7,043 rows, 19 model inputs, 11 missing feature cells). Target counts were 5,174 `No` and 1,869 `Yes`. The stratified split contained 5,634 training rows and 1,409 test rows.

Model selection used mean 5-fold training ROC-AUC. The values below are mean ± sample standard deviation:

| Candidate | CV accuracy | CV precision | CV recall | CV F1 | CV ROC-AUC |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.7481 ± 0.0171 | 0.5165 ± 0.0211 | 0.8013 ± 0.0424 | 0.6279 ± 0.0260 | 0.8459 ± 0.0138 |
| Decision Tree | 0.7405 ± 0.0078 | 0.5115 ± 0.0156 | 0.4997 ± 0.0238 | 0.5053 ± 0.0157 | 0.6638 ± 0.0102 |
| Random Forest | 0.7865 ± 0.0123 | 0.6310 ± 0.0325 | 0.4716 ± 0.0276 | 0.5395 ± 0.0270 | 0.8210 ± 0.0141 |
| **Gradient Boosting (selected)** | **0.8033 ± 0.0123** | **0.6606 ± 0.0323** | **0.5338 ± 0.0262** | **0.5902 ± 0.0253** | **0.8478 ± 0.0137** |

The selected Gradient Boosting model achieved these results on the untouched test split at threshold 0.5:

| Accuracy | Precision | Recall | F1 | ROC-AUC |
| ---: | ---: | ---: | ---: | ---: |
| 0.8062 | 0.6735 | 0.5241 | 0.5895 | 0.8434 |

Confusion matrix (actual rows, predicted columns; order `No churn`, `Churn`) was `[[940, 95], [178, 196]]`. This corresponds to 940 true negatives, 95 false positives, 178 false negatives, and 196 true positives. Top global permutation-importance features by mean ROC-AUC decrease were `Contract` (0.0734), `tenure` (0.0440), `TotalCharges` (0.0121), `MonthlyCharges` (0.0111), and `InternetService` (0.0086). These are benchmark associations, not causal or merchant-specific effects.

The exact values, candidate CV statistics, class counts, split, confusion matrix, and importances are also in [`artifacts/evaluation.json`](artifacts/evaluation.json); `artifacts/confusion_matrix.png` gives the visual matrix. Results can vary slightly across library versions and platforms.

## Limits and next steps

- The model learns telecom churn associations only; it is not a merchant churn model and does not validate dashboard retention decisions.
- This benchmark is small and from one fictional telecom provider. The train/test split is a single random split, not a time-based production simulation.
- Permutation importance can be misleading with correlated features and describes association, not cause. It is global and does not explain an individual prediction.
- Threshold 0.5 is a baseline, not a business-optimal retention threshold. Threshold calibration, probability calibration, fairness review, temporal validation, drift monitoring, and labelled merchant outcome collection are future work.
