import { describe, expect, it } from 'vitest';
import { API_BASE_URL, createBasicAuthorization, getPredictionHistory, predictCustomer } from '../src/ml/apiClient';
import type { TelcoCustomerInput } from '../src/ml/telcoTypes';

const customer: TelcoCustomerInput = {
  gender: 'Female', SeniorCitizen: 0, Partner: 'Yes', Dependents: 'No', tenure: 12,
  PhoneService: 'Yes', MultipleLines: 'No', InternetService: 'DSL', OnlineSecurity: 'No',
  OnlineBackup: 'Yes', DeviceProtection: 'No', TechSupport: 'No', StreamingTV: 'No',
  StreamingMovies: 'No', Contract: 'Month-to-month', PaperlessBilling: 'Yes',
  PaymentMethod: 'Electronic check', MonthlyCharges: 29.85, TotalCharges: 358.2,
};

describe('React API client to live Django/PostgreSQL service', () => {
  it('posts a Telco profile, receives model plus SHAP output, and confirms private history', async () => {
    const username = process.env.PHASE6_E2E_USERNAME;
    const password = process.env.PHASE6_E2E_PASSWORD;
    const otherUsername = process.env.PHASE6_E2E_OTHER_USERNAME;
    const otherPassword = process.env.PHASE6_E2E_OTHER_PASSWORD;
    if (!username || !password || !otherUsername || !otherPassword) {
      throw new Error('The live API integration test requires two ephemeral CI test accounts.');
    }
    expect(API_BASE_URL).toBe('http://127.0.0.1:8000');
    const authorization = createBasicAuthorization(username, password, API_BASE_URL);
    const prediction = await predictCustomer(customer, authorization, API_BASE_URL);
    expect(prediction.model_name).toBe('Gradient Boosting');
    expect(prediction.churn_probability).toBeGreaterThanOrEqual(0);
    expect(prediction.churn_probability).toBeLessThanOrEqual(1);
    expect(prediction.explanation?.available).toBe(true);
    if (prediction.explanation?.available) {
      expect(prediction.explanation.output_scale).toBe('raw_log_odds');
    }

    const ownerHistory = await getPredictionHistory(1, authorization, API_BASE_URL);
    expect(ownerHistory.results.some(record => record.id === prediction.prediction_id)).toBe(true);

    const otherAuthorization = createBasicAuthorization(otherUsername, otherPassword, API_BASE_URL);
    const otherHistory = await getPredictionHistory(1, otherAuthorization, API_BASE_URL);
    expect(otherHistory.results.some(record => record.id === prediction.prediction_id)).toBe(false);
  });
});
