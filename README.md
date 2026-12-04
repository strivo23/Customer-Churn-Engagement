# Customer Churn Shield

A React dashboard with two separate workflows:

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
