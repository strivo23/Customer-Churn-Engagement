import type { PredictionExplanation as ExplanationData } from '../telcoTypes';

interface PredictionExplanationProps {
  explanation?: ExplanationData;
}

const FIELD_LABELS: Record<string, string> = {
  gender: 'Gender',
  SeniorCitizen: 'Senior citizen indicator',
  Partner: 'Partner',
  Dependents: 'Dependents',
  tenure: 'Months with provider',
  PhoneService: 'Phone service',
  MultipleLines: 'Multiple lines',
  InternetService: 'Internet service',
  OnlineSecurity: 'Online security',
  OnlineBackup: 'Online backup',
  DeviceProtection: 'Device protection',
  TechSupport: 'Technical support',
  StreamingTV: 'TV streaming',
  StreamingMovies: 'Movie streaming',
  Contract: 'Contract term',
  PaperlessBilling: 'Paperless billing',
  PaymentMethod: 'Payment method',
  MonthlyCharges: 'Monthly charges',
  TotalCharges: 'Total charges',
};

/** Present signed Tree SHAP effects without suggesting that they are causes. */
export default function PredictionExplanation({ explanation }: PredictionExplanationProps) {
  if (!explanation?.available) {
    return <section className="ml-explanation" aria-labelledby="ml-explanation-title">
      <h3 id="ml-explanation-title">Prediction explanation</h3>
      <p role="status">{explanation?.message ?? 'Prediction factors are not available for this result.'}</p>
    </section>;
  }

  return <section className="ml-explanation" aria-labelledby="ml-explanation-title">
    <div className="ml-explanation-heading">
      <div><span className="ml-eyebrow">IBM TELCO MODEL</span><h3 id="ml-explanation-title">What influenced this score</h3></div>
      <span className="ml-explanation-method">{explanation.method}</span>
    </div>
    <p className="ml-explanation-intro">
      SHAP splits the model score into a baseline and feature contributions. Positive contributions move the model score toward churn; negative contributions move it away.
    </p>
    <div className="ml-explanation-scale" aria-label="Explanation scale and baseline">
      <span>Baseline log-odds <strong>{explanation.baseline_value.toFixed(3)}</strong></span>
      <span>This profile <strong>{explanation.model_score.toFixed(3)}</strong></span>
    </div>
    {explanation.contributions.length > 0 ? <ul className="ml-explanation-list">
      {explanation.contributions.map((item) => <li key={item.feature}>
        <strong>{FIELD_LABELS[item.feature] ?? item.feature}</strong>
        <span className={`ml-explanation-direction ${item.direction}`}>
          {item.direction === 'toward_churn' ? 'Moves toward churn' : 'Moves away from churn'}
        </span>
        <output aria-label={`${FIELD_LABELS[item.feature] ?? item.feature} contribution, ${item.value >= 0 ? 'plus' : 'minus'} ${Math.abs(item.value).toFixed(3)} log-odds`}>
          {item.value >= 0 ? '+' : '−'}{Math.abs(item.value).toFixed(3)}
        </output>
      </li>)}
      {explanation.remaining_feature_count > 0 && <li className="ml-explanation-other">
        <strong>Other {explanation.remaining_feature_count} fields combined</strong>
        <span>Remaining contributions</span>
        <output aria-label={`Other fields combined contribution, ${explanation.remaining_contribution >= 0 ? 'plus' : 'minus'} ${Math.abs(explanation.remaining_contribution).toFixed(3)} log-odds`}>
          {explanation.remaining_contribution >= 0 ? '+' : '−'}{Math.abs(explanation.remaining_contribution).toFixed(3)}
        </output>
      </li>}
    </ul> : <p>No individual field contributions were returned for this profile.</p>}
    <p className="ml-explanation-caveat">
      Contributions are in log-odds (raw model-score) units, not percentage points. They describe how this model used IBM Telco fields; they are not causes, advice, or merchant-specific insights.
    </p>
  </section>;
}
