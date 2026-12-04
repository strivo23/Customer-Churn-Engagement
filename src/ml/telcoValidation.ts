import type { PredictionResponse, TelcoCustomerInput, TelcoFeatureName, TelcoFieldGroup, TelcoFormValues } from './telcoTypes';

const yesNo = ['Yes', 'No'] as const;
const yesNoPhone = ['Yes', 'No', 'No phone service'] as const;
const yesNoInternet = ['Yes', 'No', 'No internet service'] as const;

/** The 19 model fields and their UI grouping mirror the Django request serializer. */
export const TELCO_FIELD_GROUPS: readonly TelcoFieldGroup[] = [
  {
    title: 'Customer information',
    description: 'Basic customer profile and tenure with the telecom provider.',
    fields: [
      { name: 'gender', label: 'Gender', kind: 'select', options: ['Female', 'Male'] },
      { name: 'SeniorCitizen', label: 'Senior citizen', kind: 'select', options: ['0', '1'], hint: '0 = No, 1 = Yes' },
      { name: 'Partner', label: 'Has a partner', kind: 'select', options: yesNo },
      { name: 'Dependents', label: 'Has dependents', kind: 'select', options: yesNo },
      { name: 'tenure', label: 'Tenure (months)', kind: 'number', min: 0, max: 72, step: 1 },
    ],
  },
  {
    title: 'Services',
    description: 'Phone, internet, and add-on service selections from the IBM Telco schema.',
    fields: [
      { name: 'PhoneService', label: 'Phone service', kind: 'select', options: yesNo },
      { name: 'MultipleLines', label: 'Multiple lines', kind: 'select', options: yesNoPhone },
      { name: 'InternetService', label: 'Internet service', kind: 'select', options: ['DSL', 'Fiber optic', 'No'] },
      { name: 'OnlineSecurity', label: 'Online security', kind: 'select', options: yesNoInternet },
      { name: 'OnlineBackup', label: 'Online backup', kind: 'select', options: yesNoInternet },
      { name: 'DeviceProtection', label: 'Device protection', kind: 'select', options: yesNoInternet },
      { name: 'TechSupport', label: 'Tech support', kind: 'select', options: yesNoInternet },
      { name: 'StreamingTV', label: 'Streaming TV', kind: 'select', options: yesNoInternet },
      { name: 'StreamingMovies', label: 'Streaming movies', kind: 'select', options: yesNoInternet },
    ],
  },
  {
    title: 'Contract and billing',
    description: 'Contract term and billing features used by this telecom model.',
    fields: [
      { name: 'Contract', label: 'Contract', kind: 'select', options: ['Month-to-month', 'One year', 'Two year'] },
      { name: 'PaperlessBilling', label: 'Paperless billing', kind: 'select', options: yesNo },
      { name: 'PaymentMethod', label: 'Payment method', kind: 'select', options: ['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)'] },
      { name: 'MonthlyCharges', label: 'Monthly charges', kind: 'number', min: 0, step: 0.01 },
      { name: 'TotalCharges', label: 'Total charges', kind: 'number', min: 0, step: 0.01, hint: 'Leave blank when unknown; the model preprocessing will impute it.' },
    ],
  },
];

export const TELCO_FEATURE_NAMES = TELCO_FIELD_GROUPS.flatMap(group => group.fields.map(field => field.name));

export interface ValidationResult {
  payload: TelcoCustomerInput | null;
  errors: Partial<Record<TelcoFeatureName | 'form', string>>;
}

function isFiniteNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Validate form values to match required fields, category choices, and numeric bounds in Django. */
export function validateTelcoForm(values: Record<string, string>): ValidationResult {
  const errors: ValidationResult['errors'] = {};
  const expected = new Set<string>(TELCO_FEATURE_NAMES);
  const unexpected = Object.keys(values).filter(key => !expected.has(key));
  if (unexpected.length > 0) {
    errors.form = `Unsupported field(s): ${unexpected.join(', ')}. Merchant fields are not Telco model inputs.`;
    return { payload: null, errors };
  }

  const parsed: Partial<TelcoCustomerInput> = {};
  for (const group of TELCO_FIELD_GROUPS) {
    for (const field of group.fields) {
      const raw = values[field.name] ?? '';
      if (field.kind === 'select') {
        if (!raw) {
          errors[field.name] = 'Choose an option.';
        } else if (!field.options?.includes(raw)) {
          errors[field.name] = 'Choose one of the listed options.';
        } else if (field.name === 'SeniorCitizen') {
          parsed.SeniorCitizen = Number(raw) as 0 | 1;
        } else {
          (parsed as Record<string, unknown>)[field.name] = raw;
        }
        continue;
      }

      if (field.name === 'TotalCharges' && raw.trim() === '') {
        parsed.TotalCharges = null;
        continue;
      }
      const numeric = isFiniteNumber(raw);
      if (numeric === null) {
        errors[field.name] = 'Enter a valid number.';
      } else if (field.name === 'tenure' && (!Number.isInteger(numeric) || numeric < 0 || numeric > 72)) {
        errors.tenure = 'Enter a whole number from 0 to 72.';
      } else if (numeric < (field.min ?? Number.NEGATIVE_INFINITY) || (field.max !== undefined && numeric > field.max)) {
        errors[field.name] = `Enter a value of ${field.min ?? 0} or greater${field.max === undefined ? '' : ` and no more than ${field.max}`}.`;
      } else if (field.name === 'MonthlyCharges') {
        parsed.MonthlyCharges = numeric;
      } else if (field.name === 'TotalCharges') {
        parsed.TotalCharges = numeric;
      } else if (field.name === 'tenure') {
        parsed.tenure = numeric;
      }
    }
  }

  if (Object.keys(values).some(key => !expected.has(key))) {
    errors.form = 'Only IBM Telco fields can be submitted.';
  }
  if (Object.keys(errors).length > 0) return { payload: null, errors };
  return { payload: parsed as TelcoCustomerInput, errors: {} };
}

export function createEmptyTelcoForm(): TelcoFormValues {
  return Object.fromEntries(TELCO_FEATURE_NAMES.map(name => [name, ''])) as TelcoFormValues;
}

/** Explain the class only relative to the model's own decision threshold. */
export function interpretPrediction(prediction: Pick<PredictionResponse, 'churn_probability' | 'predicted_class' | 'decision_threshold'>): string {
  const percentage = (prediction.churn_probability * 100).toFixed(1);
  const threshold = (prediction.decision_threshold * 100).toFixed(1);
  return prediction.predicted_class === 1
    ? `The model classified this Telco profile as Churn: its estimated probability (${percentage}%) is at or above its ${threshold}% decision threshold.`
    : `The model classified this Telco profile as No Churn: its estimated probability (${percentage}%) is below its ${threshold}% decision threshold.`;
}
