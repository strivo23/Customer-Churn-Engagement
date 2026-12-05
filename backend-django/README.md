# Churn Shield API backend — Phase 2

This Django REST Framework service serves the committed Phase 1 Gradient Boosting pipeline and records prediction **results**. It accepts only IBM Telco fields. It does not translate merchant dashboard fields, retrain the model during requests, or connect the React app.

## Setup

Requires Python 3.10 or newer. From the repository root on Windows:

```powershell
python -m venv backend-django/.venv
backend-django/.venv/Scripts/Activate.ps1
python -m pip install -r backend-django/requirements.txt
Copy-Item backend-django/.env.example backend-django/.env
```

Edit `backend-django/.env` and set a private `DJANGO_SECRET_KEY`, database password, and database values. The example file is only a template. It is ignored by Git. For quick local tests, leave `.env` absent or change `DB_ENGINE=sqlite`; tests use Django's isolated test database. For a service run backed by PostgreSQL, install/start PostgreSQL and configure `DB_ENGINE=postgres`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT`.

Create the database and a least-privilege application role in PostgreSQL using your local PostgreSQL administration tools, then run:

```powershell
Set-Location backend-django
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8000
```

Never put a production password in shell history or commit `.env`. In production, set `DJANGO_DEBUG=False`, use HTTPS, and provide an appropriate `DJANGO_ALLOWED_HOSTS`. The development-only secret fallback is disabled when debug is false.

## Routes and access control

| Method and route | Access | Purpose |
| --- | --- | --- |
| `POST /api/predict/` | Authenticated | Validate IBM Telco fields, call the saved model, return an optional SHAP explanation, and store result metadata only. |
| `GET /api/predictions/?page=1&page_size=20` | Authenticated | Return only the current user's paginated prediction history. Page size is capped at 100. |
| `GET /api/health/` | Public | Check that the API process can execute a simple database query. |

The API uses Django session authentication and HTTP Basic authentication. Use HTTPS for Basic credentials outside local development. Prediction and history endpoints require authentication; history is scoped to the signed-in account. The health endpoint is intentionally public and reveals only a basic available/unavailable state. DRF applies a development throttle of 20 requests per hour to anonymous clients and 60 per hour to signed-in users. Production uses shared Redis cache storage so throttles are consistent across workers.

## Prediction request

Send all 19 IBM input fields. `TotalCharges` can be `null` for a missing source value and will be imputed by the saved pipeline. IDs, target labels, and merchant fields are rejected. Category values must match the IBM sample's labels.

```http
POST /api/predict/ HTTP/1.1
Host: localhost:8000
Authorization: Basic <local-test-credentials>
Content-Type: application/json
```

```json
{
  "gender": "Female",
  "SeniorCitizen": 0,
  "Partner": "Yes",
  "Dependents": "No",
  "tenure": 12,
  "PhoneService": "Yes",
  "MultipleLines": "No",
  "InternetService": "DSL",
  "OnlineSecurity": "No",
  "OnlineBackup": "Yes",
  "DeviceProtection": "No",
  "TechSupport": "No",
  "StreamingTV": "No",
  "StreamingMovies": "No",
  "Contract": "Month-to-month",
  "PaperlessBilling": "Yes",
  "PaymentMethod": "Electronic check",
  "MonthlyCharges": 29.85,
  "TotalCharges": 358.2
}
```

Successful response (`201 Created`; the score below was calculated from the Phase 1 artifact for the exact request body above):

```json
{
  "prediction_id": 1,
  "churn_probability": 0.17340770772409297,
  "predicted_class": 0,
  "predicted_label": "No Churn",
  "model_name": "Gradient Boosting",
  "decision_threshold": 0.5,
  "explanation": {
    "available": true,
    "method": "Tree SHAP",
    "output_scale": "raw_log_odds",
    "baseline_value": -1.5629862486004005,
    "model_score": -1.561666063521202,
    "contributions": [
      {"feature": "Contract", "direction": "toward_churn", "value": 0.635707862724186},
      {"feature": "OnlineSecurity", "direction": "toward_churn", "value": 0.23174035656840672},
      {"feature": "PaymentMethod", "direction": "toward_churn", "value": 0.1605981863311157},
      {"feature": "MonthlyCharges", "direction": "away_from_churn", "value": -0.7025124344576728},
      {"feature": "InternetService", "direction": "away_from_churn", "value": -0.37148228387869936},
      {"feature": "MultipleLines", "direction": "away_from_churn", "value": -0.1567668994563309}
    ],
    "remaining_contribution": 0.20403539724819342,
    "remaining_feature_count": 13,
    "caveat": "SHAP shows how fields contributed to this model score; it does not show causes and is not merchant-specific."
  }
}
```

The database assigns `prediction_id` at request time. The explanation values above were calculated for the example request against the committed Phase 1 artifact. The baseline plus displayed fields plus combined remaining contribution equals the model score within floating-point tolerance. The raw model score is in log-odds units, not probability or percentage points; `churn_probability` is the model probability. These associations describe IBM Telco model behavior, not causes, retention advice or merchant behavior.

If the explanation metadata is missing, incompatible or SHAP cannot load, the prediction still returns with `explanation.available=false`, a safe code/message, and no factor list. Customer features and explanation payloads are not stored; the prediction history schema is unchanged.

## History response

`GET /api/predictions/` returns the standard page-number envelope. Results include only outcome metadata; feature values are never persisted or returned.

```json
{
  "count": 1,
  "next": null,
  "previous": null,
  "results": [
    {
      "id": 1,
      "churn_probability": "0.173408",
      "predicted_class": 0,
      "predicted_label": "No Churn",
      "model_name": "Gradient Boosting",
      "decision_threshold": "0.500",
      "created_at": "2026-12-04T12:00:00Z"
    }
  ]
}
```

## Errors

Validation failures use HTTP `400` with a structured `error` object. Missing/unreadable model artifacts and failed history writes return HTTP `503`; raw exception text and request/customer fields are not logged or returned. Authentication failures return HTTP `401`. The health check returns `503` if its database query fails.

```json
{
  "error": {
    "code": "validation_error",
    "message": "The request is invalid.",
    "details": {"Contract": ["This field is required."]}
  }
}
```

## CORS and model loading

CORS allows only the explicit development origins `http://localhost:5173` and `http://127.0.0.1:5173` by default. Set `CORS_ALLOWED_ORIGINS` to a comma-separated list for a deployment; wildcard origins are disabled.

`CHURN_MODEL_PATH` can point to another trusted Joblib file. By default, the API uses `ml_pipeline/artifacts/churn_model.joblib`. `CHURN_EXPLANATION_PATH` can point to its matching SHAP metadata; mismatched metadata disables only the explanation. Phase 1's `predict_customer()` helper loads the model through a process-local cache. The TreeExplainer is also process-cached. Restart workers to replace model or explanation files. Never load a Joblib artifact from an untrusted source. Requests only score; they never call training code.

Outside debug/local development, settings require a long secret, explicit non-wildcard `DJANGO_ALLOWED_HOSTS`, PostgreSQL, Redis (`CACHE_REDIS_URL`), and HTTPS CORS origins. HTTPS redirects, secure cookies, HSTS, content-type protection, and frame denial are enabled. Set `DJANGO_TRUST_PROXY_HEADERS=True` only when a trusted proxy overwrites `X-Forwarded-Proto`; the app must not be directly reachable from untrusted clients in that setup. Gunicorn is included for a production WSGI process. The Compose stack at the repo root is a local development demonstration only.

## Tests and migrations

```powershell
Set-Location backend-django
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test predictions
```

The automated suite covers the actual saved model, validation, authentication, per-user history pagination, health, model-loading cache, missing model files, and simulated database failures. It runs against Django's isolated SQLite test database by default. Use `python manage.py migrate` to apply the committed migration to a configured database.

## File guide

- `manage.py` adds the Phase 1 package source to Python's import path and runs Django commands.
- `config/settings.py` reads environment variables, configures SQLite for local/test use or PostgreSQL for deployment, enforces secure production settings, configures Redis-backed throttling and explicit CORS origins, and requires authentication by default.
- `config/urls.py` mounts the API and admin routes; `config/asgi.py` and `config/wsgi.py` are server entry points.
- `config/exceptions.py` turns expected DRF errors into a stable, structured response.
- `predictions/models.py` defines the minimal history table. It stores the authenticated owner, probability, class, model, threshold, and time, but no input fields.
- `predictions/migrations/0001_initial.py` creates that table and index.
- `predictions/serializers.py` validates the 19 IBM fields and shapes history responses; unsupported keys are rejected.
- `predictions/services.py` is the adapter to the Phase 1 `predict_customer()` function and does not train.
- `predictions/views.py` returns SHAP factors with the prediction response when the trusted model and metadata are compatible; explanation failure does not block a prediction.
- `scripts/benchmark_prediction.py` measures sequential authenticated API latency with SHAP enabled and unavailable, plus warm model, explanation, and PostgreSQL insert components. It refuses SQLite and production settings, deletes temporary records, and omits feature values from the JSON report.
- `predictions/views.py` implements prediction recording, user-scoped history, and database health checks.
- `predictions/pagination.py` caps history page sizes.
- `predictions/urls.py` maps the three public API routes.
- `predictions/tests.py` covers API behavior and expected failure conditions.
- `.env.example` documents configuration keys; `.gitignore` protects local secrets, databases, environments, and logs.
- `requirements.txt` lists Django/database/SHAP/Gunicorn/Redis dependencies and pins NumPy, pandas, scikit-learn, and Joblib to the versions used to create the saved Phase 1 model artifact.
- `ml_pipeline/src/churn_ml/explain.py` loads a cached TreeExplainer and maps transformed one-hot columns to original Telco fields; `ml_pipeline/artifacts/shap_explainer.json` contains only compatibility metadata and the baseline.

## Scope and limitations

The IBM dataset describes telecom customers. API scores and explanations are telecom benchmark outputs and must not be represented as merchant churn estimates. SHAP values are model associations, not causes. The history table retains no customer input features or explanation payloads; callers are responsible for sending data they are allowed to process. Production PostgreSQL connectivity, credentials, deployment TLS, and identity-provider integration must be configured by the deployer.

## PostgreSQL integration in CI

`.github/workflows/ci.yml` starts an isolated PostgreSQL 16 service with a test-only database role, checks for migration drift, applies migrations to that PostgreSQL database, and then runs the Django tests. The suite includes an HTTP Basic-authenticated prediction request followed by a private history request. No live PostgreSQL password is required in GitHub secrets because the database container is temporary and its credentials are used only by that job.

To run this locally, configure `DB_ENGINE=postgres` and the `POSTGRES_*` variables listed above, then run `python manage.py makemigrations --check --dry-run`, `python manage.py migrate`, and `python manage.py test predictions`. Do not reuse the CI-only password for any real service.
