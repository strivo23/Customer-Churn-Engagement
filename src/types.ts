export type PaymentStatus = 'Paid' | 'Failed' | 'Pending' | 'Overdue';
export type TrendDirection = 'Improving' | 'Stable' | 'Worsening';
export type RiskLevel = 'Low' | 'Medium' | 'High';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Merchant {
  id: string;
  name: string;
  industry: string;
  revenueCurrentMonth: number;
  revenuePrevMonth: number;
  ordersCurrentMonth: number;
  ordersPrevMonth: number;
  loginFrequency30Days: number;
  unresolvedSupportTickets: number;
  nps: number;
  daysUntilRenewal: number;
  lastActiveDate: string; // YYYY-MM-DD format
  paymentStatus: PaymentStatus;
  trend: TrendDirection;
  outreachLog?: Array<{ date: string; method: string; content: string }>;
}

export interface RiskBreakdownElement {
  factor: string;
  points: number;
  description: string;
}

export interface RiskCalculation {
  score: number; // 0 to 100
  level: RiskLevel;
  priority: PriorityLevel;
  breakdown: RiskBreakdownElement[];
  overridesTriggered: string[];
  primaryReason: string;
  supportingFactors: string[];
  urgencyScore: number;
}

export interface Recommendation {
  action: string;
  playbook: string;
  outreachTemplate: string;
}

export interface AnalyzedMerchant extends Merchant {
  riskAnalysis: RiskCalculation;
  recommendation: Recommendation;
}
