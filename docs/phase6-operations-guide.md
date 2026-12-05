# Customer Churn Shield — build, verify, and explain

This guide joins the application architecture, setup, tests, monitoring, and technical decisions across Phases 1–6. It describes a demonstrable benchmark project. No production deployment or real merchant-churn model is claimed.

## Architecture at a glance

```text
Merchant Risk Analytics
  → existing React merchant records
  → TypeScript rule-based scoring and retention recommendations
  → never sent to the IBM Telco model

ML Churn Predictor
  → React form with the 19 IBM Telco fields
  → authenticated POST /api/predict/
  → DRF validates the telecom schema
  → cached scikit-learn preprocessing + saved Gradient Boosting model
  → optional cached Tree SHAP explanation in raw score/log-odds units
  → PostgreSQL stores the signed-in owner and result metadata only
  → API returns probability, class, threshold, and optional explanation

Prediction History
  → authenticated GET /api/predictions/
  → PostgreSQL query filtered by authenticated user
  → page-number results with no submitted feature values
```

The model uses the public IBM Telco Customer Churn benchmark. Merchant dashboard fields use an unrelated schema. Neither application code nor documentation maps merchant fields into IBM Telco inputs.

### Important files

- `src/App.tsx` keeps the three navigation destinations and memory-only login state.
- `src/components/Dashboard.tsx`, `src/domain/riskModel.ts`, and `src/domain/recommendations.ts` implement the existing merchant workflow.
- `src/ml/components/TelcoPredictor.tsx` collects Telco fields and displays the model response.
- `src/ml/components/PredictionExplanation.tsx` shows SHAP factors and their limits.
- `backend-django/predictions/serializers.py` validates requests; `views.py` handles prediction, history, and health; `services.py` calls the ML package.
- `backend-django/predictions/models.py` stores only prediction outcome metadata, owner, and timestamp.
- `ml_pipeline/src/churn_ml/data.py`, `training.py`, and `predict.py` define data preparation, original training/evaluation, and serving.
- `ml_pipeline/src/churn_ml/explain.py` verifies metadata against the saved model, caches Tree SHAP, groups encoded columns, and checks additive consistency.
- `ml_pipeline/src/churn_ml/pytorch_training.py` is an offline experiment; Django does not serve that model.
- `ml_pipeline/src/churn_ml/drift.py` stores only aggregate distribution reference data and compares batches without retaining row data.
- `.github/workflows/ci.yml` runs frontend checks, Django/PostgreSQL tests, ML tests, a real PostgreSQL API latency workload, and a backend container build.

For more detail, see [architecture.md](architecture.md), the [ML pipeline guide](../ml_pipeline/README.md), and the [API guide](../backend-django/README.md).

## Install and run

### Docker Compose demonstration

Docker Compose runs PostgreSQL, Django, and Vite for local demonstration. This Compose file starts Django's development server with debug mode enabled; do not use it as a production deployment.

1. Copy `.env.example` to `.env` and replace the Django secret and PostgreSQL password placeholders with local-only values. Generate a Django key with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. The root `.env` file is ignored by Git.
2. Start the stack with `docker compose up --build`.
3. In another terminal, create a development login: `docker compose exec backend python manage.py createsuperuser`.
4. Open `http://localhost:5173`, sign in, then use **ML Churn Predictor**. The React request reaches Django at `http://localhost:8000`, uses the saved IBM model and SHAP metadata, and writes only result metadata to the Compose PostgreSQL service.
5. Stop the stack with `docker compose down`. Add `-v` only if you intentionally want to delete the local PostgreSQL volume.

### Run services without Compose

Use Python 3.12 and Node 22 for the CI-matched setup. Install `backend-django/requirements.txt`, `ml_pipeline/requirements.txt`, and root npm dependencies with `npm ci`. Create an ignored `backend-django/.env` from `backend-django/.env.example`; set a private `DJANGO_SECRET_KEY`, local database values, explicit CORS origins, and `DB_ENGINE`. SQLite is convenient for a local test run; PostgreSQL is needed for integration verification.

From `backend-django/`, run `python manage.py migrate`, create a development user with `python manage.py createsuperuser`, and launch `python manage.py runserver 127.0.0.1:8000`. In another terminal, run `npm run dev`. The frontend default API origin is `http://127.0.0.1:8000`.

To run the demo offline distribution check, the local IBM CSV is included under `ml_pipeline/data/`. Model training is separate and is not required to start the API. It overwrites the saved training artifacts, so do not run it as part of an API request or when reproducing the preserved Phase 1 evaluation.

## API reference

The exact 19-feature request example and full response are in [backend-django/README.md](../backend-django/README.md). All prediction inputs must use IBM Telco field names and valid IBM categories.

| Method and route | Authentication | Behavior |
| --- | --- | --- |
| `POST /api/predict/` | Required | Validates IBM fields, returns model probability/class/threshold and a best-effort explanation, and saves only result metadata. |
| `GET /api/predictions/?page=1&page_size=20` | Required | Returns paginated history for only the current user. |
| `GET /api/health/` | Public | Checks that the database accepts a simple query. |

Basic authentication is kept in frontend memory and must use HTTPS outside localhost. The API does not provide a production identity provider or account self-service. DRF throttles are 20 requests/hour for anonymous clients and 60/hour per authenticated user. Production throttle state uses Redis shared across workers; development uses process-local memory. A shared cache and stricter edge/network limits are required when running multiple workers.

### Prediction and explanation fields

`churn_probability` is the saved classifier's probability output. SHAP explains the classifier's raw decision score, reported as `raw_log_odds`, not percentage points. The response includes a baseline, up to six original-field contributions (up to three in each direction), and a combined remainder so the additive identity remains visible. If explanation assets are incompatible or SHAP is unavailable, the prediction remains available with `explanation.available=false`.

Prediction history never stores the submitted Telco features or explanation payload. History queries are filtered by the authenticated user on the server. Current tests verify that account A cannot see account B's rows.

## Training and evaluation

Phase 1 fits imputation, scaling, and one-hot encoding inside a scikit-learn pipeline and saves the full fitted Gradient Boosting serving artifact. It used a stratified 80:20 split and selected the model using training-fold validation; `ml_pipeline/artifacts/evaluation.json` records the original measured evaluation. Phase 6 does not retrain the model or modify that JSON.

Reproduce the original pipeline only when deliberately refreshing its artifacts:

```powershell
python -m pip install -r ml_pipeline/requirements.txt
python ml_pipeline/train.py
```

The original train/test metrics and algorithm choices are documented in [ml_pipeline/README.md](../ml_pipeline/README.md). Those are IBM Telco benchmark results, not merchant results.

## PyTorch experiment

The Phase 4 two-hidden-layer MLP uses the same raw fields, a train-only fitted preprocessing pipeline, a validation subset for early stopping, Adam and binary cross-entropy loss. The saved Gradient Boosting model remains production serving; the PyTorch model is an offline comparison and has not been integrated into Django. Its comparison uses a holdout already evaluated in Phase 1, so it is explicitly exploratory. See [the PyTorch guide](../ml_pipeline/README.md#phase-4-optional-pytorch-experiment) for the measured comparison and reload steps.

## SHAP guide

The serving pipeline transforms the raw IBM fields first. Tree SHAP then explains the existing fitted Gradient Boosting trees using tree-path-dependent reference counts. Contributions from one-hot encodings are summed back to their original IBM field. The metadata JSON contains a model-file hash, transformed feature schema, feature mapping, and baseline; it contains no customer rows. The `TreeExplainer` object is cached per process and metadata/model path.

Baseline plus all original-field contributions equals the raw model score. The React panel highlights positive and negative contributions in understandable directions. SHAP values describe how the model used the supplied benchmark fields; they do not establish causes, predict intervention outcomes, or identify merchant-specific churn reasons. Correlated fields and one-hot grouping affect how contribution is allocated. A missing or incompatible explanation does not block prediction. See [the SHAP implementation guide](../ml_pipeline/README.md#phase-5-individual-shap-explanations).

## Drift monitoring

The monitor keeps a training-only aggregate reference for three numeric fields (`tenure`, `MonthlyCharges`, `TotalCharges`) and three categorical fields (`Contract`, `InternetService`, `PaymentMethod`). It excludes `customerID` and `Churn`, refuses non-IBM extra columns, and requires at least 30 comparison rows. Numeric features use PSI over reference quintile bins, with missing values as a separate bin. Categorical features use total variation distance and include missing/unseen categories.

Project alert thresholds are warning at 0.10 and high at 0.25 for both scores. These are heuristic operational flags, not calibrated model-quality thresholds. Reports contain summary counts/distributions only, and should still be access-controlled. Small-sample scores can vary considerably. A distribution change does not mean that accuracy fell or that churn causes changed.

Commands from the repository root:

```powershell
python ml_pipeline/monitor_drift.py --build-reference
python ml_pipeline/monitor_drift.py --demo-holdout --output ml_pipeline/artifacts/drift_demo_report.json
# For an authorized later Telco input batch (rows are read, summarized, then not copied into the report):
python ml_pipeline/monitor_drift.py --input-csv path/to/authorized_telco_batch.csv --reference ml_pipeline/artifacts/drift_reference.json --output path/to/aggregate_report.json
```

The checked-in demonstration compares 5,634 IBM training rows with the 1,409-row public holdout. All six feature scores were below 0.10 and the report says `production_conclusion: not_assessed`. This is a reproducible same-source-data demonstration, not evidence about production or merchants. Detailed scores are in [`artifacts/drift_demo_report.json`](../ml_pipeline/artifacts/drift_demo_report.json); the reference stores only bin boundaries and aggregate counts.

## Performance measurement

GitHub Actions runs `backend-django/scripts/benchmark_prediction.py` with 10 warm-up and 100 measured calls per API case against its PostgreSQL service. It measures authenticated DRF APIClient calls with SHAP enabled and with explanation metadata deliberately unavailable, then separately times warm model inference, warm SHAP, and a PostgreSQL result insert. It writes an artifact without feature values or credentials.

This is a sequential in-process request test: it includes Django parsing, authentication, inference, explanation state and database writes, but excludes browser, TCP and concurrent load. The separately measured component latencies are not an exact additive decomposition. Results depend on the CI runner and database placement; they do not represent a production SLA. The completed benchmark and exact measurements are listed below.

## Tests and CI

Run local project checks from the root:

```powershell
npm test
npm run build
npm run lint
npm audit --audit-level=moderate
python -m pytest ml_pipeline/tests -q
```

From `backend-django/`, run `python manage.py check`, `python manage.py makemigrations --check --dry-run`, and `python manage.py test predictions`. GitHub Actions applies the migration and runs authenticated API/history tests using a PostgreSQL 16 service. It also runs the React API client against a live Django HTTP process backed by that PostgreSQL service, checks production security settings, runs ML/frontend tests, measures API latency, and builds the backend container. PostgreSQL is not silently substituted with SQLite in CI. In the Phase 6 run, the PostgreSQL Django suite passed 13 tests, the live React API client integration passed 1 test, and the ML suite passed 17 tests. Frontend CI passed 18 tests, build, lint, and npm audit.

## Deployment safety

The backend image uses Gunicorn and sets `DJANGO_DEBUG=False` by default. Production settings require a long private secret, explicit non-wildcard allowed hosts, PostgreSQL, a shared Redis cache for throttling, HTTPS frontend CORS origins, and HTTPS redirects. Secure session/CSRF cookies, HSTS, content-type protection, frame denial, and upload-size limits are configured. HSTS subdomain and browser preload settings remain off because control of every subdomain has not been established; Django's deployment check reports those two optional warnings. Set `DJANGO_TRUST_PROXY_HEADERS=True` only when a trusted reverse proxy removes client-supplied `X-Forwarded-Proto` and writes its own value. Do not expose Gunicorn directly to the internet; use an HTTPS edge/load balancer with a firewall that only permits that proxy to reach the app.

Put secrets in the deployment platform's secret store. Never commit `.env`, database passwords, user credentials, or uploaded profile data. Run migrations as an explicit release step, create a least-privilege database role, set production `ALLOWED_HOSTS` and CORS values, use a managed/secured PostgreSQL and Redis, and monitor request latency, rate limits, availability, and authorized aggregate input reports. Configure the React static host with an HTTPS API URL.

HTTP Basic is simple for a demo, but it sends reusable credentials on every request and needs TLS. Throttling is basic protection, not a full abuse-control system; production should add a stronger identity provider, edge rate limiting, audit controls, and operational alerting. No production hosting, managed database, external TLS endpoint, or production drift feed was configured or verified in this project.

## Interview notes: why these choices?

- **Why keep merchant rules and IBM ML separate?** They describe different entities and fields. A schema boundary prevents a benchmark score from being mislabeled as a merchant prediction.
- **Why keep preprocessing inside the fitted model pipeline?** Serving then applies the same numeric imputation/scaling and one-hot vocabulary used at training, without fitting on requests.
- **Why save prediction metadata only?** It is enough for history/account isolation while avoiding retention of the submitted feature vector and SHAP payload.
- **Why keep Gradient Boosting as the serving model?** Phase 1 evaluated and persisted it; the PyTorch experiment is exploratory, and Phase 6 does not make a replacement decision.
- **Why show SHAP in raw score units?** Tree SHAP values add to the model's raw decision score. Calling them probability points would be mathematically incorrect.
- **Why two drift statistics?** Numeric quantile-bin PSI and categorical TVD are straightforward summaries for tabular inputs. They are monitoring flags; labels and thresholds still require later review against enough labeled operating data.
- **Why test PostgreSQL separately from SQLite?** The CI job exercises real PostgreSQL migrations, transactions, authenticated API writes, and history queries instead of assuming SQLite behavior is identical.
- **What remains before a real launch?** Real hosting/TLS, production identity, Redis and PostgreSQL operations, load testing, access controls for monitoring reports, model calibration and an appropriately labeled merchant dataset.

## Measured latency (GitHub Actions)

The first Phase 6 run completed successfully in [GitHub Actions run 47502387860](https://github.com/strivo23/Customer-Churn-Engagement/actions/runs/47502387860). Its `phase6-latency-47502387860` JSON artifact records the full environment and workload; GitHub retains the artifact for 14 days.

The workload used PostgreSQL 16.16, Python 3.12.16, Django 6.1.4, SHAP 0.49.1, one fixed IBM Telco benchmark profile, 10 warm-up calls, and 100 sequential measured calls per case. API timings use the in-process authenticated DRF APIClient and include serializer validation, model scoring, optional explanation, and database record creation. Percentiles use NumPy's linear interpolation method.

| Measurement | Median (ms) | P95 (ms) | P99 (ms) |
| --- | ---: | ---: | ---: |
| Authenticated prediction API, SHAP available | 176.530 | 231.901 | 250.182 |
| Authenticated prediction API, SHAP metadata unavailable | 175.425 | 199.395 | 211.432 |
| Warm model inference component | 3.101 | 3.633 | 4.336 |
| Warm Tree SHAP component | 3.155 | 3.425 | 3.564 |
| PostgreSQL result insert component | 0.433 | 0.459 | 0.562 |

The component timings were measured separately and are not an exact additive explanation of API timing. This is a sequential and in-process run without browser/network or concurrent-user time; it is not a production SLA or load test. The unavailable-explanation case deliberately points to missing metadata and confirms graceful fallback rather than representing an operational outage frequency.
