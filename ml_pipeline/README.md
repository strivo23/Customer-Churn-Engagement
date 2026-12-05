# Standalone churn model pipeline

This directory contains the Phase 1 scikit-learn pipeline and an optional Phase 4 PyTorch experiment, both trained on IBM's labelled telecom sample. The saved Gradient Boosting pipeline remains the production-serving model. Neither implementation maps telecom variables to merchant properties, trains on merchant records, nor integrates the neural network with the dashboard/API. The existing 200-row `Telco_Churn_dataset.csv` has a different schema and is not substituted for IBM's sample.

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

- `requirements.txt` lists the core scikit-learn pipeline packages.
- `requirements-pytorch.txt` adds the pinned CPU-capable PyTorch package for the optional experiment.
- `data/Telco-Customer-Churn.csv` is the local IBM sample used by the default command.
- `data/IBM-LICENSE.txt` is the Apache 2.0 license notice from the source repository.
- `src/churn_ml/data.py` validates the dataset, drops identifiers, parses a numeric field, and builds leakage-safe imputing/encoding/scaling preprocessing.
- `src/churn_ml/training.py` builds candidates, cross-validates, selects by CV ROC-AUC, evaluates the holdout, calculates permutation importance, and saves the Joblib artifact, JSON metrics and plot.
- `src/churn_ml/predict.py` loads and validates the saved model and predicts one labelled-schema customer input.
- `src/churn_ml/explain.py` runs cached Tree SHAP explanations for the fitted Gradient Boosting model, validates the transformed-feature schema and groups one-hot columns back into the original Telco fields.
- `build_shap_artifact.py` creates small JSON compatibility metadata from the saved model; it does not train or modify the model.
- `artifacts/shap_explainer.json` records the saved model hash, 45 transformed feature names, their 19 original field names, SHAP version and baseline. It contains no customer-level rows or explanation payloads.
- `src/churn_ml/drift.py` builds a training-only aggregate reference and compares selected IBM input distributions without retaining row data.
- `monitor_drift.py` builds a reference, produces an explicitly labeled public-holdout demo, or summarizes an operator-supplied CSV batch.
- `artifacts/drift_reference.json` contains bin boundaries and counts for three numeric and three categorical reference fields.
- `artifacts/drift_demo_report.json` compares the public training partition with its public holdout and does not assert production drift.
- `src/churn_ml/__init__.py` exposes the prediction helper.
- `train.py` runs the pipeline with repository-relative data and artifact paths.
- `tests/conftest.py` adds the package source folder for tests.
- `tests/test_pipeline.py` covers preprocessing, prediction, invalid inputs, and artifact loading.
- `tests/test_explain.py` checks additive-score consistency, field grouping, invalid merchant features and metadata compatibility.
- `tests/test_drift.py` checks reproducible reference comparison, aggregate-only reports and the IBM schema boundary.
- `src/churn_ml/pytorch_model.py` defines the MLP, safe weights-only checkpoint loading, and reusable probability scoring.
- `src/churn_ml/pytorch_training.py` fits training-only preprocessing, trains with validation early stopping, evaluates both models on the same holdout, and saves comparison artifacts.
- `train_pytorch.py` is the command-line entry point for the optional experiment.
- `tests/test_pytorch.py` checks model shape, probabilities, preprocessing and checkpoint reload.
- `artifacts/churn_model.joblib`, `artifacts/evaluation.json`, and `artifacts/confusion_matrix.png` are generated by training; the JSON is the source of reported metrics.

## Reproduce

From the repository root, using Python 3.10+:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r ml_pipeline/requirements.txt
python ml_pipeline/train.py
python ml_pipeline/build_shap_artifact.py
python ml_pipeline/monitor_drift.py --build-reference
python ml_pipeline/monitor_drift.py --demo-holdout --output ml_pipeline/artifacts/drift_demo_report.json
python -m pytest ml_pipeline/tests -q
```

The Phase 1 model and its evaluation results are preserved. Run `build_shap_artifact.py` after installing the pinned SHAP dependency to regenerate compatibility metadata if the trusted model artifact changes.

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
- Threshold 0.5 is a baseline, not a business-optimal retention threshold. Threshold calibration, probability calibration, fairness review, time-based validation, production drift rollout, and labelled merchant outcome collection are future work.

## Phase 5: individual SHAP explanations

The prediction API also calculates a local explanation for the saved Gradient Boosting pipeline. It transforms the 19 raw IBM inputs with the **preprocessing already inside the saved pipeline**, then applies `shap.TreeExplainer` to the fitted tree ensemble. The explainer uses `tree_path_dependent` SHAP values: the fitted trees' recorded training-path counts provide the reference distribution, so a separate customer-row background file is not needed. The original evaluation JSON, Gradient Boosting model and optional PyTorch artifacts are not changed.

The explained output is the estimator's raw binary-classification score (log-odds for this Gradient Boosting model), **not churn probability or percentage points**. The saved baseline is the expected model score from Tree SHAP. Baseline plus all grouped field contributions equals the model score; the API returns up to the three strongest positive and three strongest negative fields plus one combined contribution for the remaining fields. Positive values move the score toward churn and negative values move it away. Categorical one-hot columns are summed back into their original field, so encoded `Contract` categories become one `Contract` contribution.

SHAP describes how the model combines benchmark fields for an individual prediction. It does not show that a field caused churn, suggest an intervention, or describe merchant behavior. The React explanation is explicitly marked as an IBM Telco benchmark explanation. No input values or SHAP payloads are stored in prediction history.

The JSON metadata is checked against a SHA-256 hash of the configured trusted model plus its transformed feature names, original field mapping, baseline and output scale. Django caches the constructed TreeExplainer per model/metadata path for the worker lifetime. If SHAP, the model, or metadata is missing or incompatible, the prediction still succeeds and the API returns `available: false` for the explanation. Restart workers after replacing model or metadata files. SHAP adds CPU work to each prediction; request scoring is still much smaller than retraining, but latency should be measured before scaling up request volume. One-hot grouping is additive, though it intentionally hides the separate category-level values from the UI.

To rebuild metadata after a controlled model update, run from the repository root:

```powershell
python -m pip install -r backend-django/requirements.txt
python ml_pipeline/build_shap_artifact.py
```


## Phase 4: optional PyTorch experiment

### What the neural network does

An artificial neural network learns combinations of inputs through layers of small mathematical units. The IBM Telco row first passes through the same kinds of imputation, scaling, and one-hot encoding used by Phase 1. The input layer therefore receives **45 processed numeric values** in this run. The network has two hidden layers with 128 and 64 units. Each hidden layer uses **ReLU**, which keeps positive values and changes negative values to zero, followed by **dropout** at 30%, which randomly masks some units during training to reduce over-reliance on a few paths.

The output layer returns one raw score (a **logit**). Applying **sigmoid** turns that score into a number from 0 to 1 that can be interpreted as the model's churn probability. During training, `BCEWithLogitsLoss` combines sigmoid and binary cross-entropy in a numerically stable way. **Forward propagation** computes the output from inputs. The loss measures how far the output is from the known label. **Backpropagation** calculates how each weight contributed to that loss, and **Adam** uses those gradients to adjust weights with a learning rate of 0.001.

The split and preprocessing are kept separate to avoid leakage. First, the existing seed-42, stratified 80:20 split is recreated (5,634 training rows and the same 1,409 test rows as Phase 1). Only the training portion is split again into 4,507 fit rows and 1,127 validation rows. Imputation, scaling and category encoding are fitted on those 4,507 fit rows, then reused to transform validation and test rows. Training stops after 15 epochs without a meaningful validation-loss improvement and restores the best validation checkpoint. In this run the best epoch was 9; 24 epochs were run in total.

The comparison scores the **existing fitted Gradient Boosting artifact** and the PyTorch MLP against the same Phase 1 holdout. The recorded Gradient Boosting metrics match the unchanged `artifacts/evaluation.json`. That holdout has already been used for the earlier Gradient Boosting evaluation, so this is an exploratory comparison, not an untouched independent final benchmark. The test data was not used for neural-network early stopping or tuning.

### Measured holdout comparison

Measured on Python 3.12.9 and PyTorch 2.15.0 CPU with the saved IBM sample and threshold 0.5:

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | Confusion matrix (actual rows, predicted columns: No, Yes) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Existing Gradient Boosting | 0.8062 | 0.6735 | 0.5241 | 0.5895 | 0.8434 | `[[940, 95], [178, 196]]` |
| Exploratory PyTorch MLP | 0.7970 | 0.6477 | 0.5160 | 0.5744 | 0.8427 | `[[930, 105], [181, 193]]` |

These are measured benchmark results, not merchant churn results. They do not justify replacing the production Gradient Boosting model. Full precision metrics, split checksum, training settings, and comparison notes are in [`artifacts/pytorch_nn/comparison.json`](artifacts/pytorch_nn/comparison.json). The loss chart is [`artifacts/pytorch_nn/loss_curve.png`](artifacts/pytorch_nn/loss_curve.png).

### Neural-network artifacts and reload

The experiment saves these files under `artifacts/pytorch_nn/`:

- `model_state_dict.pt`: best model weights only (no pickled model object).
- `preprocessor.joblib`: fitted imputers, scaler and one-hot encoder from the fit subset.
- `feature_schema.json`: raw and processed feature names and their order.
- `training_config.json`: model/training settings, seed, best epoch, software version and split sizes.
- `comparison.json`: metrics for both models, split details, and exploratory-comparison caveat.
- `training_history.json` and `loss_curve.png`: per-epoch training/validation losses and their plot.

Install the optional pinned PyTorch dependency and reproduce the run from the repository root:

```powershell
python -m pip install -r ml_pipeline/requirements-pytorch.txt
python ml_pipeline/train_pytorch.py
python -m pytest ml_pipeline/tests
```

For example, reload only locally trusted artifacts and score an IBM Telco mapping:

```python
import sys
sys.path.insert(0, "ml_pipeline/src")
from churn_ml.pytorch_model import load_pytorch_model, predict_customer_probability

bundle = load_pytorch_model("ml_pipeline/artifacts/pytorch_nn")
probability = predict_customer_probability(telco_customer_features, bundle)
```

The `.pt` file is loaded with `weights_only=True`, then weights are applied to the known model class in source code. The preprocessing file is a Joblib file, which must only be loaded from a trusted source because Joblib uses Python serialization. The reusable scorer rejects extra feature names, including merchant properties. It is an offline experiment; Django continues to load and serve the existing Gradient Boosting artifact.

### Differences and limits

Gradient Boosting adds small decision trees sequentially, with each tree correcting earlier errors. It works naturally with tabular data and was the stronger model on this benchmark. The MLP learns weighted combinations through dense layers and benefits from scaled numeric values and one-hot categories. It is more sensitive to optimization settings and uses validation-based early stopping. Its probabilities have not been calibrated, and the dataset represents one fictional telecom provider with imbalanced classes. Fixed seeds and a single CPU thread improve repeatability, but floating-point results can still vary across operating systems and library builds. A time-based independent benchmark, calibration, fairness checks, and labelled merchant data would be needed for production use.
