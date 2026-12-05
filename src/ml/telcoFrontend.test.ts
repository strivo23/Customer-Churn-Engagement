import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, createBasicAuthorization, getPredictionHistory, predictCustomer, signIn } from './apiClient';
import { createEmptyTelcoForm, interpretPrediction, TELCO_FEATURE_NAMES, validateTelcoForm } from './telcoValidation';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import PredictionExplanation from './components/PredictionExplanation';

const baseUrl = 'http://127.0.0.1:8000';
const validForm = () => ({
  gender: 'Female', SeniorCitizen: '0', Partner: 'Yes', Dependents: 'No', tenure: '12',
  PhoneService: 'Yes', MultipleLines: 'No', InternetService: 'DSL', OnlineSecurity: 'No',
  OnlineBackup: 'Yes', DeviceProtection: 'No', TechSupport: 'No', StreamingTV: 'No',
  StreamingMovies: 'No', Contract: 'One year', PaperlessBilling: 'Yes',
  PaymentMethod: 'Electronic check', MonthlyCharges: '70.25', TotalCharges: '',
});
const explanation = {
  available: true as const, method: 'Tree SHAP', output_scale: 'raw_log_odds' as const,
  baseline_value: -1.56, model_score: 0.12,
  contributions: [
    { feature: 'Contract' as const, direction: 'toward_churn' as const, value: 0.84 },
    { feature: 'tenure' as const, direction: 'away_from_churn' as const, value: -0.21 },
  ], remaining_contribution: 1.05, remaining_feature_count: 17,
  caveat: 'Not causal and not merchant-specific.',
};
const prediction = { prediction_id: 17, churn_probability: 0.74, predicted_class: 1 as const, predicted_label: 'Churn' as const, model_name: 'Gradient Boosting', decision_threshold: 0.5, explanation };

beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
afterEach(() => vi.unstubAllGlobals());

describe('Telco form contract', () => {
  it('contains exactly the 19 IBM Telco model fields and optional total charges', () => {
    expect(TELCO_FEATURE_NAMES).toHaveLength(19);
    const result = validateTelcoForm(validForm());
    expect(result.errors).toEqual({});
    expect(result.payload?.TotalCharges).toBeNull();
    expect(result.payload?.SeniorCitizen).toBe(0);
  });
  it('marks required fields and rejects invalid categories and numeric ranges', () => {
    const values = createEmptyTelcoForm();
    const missing = validateTelcoForm(values);
    expect(missing.errors.gender).toBeTruthy();
    const invalid = validateTelcoForm({ ...validForm(), Contract: 'Lifetime', tenure: '73', MonthlyCharges: '-1' });
    expect(invalid.payload).toBeNull();
    expect(invalid.errors.Contract).toBeTruthy();
    expect(invalid.errors.tenure).toBeTruthy();
    expect(invalid.errors.MonthlyCharges).toBeTruthy();
  });
  it('rejects merchant analytics fields rather than mapping them to Telco inputs', () => {
    const result = validateTelcoForm({ ...validForm(), monthlyRevenue: '1000', riskScore: 'high' });
    expect(result.payload).toBeNull();
    expect(result.errors.form).toContain('Merchant fields');
  });
  it('explains the predicted class using only the supplied threshold', () => {
    expect(interpretPrediction(prediction)).toContain('74.0%');
    expect(interpretPrediction(prediction)).toContain('50.0% decision threshold');
  });
  it('renders accessible SHAP factors with scale and non-causal Telco context', () => {
    const markup = renderToStaticMarkup(createElement(PredictionExplanation, { explanation }));
    expect(markup).toContain('What influenced this score');
    expect(markup).toContain('Contract term');
    expect(markup).toContain('Moves toward churn');
    expect(markup).toContain('Months with provider');
    expect(markup).toContain('Moves away from churn');
    expect(markup).toContain('Baseline log-odds');
    expect(markup).toContain('not causes');
    expect(markup).toContain('merchant-specific insights');
  });
  it('renders a safe explanation-unavailable state without blocking results', () => {
    const unavailable = { available: false as const, code: 'explanation_unavailable', message: 'Prediction factors are temporarily unavailable.' };
    const markup = renderToStaticMarkup(createElement(PredictionExplanation, { explanation: unavailable }));
    expect(markup).toContain('Prediction factors are temporarily unavailable.');
  });
});

describe('API authentication and requests', () => {
  it('creates Basic auth only for HTTPS or local development', () => {
    expect(createBasicAuthorization('user', 'secret', baseUrl)).toMatch(/^Basic /);
    expect(() => createBasicAuthorization('user', 'secret', 'http://example.com')).toThrow(ApiClientError);
    expect(() => createBasicAuthorization('bad:user', 'secret', baseUrl)).toThrow(ApiClientError);
  });
  it('verifies sign-in with protected history and returns the in-memory header', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }));
    const header = await signIn('user', 'secret', baseUrl);
    expect(header).toMatch(/^Basic /);
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain('/api/predictions/?page_size=1');
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toMatchObject({ Authorization: header });
  });
  it('posts Telco payload to the model API with authentication', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify(prediction), { status: 201 }));
    const checked = validateTelcoForm(validForm());
    const result = await predictCustomer(checked.payload!, 'Basic abc', baseUrl);
    expect(result).toEqual(prediction);
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${baseUrl}/api/predict/`);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual(checked.payload);
  });
  it('reports rejected credentials, model/database failures and network failures', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Unauthorized' }), { status: 401 }));
    await expect(signIn('user', 'wrong', baseUrl)).rejects.toThrow(/Sign-in is required/);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'model_unavailable' } }), { status: 503 }));
    await expect(predictCustomer(validateTelcoForm(validForm()).payload!, 'Basic abc', baseUrl)).rejects.toThrow(/model is unavailable/i);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'database_unavailable' } }), { status: 503 }));
    await expect(getPredictionHistory(1, 'Basic abc', baseUrl)).rejects.toThrow(/database could not be reached/i);
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('offline'));
    await expect(getPredictionHistory(1, 'Basic abc', baseUrl)).rejects.toThrow(/Cannot reach the Django API/);
  });
  it('requests paginated history using the API page controls', async () => {
    const page = { count: 25, next: `${baseUrl}/api/predictions/?page=2`, previous: null, results: [] };
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
    expect(await getPredictionHistory(1, 'Basic abc', baseUrl)).toEqual(page);
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${baseUrl}/api/predictions/?page=1&page_size=20`);
  });
});
