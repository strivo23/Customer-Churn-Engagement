# Churn Shield architecture — Phases 1 and 2

## Current backend flow

```text
Authenticated caller
       │ JSON with IBM Telco fields
       ▼
Django REST Framework
  ├─ serializer validates the IBM schema and rejects IDs/merchant fields
  ├─ Phase 1 predict_customer() loads the trusted artifact from a process cache
  └─ PredictionRecord stores only result metadata and the authenticated owner
       │
       ▼
PostgreSQL (configured by environment variables)
```

`GET /api/health/` is public and checks a single database query. Prediction and history endpoints require authentication. History is paginated and filtered to the current user.

## Machine-learning boundary

Phase 1 trains and persists a Gradient Boosting pipeline on IBM's labelled telecom sample. Phase 2 imports its reusable `churn_ml.predict_customer()` function and uses the prebuilt `ml_pipeline/artifacts/churn_model.joblib`. The API process caches the deserialized pipeline by resolved path. Requests never run training.

The current merchant dashboard has different fields. No feature conversion or claim of merchant churn probability is made. Integrating a properly labelled merchant model requires separately collected historical merchant outcomes, a compatible feature contract, and an approved evaluation plan.

## Data stored by the API

`PredictionRecord` stores the authenticated application user, churn probability, predicted class, model name, decision threshold, and timestamp. It deliberately stores none of the 19 submitted Telco inputs, customer IDs, names, emails, or request bodies. The foreign key enables per-user history access control. Application logging omits payloads and database exception text.

## Environment and database

Local tests default to isolated SQLite. Set `DB_ENGINE=postgres` plus `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT` to use PostgreSQL. Secrets belong in a local ignored `.env` or a deployment secret manager. CORS uses explicit origins, defaulting to the two Vite development origins. The React frontend is unchanged and is not yet connected to these endpoints.

See [`backend-django/README.md`](../backend-django/README.md) for setup, API examples, migration, and file-by-file notes.
