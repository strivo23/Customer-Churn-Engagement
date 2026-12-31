# Customer Churn & Engagement Dashboard

A React and TypeScript prototype for customer success teams to explore engagement patterns, prioritize at-risk merchant accounts, and translate risk indicators into suggested retention actions. This is a demonstration using mock data, not a trained predictive model or a production analytics service.

## What the dashboard shows

- Summary counts of accounts by high, medium, and low risk.
- Search, industry/risk/payment filters, and urgency-based sorting.
- Risk charts, month-over-month revenue and order changes, login activity, support tickets, NPS, inactivity, and renewal indicators.
- A per-account risk breakdown with explainable rule-based scoring and business overrides.
- Suggested follow-up playbooks and editable account records. Changes are stored locally in the browser.

## Sample data and methodology

The repository includes 20 fictional merchant records in [src/data/merchants.ts](src/data/merchants.ts). The deterministic scoring logic in [src/domain/riskModel.ts](src/domain/riskModel.ts) assigns points to risk factors and applies defined business rules. [src/domain/recommendations.ts](src/domain/recommendations.ts) translates the primary risk reason into a suggested action.

The sample records and scores are illustrative; they do not establish actual churn rates, predictive accuracy, causal effects, or business ROI. No external data service, machine-learning training pipeline, or SQL database is included in this repository.

## Run locally

Use a current Node.js and npm installation compatible with the Vite version in package.json.

```bash
npm ci
npm run dev
```

Open the local URL shown by Vite.

```bash
npm test
npm run build
npm run lint
```

## Verification

The repository contains seven Vitest unit tests for healthy-account scoring, declining revenue/orders, business-rule overrides, and recommendation generation. The [recorded verification walkthrough](walkthrough_customer%20churn) reports all seven tests passing; it also describes manual checks for filters, the details drawer, and theme toggling. The screenshot references in the walkthrough are local paths and are not included in the repository.

## Technology

React, TypeScript, Vite, Vitest, Lucide icons, and browser localStorage.

## Limitations

This is a client-side demo with synthetic data and a fixed evaluation date. The risk rules are illustrative rather than empirically calibrated. A production version would require validated customer data, appropriate privacy controls, a backend database, and independent performance evaluation.
