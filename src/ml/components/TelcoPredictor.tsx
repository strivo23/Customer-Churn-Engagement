import { useState, type FormEvent } from 'react';
import { AlertCircle, BrainCircuit, RotateCcw } from 'lucide-react';
import { ApiClientError, predictCustomer } from '../apiClient';
import { createEmptyTelcoForm, interpretPrediction, TELCO_FIELD_GROUPS, validateTelcoForm } from '../telcoValidation';
import type { PredictionResponse, TelcoCustomerInput, TelcoFormValues } from '../telcoTypes';
import PredictionExplanation from './PredictionExplanation';

interface TelcoPredictorProps {
  authorization: string | null;
  onSignIn: () => void;
  onUnauthorized: (failedAuthorization: string) => void;
}

export default function TelcoPredictor({ authorization, onSignIn, onUnauthorized }: TelcoPredictorProps) {
  const [values, setValues] = useState<TelcoFormValues>(createEmptyTelcoForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<PredictionResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState('');

  function updateField(name: keyof TelcoCustomerInput, value: string) {
    setValues(previous => ({ ...previous, [name]: value }));
    setErrors(previous => { const next = { ...previous }; delete next[name]; delete next.form; return next; });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    setApiError('');
    const checked = validateTelcoForm(values);
    setErrors(checked.errors);
    if (!checked.payload) return;
    if (!authorization) { onSignIn(); return; }
    setBusy(true);
    try {
      setResult(await predictCustomer(checked.payload, authorization));
    } catch (cause) {
      if (cause instanceof ApiClientError && cause.status === 401) onUnauthorized(authorization);
      setApiError(cause instanceof Error ? cause.message : 'Prediction failed. Try again.');
    } finally { setBusy(false); }
  }

  function reset() {
    setValues(createEmptyTelcoForm()); setErrors({}); setResult(null); setApiError('');
  }

  return <div className="ml-page">
    <div className="ml-page-heading"><div><span className="ml-eyebrow">IBM TELCO BENCHMARK</span><h1>ML Churn Predictor</h1><p>Estimate churn for a Telco profile using the trained benchmark model.</p></div><span className="ml-model-pill"><BrainCircuit size={16}/> Gradient Boosting pipeline</span></div>
    <div className="ml-alert info"><AlertCircle size={18}/><span>This workflow accepts IBM Telco customer fields only. It does not analyze merchant engagement, revenue, or dashboard records.</span></div>
    <form className="ml-form" onSubmit={submit} noValidate>
      {TELCO_FIELD_GROUPS.map(group => <section className="ml-form-section" key={group.title}>
        <div className="ml-section-heading"><h2>{group.title}</h2><p>{group.description}</p></div>
        <div className="ml-fields-grid">{group.fields.map(field => <label className="ml-field" key={field.name}>
          <span>{field.label}{field.name !== 'TotalCharges' && <b aria-hidden="true"> *</b>}</span>
          {field.kind === 'select' ? <select aria-label={field.label} aria-invalid={Boolean(errors[field.name])} value={values[field.name]} onChange={event => updateField(field.name, event.target.value)}>
            <option value="">Select…</option>{field.options?.map(option => <option key={option} value={option}>{option}</option>)}
          </select> : <input aria-label={field.label} aria-invalid={Boolean(errors[field.name])} type="number" min={field.min} max={field.max} step={field.step} value={values[field.name]} onChange={event => updateField(field.name, event.target.value)} placeholder={field.name === 'TotalCharges' ? 'Optional' : undefined} />}
          {field.hint && <small>{field.hint}</small>}{errors[field.name] && <small className="ml-field-error" role="alert">{errors[field.name]}</small>}
        </label>)}</div>
      </section>)}
      {errors.form && <p className="ml-field-error" role="alert">{errors.form}</p>}
      {apiError && <p className="ml-alert error" role="alert">{apiError}</p>}
      <div className="ml-form-actions"><button type="button" className="ml-button secondary" onClick={reset}><RotateCcw size={16}/> Clear form</button><button className="ml-button primary" disabled={busy}>{busy ? 'Predicting…' : authorization ? 'Predict churn' : 'Sign in to predict'}</button></div>
    </form>
    {result && <section className="ml-result" aria-live="polite"><div className="ml-result-title"><div><span className="ml-eyebrow">IBM TELCO BENCHMARK RESULT</span><h2>{result.predicted_label}</h2></div><span className={`ml-class-badge ${result.predicted_class ? 'high' : 'low'}`}>{result.predicted_class ? 'Churn' : 'No Churn'}</span></div>
      <div className="ml-result-metrics"><div><span>Churn probability</span><strong>{(result.churn_probability * 100).toFixed(1)}%</strong></div><div><span>Decision threshold</span><strong>{(result.decision_threshold * 100).toFixed(1)}%</strong></div><div><span>Model</span><strong>{result.model_name}</strong></div></div>
      <p>{interpretPrediction(result)}</p><small>Prediction record #{result.prediction_id}. This result applies only to the submitted IBM Telco profile.</small>
      <PredictionExplanation explanation={result.explanation} />
    </section>}
  </div>;
}
