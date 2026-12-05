# Customer Churn Shield

A React dashboard with three destinations and separate merchant and Telco workflows, plus an offline PyTorch experiment:

- **Merchant Risk Analytics** continues to use the existing rule-based merchant analytics features.
- **ML Churn Predictor** submits the 19 IBM Telco benchmark fields to the Django API. These outputs describe the Telco benchmark profile only; merchant dashboard fields are never converted or sent to the model.
- **Prediction History** shows the authenticated account's saved prediction metadata.

## Run the frontend

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` to the Django API origin. The default is `http://127.0.0.1:8000` for local development. Backend setup, migrations, authentication configuration and API payload examples are in [`backend-django/README.md`](backend-django/README.md).

## Frontend checks

```bash
npm test
npm run build
npm run lint
```

The Telco client uses Django HTTP Basic authentication: sign-in is verified against the protected history endpoint and the authorization header is held in React memory only. It is cleared at sign-out or after an authentication failure, and is never written to browser storage. HTTP Basic is permitted only with HTTPS except for loopback development URLs. A page refresh signs the user out. The current backend has no browser session-login/CSRF bootstrap route, so session authentication is not used by this UI.

## Architecture and limitations

See [`docs/architecture.md`](docs/architecture.md) for the request flow, ML/merchant data boundary, file guide, and current limitations. The benchmark model was trained on IBM Telco data and is not evidence of merchant churn performance. It reports probability and the model's configured threshold; the probability is not a calibrated measure of business certainty.

## Phase 3.5 reliability checks

GitHub Actions runs the frontend tests, production build, lint, and `npm audit`, plus the Django migrations/API tests and ML pipeline tests. The backend job starts a temporary PostgreSQL 16 service and uses it both for applying migrations and for Django's PostgreSQL test database. CI-only database values are disposable service credentials, not application secrets.

To run the local checks:

```bash
npm ci
npm audit --audit-level=moderate
npm test
npm run build
npm run lint
python -m pip install -r backend-django/requirements.txt -r ml_pipeline/requirements.txt
```

Run Django checks from `backend-django` and ML tests from the repository root:

```bash
cd backend-django
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test predictions
cd ..
python -m pytest ml_pipeline/tests
```

For a PostgreSQL run, set `DB_ENGINE=postgres` and the `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT` environment variables before the Django commands. See `backend-django/README.md` for configuration details.

### Dependency audit

The initial `npm audit` found 6 advisories (3 moderate, 3 high) in the lockfile. `npm audit fix` without `--force` moved compatible locked packages to safe versions; it did not change the declared package ranges or use a major-version override. The resolved versions are Vite 8.4.1, Vitest and `@vitest/mocker` 4.1.12, PostCSS 8.5.34, `nanoid` 3.3.20, and `source-map-js` 1.3.0. The audit now reports zero vulnerabilities.

Affected advisory groups were Vite/`launch-editor` command handling and dev-server issues (GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm, GHSA-9jrq-w75r-8gcw, GHSA-rq7h-c2jc-7f22); Vitest mocker path traversal and mock-registration code injection (GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8); `nanoid` zero-size generator looping (GHSA-2v37-7h3g-55p8); PostCSS source-map path handling (GHSA-fxqj-rqcc-2cmp); and `source-map-js` indexed-section denial of service (GHSA-68fv-2mgg-jv7q). Advisory links resolve to the corresponding GitHub Security Advisory records.


## Optional PyTorch model experiment

The existing Gradient Boosting model remains the production API model. The separate PyTorch MLP is an exploratory comparison on the same IBM Telco holdout; details, actual metrics, artifacts, and reproduction steps are in [`ml_pipeline/README.md`](ml_pipeline/README.md). To run it, install `ml_pipeline/requirements-pytorch.txt` and execute `python ml_pipeline/train_pytorch.py`. It does not change the React or Django prediction flow.

## Individual model explanations

The Telco prediction response includes optional Tree SHAP factors for the saved Gradient Boosting model. The predictor groups encoded categories back into IBM Telco field names and labels the score as log-odds. Contributions describe model behavior for this benchmark; they are not causes, interventions, or merchant insights. Missing or incompatible SHAP metadata does not block the underlying prediction. Explanation details and reproduction steps are in [`ml_pipeline/README.md`](ml_pipeline/README.md) and [`backend-django/README.md`](backend-django/README.md).

## Operations and deployment guide

The [Phase 6 operations guide](docs/phase6-operations-guide.md) documents the end-to-end architecture, installation, PostgreSQL Compose demo, API, training, PyTorch experiment, SHAP, aggregate drift monitoring, latency methodology, CI checks, production configuration, limitations, and interview notes. The Compose stack is development-only; production deployment has not been performed or verified.
