/** Exact IBM Telco model input shape; intentionally unrelated to Merchant. */
export interface TelcoCustomerInput {
  gender: 'Female' | 'Male';
  SeniorCitizen: 0 | 1;
  Partner: 'Yes' | 'No';
  Dependents: 'Yes' | 'No';
  tenure: number;
  PhoneService: 'Yes' | 'No';
  MultipleLines: 'Yes' | 'No' | 'No phone service';
  InternetService: 'DSL' | 'Fiber optic' | 'No';
  OnlineSecurity: 'Yes' | 'No' | 'No internet service';
  OnlineBackup: 'Yes' | 'No' | 'No internet service';
  DeviceProtection: 'Yes' | 'No' | 'No internet service';
  TechSupport: 'Yes' | 'No' | 'No internet service';
  StreamingTV: 'Yes' | 'No' | 'No internet service';
  StreamingMovies: 'Yes' | 'No' | 'No internet service';
  Contract: 'Month-to-month' | 'One year' | 'Two year';
  PaperlessBilling: 'Yes' | 'No';
  PaymentMethod: 'Electronic check' | 'Mailed check' | 'Bank transfer (automatic)' | 'Credit card (automatic)';
  MonthlyCharges: number;
  TotalCharges: number | null;
}

export interface PredictionResponse {
  prediction_id: number;
  churn_probability: number;
  predicted_class: 0 | 1;
  predicted_label: 'No Churn' | 'Churn';
  model_name: string;
  decision_threshold: number;
  explanation?: PredictionExplanation;
}

export interface ExplanationContribution {
  feature: TelcoFeatureName;
  direction: 'toward_churn' | 'away_from_churn';
  value: number;
}

export interface AvailablePredictionExplanation {
  available: true;
  method: 'Tree SHAP' | string;
  output_scale: 'raw_log_odds';
  baseline_value: number;
  model_score: number;
  contributions: ExplanationContribution[];
  remaining_contribution: number;
  remaining_feature_count: number;
  caveat: string;
}

export interface UnavailablePredictionExplanation {
  available: false;
  code: 'explanation_unavailable' | string;
  message: string;
}

export type PredictionExplanation = AvailablePredictionExplanation | UnavailablePredictionExplanation;

export interface PredictionHistoryItem {
  id: number;
  churn_probability: string;
  predicted_class: 0 | 1;
  predicted_label: 'No Churn' | 'Churn';
  model_name: string;
  decision_threshold: string;
  created_at: string;
}

export interface PredictionHistoryPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: PredictionHistoryItem[];
}

export type TelcoFeatureName = keyof TelcoCustomerInput;
export type TelcoFormValues = Record<TelcoFeatureName, string>;

export interface TelcoFieldDefinition {
  name: TelcoFeatureName;
  label: string;
  kind: 'text' | 'number' | 'select';
  options?: readonly string[];
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
}

export interface TelcoFieldGroup {
  title: string;
  description: string;
  fields: readonly TelcoFieldDefinition[];
}
