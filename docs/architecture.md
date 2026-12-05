# Churn Shield architecture — Phases 1–5

## Workflows remain separate

The React app offers three destinations: **Merchant Risk Analytics** (the existing rule-based dashboard), **ML Churn Predictor** (IBM Telco benchmark workflow), and **Prediction History** (the signed-in user's records). The merchant dashboard and its risk-scoring logic are preserved.

The merchant data schema is not the IBM Telco schema. The frontend form and API serializer require the 19 IBM fields, reject extra fields, and make no merchant-to-telecom mapping. Prediction screens explicitly identify results as IBM Telco benchmark predictions. To model merchant churn, first collect labelled merchant outcomes and build and evaluate a model against a separately defined merchant feature contract.

## Prediction and history request flow

```text
React Telco form
    │ client validation, exactly 19 IBM Telco fields
    │ Authorization: Basic ... (memory only)
    ▼
POST /api/predict/
    │ Django serializer validates fields and choices
    │ cached Phase 1 churn_ml.predict_customer() artifact
    │ cached Tree SHAP explains the raw model score (best effort)
    │ record stores outcome metadata and authenticated owner only
    ▼
Prediction response + optional SHAP fields → result/explanation panel

Prediction History → GET /api/predictions/?page=N&page_size=20
    → Django filters records by request.user → paginated table
```

Sign-in checks credentials by requesting the protected history endpoint. The UI keeps the encoded Basic header in React state only, clears it on sign-out/401, and does not store passwords or credentials in localStorage. The API base URL must be HTTPS except for localhost/loopback development. This is a simple development workflow; browsers do not keep the session after refresh. For production, use HTTPS and consider adding a proper session login plus CSRF bootstrap or an established identity provider. The backend history view already scopes queries by the authenticated user.

## Important frontend files

- `src/App.tsx`: navigation state, preserves the original merchant Dashboard route, and holds temporary auth state.
- `src/ml/telcoTypes.ts`: TypeScript data contracts for the exact Telco input, result, and history responses.
- `src/ml/telcoValidation.ts`: field groups and form validation matching the backend serializer; rejects merchant-only inputs.
- `src/ml/apiClient.ts`: Basic header construction, safe transport check, API calls, and understandable HTTP/network errors.
- `src/ml/components/SignInDialog.tsx`: username/password dialog; password is cleared after successful sign-in.
- `src/ml/components/TelcoPredictor.tsx`: 19-field form, submit/loading/error states, and benchmark result display.
- `src/ml/components/PredictionExplanation.tsx`: accessible positive/negative IBM Telco model factors, baseline, score scale, and limitations.
- `src/ml/components/PredictionHistory.tsx`: paginated history table; server returns only the current user's rows.
- `src/ml/ml.css`: responsive additions styled with the existing design tokens; it does not replace merchant dashboard styles.
- `src/ml/telcoFrontend.test.ts`: form-contract, separation, API, authentication, error and history tests.

## Backend and ML layers

Phase 1 trains and persists a Gradient Boosting pipeline using IBM's labelled telecom sample. Phase 2 imports `churn_ml.predict_customer()` and uses the trusted `ml_pipeline/artifacts/churn_model.joblib`; model loading is cached per process and requests do not train models. The DRF serializer rejects unknown fields. `PredictionRecord` saves class, probability, threshold, model, time and owner, not input payloads or customer identifiers. Prediction and history APIs require authentication; the health endpoint is public.

Backend setup, PostgreSQL environment configuration, migrations, API request/response examples, and backend file guide are documented in [`backend-django/README.md`](../backend-django/README.md). Local backend tests can use SQLite; PostgreSQL availability depends on the developer's environment.

## Known limits and next steps

- IBM Telco benchmark outputs do not predict merchant churn.
- Basic credentials are memory-only but must only cross HTTPS outside local development; refresh requires sign-in again.
- This UI has not been integrated with React merchant records.
- Probability calibration, drift monitoring, stronger deployment identity, rate limiting, accessibility review across browsers, and production PostgreSQL verification remain future work.

## Phase 3.5 reliability and security

The history component clears the prior page when authorization changes and ignores late responses after the component is switched or unmounted. The App keys history state by authenticated username, and a stale 401 response can clear credentials only if it matches the currently active in-memory authorization. Credentials remain out of localStorage and sessionStorage.

The Django serializer remains the authoritative request boundary: it accepts the IBM schema, rejects extra keys (including merchant properties), validates choices and finite numeric values, and the prediction service receives only the serializer's validated fields. Merchant properties are still used only by the existing Dashboard/rule-based domain code. API logs avoid payloads and account credentials; history responses expose only result metadata scoped to the authenticated user.

`/.github/workflows/ci.yml` checks the frontend, audits dependencies, installs Python dependencies, checks migration drift, applies the migration to a PostgreSQL 16 service, then runs Django API tests and the ML tests. A Basic-auth test performs both prediction and history requests against Django's test database. The local Django suite still defaults to SQLite; PostgreSQL verification is provided by the CI service job when that workflow runs.

The 2026-12-04 dependency audit initially found 6 advisories, all in development/build dependency paths. Safe lockfile updates removed them without `--force`; `npm audit --audit-level=moderate` now exits cleanly. See the root README for the affected packages, advisory IDs, and resolved versions.

### Remaining security and environment limits

HTTP Basic credentials are only Base64 encoded, not encrypted. The frontend blocks non-loopback HTTP sign-in, but production deployments must still serve the API and frontend over HTTPS, use a private Django secret, turn off debug mode, and set production host/origin allowlists. Django request throttles limit anonymous and authenticated traffic; they are basic controls, not a production identity provider or full abuse defense. Production uses Redis for shared throttle state. A local PostgreSQL run requires the developer to configure a database role and connection values. CI uses an isolated disposable PostgreSQL service for verification.


## Phase 4 offline PyTorch experiment

`ml_pipeline/src/churn_ml/pytorch_training.py` implements a two-hidden-layer PyTorch classifier as an offline experiment. It recreates the seed-42 outer split used in Phase 1, fits the preprocessing only on the inner training subset, uses validation loss for early stopping, and scores both the saved Phase 1 Gradient Boosting pipeline and the MLP on the same 1,409-row holdout. Since Gradient Boosting has already been scored on this holdout, the comparison is explicitly exploratory. `ml_pipeline/artifacts/evaluation.json` is not changed.

Weights, preprocessing, feature schema, training configuration, loss history/chart, and comparison metrics live in `ml_pipeline/artifacts/pytorch_nn/`. The model reloader uses `torch.load(..., weights_only=True)` for a tensor-only state dictionary. It separately loads the trusted Joblib preprocessing file. Django still serves only the original Gradient Boosting artifact; no PyTorch code enters API requests. Setup, concepts, measured results, safe reload instructions, and limitations are in [`ml_pipeline/README.md`](../ml_pipeline/README.md).

## Phase 5 individual SHAP explanations

`POST /api/predict/` now adds a best-effort Tree SHAP explanation for the existing saved Gradient Boosting pipeline. `ml_pipeline/src/churn_ml/explain.py` transforms IBM Telco inputs with the fitted preprocessing pipeline, explains the tree model in raw score space, then sums one-hot category effects into their original field. Its explanation metadata artifact is matched to the model by hash and feature schema, and the constructed explainer is cached per worker. If SHAP or compatible metadata is unavailable, the prediction is still returned with `explanation.available=false`. Model inputs and explanation output are not saved to the database.

The baseline plus all field contributions add to the raw model score (log-odds); probability is a separate model output. The UI shows up to three influential factors in each direction and combines the rest. SHAP values report how the saved model used these IBM Telco benchmark fields. They do not show causes or merchant-specific information. SHAP adds CPU work to prediction requests, so serving latency should be measured before increasing traffic.

## Phase 6 operations

`ml_pipeline/src/churn_ml/drift.py` compares six selected IBM input distributions using PSI for numeric fields and TVD for categorical fields. It writes aggregate counts only, requires a minimum comparison batch, and labels the public-holdout example as non-production. The threshold bands are documented heuristics, not a measured production condition. `backend-django/scripts/benchmark_prediction.py` measures warm in-process API requests against PostgreSQL with SHAP enabled/disabled and component timings. A CI live test also sends the React API client request over HTTP to Django backed by PostgreSQL and verifies private history. GitHub Actions stores the measured JSON as a short-retention workflow artifact. `Dockerfile.backend` uses Gunicorn with debug disabled; `compose.yaml` is explicitly development-only. Full setup, deployment rules, measurements, and interview notes are in [`phase6-operations-guide.md`](phase6-operations-guide.md).
