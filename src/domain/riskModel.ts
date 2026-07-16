import type { Merchant, RiskCalculation, RiskBreakdownElement, RiskLevel, PriorityLevel } from '../types';

export const EVALUATION_DATE = new Date('2026-07-16');

export function calculateRisk(merchant: Merchant): RiskCalculation {
  const breakdown: RiskBreakdownElement[] = [];
  const overridesTriggered: string[] = [];
  
  // 1. Revenue Decline (Max 20 pts)
  const revChange = merchant.revenuePrevMonth > 0 
    ? (merchant.revenueCurrentMonth - merchant.revenuePrevMonth) / merchant.revenuePrevMonth 
    : 0;
  let revPoints = 0;
  let revDesc = 'Revenue is stable or growing';
  if (revChange < 0) {
    const declinePct = Math.abs(revChange) * 100;
    if (declinePct > 25) {
      revPoints = 20;
      revDesc = `Significant revenue decline: -${declinePct.toFixed(1)}%`;
    } else if (declinePct >= 10) {
      revPoints = 12;
      revDesc = `Moderate revenue decline: -${declinePct.toFixed(1)}%`;
    } else {
      revPoints = 5;
      revDesc = `Minor revenue decline: -${declinePct.toFixed(1)}%`;
    }
  }
  breakdown.push({ factor: 'Revenue Decline', points: revPoints, description: revDesc });

  // 2. Order Decline (Max 10 pts)
  const orderChange = merchant.ordersPrevMonth > 0 
    ? (merchant.ordersCurrentMonth - merchant.ordersPrevMonth) / merchant.ordersPrevMonth 
    : 0;
  let orderPoints = 0;
  let orderDesc = 'Order volume is stable or growing';
  if (orderChange < 0) {
    const declinePct = Math.abs(orderChange) * 100;
    if (declinePct > 15) {
      orderPoints = 10;
      orderDesc = `Significant order decline: -${declinePct.toFixed(1)}%`;
    } else {
      orderPoints = 5;
      orderDesc = `Minor order decline: -${declinePct.toFixed(1)}%`;
    }
  }
  breakdown.push({ factor: 'Order Decline', points: orderPoints, description: orderDesc });

  // 3. Login Frequency (Max 15 pts)
  let loginPoints = 0;
  let loginDesc = 'Daily login activity';
  if (merchant.loginFrequency30Days <= 1) {
    loginPoints = 15;
    loginDesc = 'Critical low engagement: 0-1 logins in last 30 days';
  } else if (merchant.loginFrequency30Days < 10) {
    loginPoints = 10;
    loginDesc = `Low engagement: ${merchant.loginFrequency30Days} logins in last 30 days`;
  } else if (merchant.loginFrequency30Days < 25) {
    loginPoints = 5;
    loginDesc = `Moderate engagement: ${merchant.loginFrequency30Days} logins in last 30 days`;
  }
  breakdown.push({ factor: 'Login Frequency', points: loginPoints, description: loginDesc });

  // 4. Unresolved Support Tickets (Max 15 pts)
  let ticketPoints = 0;
  let ticketDesc = 'No unresolved support tickets';
  if (merchant.unresolvedSupportTickets > 5) {
    ticketPoints = 15;
    ticketDesc = `Critical support backlog: ${merchant.unresolvedSupportTickets} unresolved tickets`;
  } else if (merchant.unresolvedSupportTickets >= 3) {
    ticketPoints = 10;
    ticketDesc = `High support backlog: ${merchant.unresolvedSupportTickets} unresolved tickets`;
  } else if (merchant.unresolvedSupportTickets >= 1) {
    ticketPoints = 5;
    ticketDesc = `Moderate support backlog: ${merchant.unresolvedSupportTickets} unresolved tickets`;
  }
  breakdown.push({ factor: 'Support Tickets', points: ticketPoints, description: ticketDesc });

  // 5. Customer Satisfaction / NPS (Max 15 pts)
  let npsPoints = 0;
  let npsDesc = `Promoter rating (NPS ${merchant.nps})`;
  if (merchant.nps < 5) {
    npsPoints = 15;
    npsDesc = `Critical detractor rating (NPS ${merchant.nps})`;
  } else if (merchant.nps <= 6) {
    npsPoints = 10;
    npsDesc = `Detractor rating (NPS ${merchant.nps})`;
  } else if (merchant.nps <= 8) {
    npsPoints = 5;
    npsDesc = `Passive rating (NPS ${merchant.nps})`;
  }
  breakdown.push({ factor: 'Customer NPS', points: npsPoints, description: npsDesc });

  // 6. Last Active Inactivity (Max 10 pts)
  const lastActiveDate = new Date(merchant.lastActiveDate);
  const diffTime = Math.abs(EVALUATION_DATE.getTime() - lastActiveDate.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  let activePoints = 0;
  let activeDesc = `Active within last 3 days (${diffDays} days ago)`;
  if (diffDays > 14) {
    activePoints = 10;
    activeDesc = `Inactive for over 14 days (${diffDays} days ago)`;
  } else if (diffDays >= 8) {
    activePoints = 6;
    activeDesc = `Inactive for 8-14 days (${diffDays} days ago)`;
  } else if (diffDays >= 4) {
    activePoints = 3;
    activeDesc = `Inactive for 4-7 days (${diffDays} days ago)`;
  }
  breakdown.push({ factor: 'Inactivity', points: activePoints, description: activeDesc });

  // 7. Renewal Timing (Max 5 pts)
  let renewalPoints = 0;
  let renewalDesc = `Renewal safe (${merchant.daysUntilRenewal} days remaining)`;
  if (merchant.daysUntilRenewal <= 30) {
    renewalPoints = 5;
    renewalDesc = `Urgent renewal approaching: ${merchant.daysUntilRenewal} days remaining`;
  } else if (merchant.daysUntilRenewal <= 60) {
    renewalPoints = 3;
    renewalDesc = `Renewal approaching: ${merchant.daysUntilRenewal} days remaining`;
  }
  breakdown.push({ factor: 'Renewal Schedule', points: renewalPoints, description: renewalDesc });

  // 8. Payment Status (Max 10 pts)
  let paymentPoints = 0;
  let paymentDesc = 'Billing is up to date (Paid)';
  if (merchant.paymentStatus === 'Overdue') {
    paymentPoints = 10;
    paymentDesc = 'Invoice is overdue';
  } else if (merchant.paymentStatus === 'Failed') {
    paymentPoints = 8;
    paymentDesc = 'Last payment failed';
  } else if (merchant.paymentStatus === 'Pending') {
    paymentPoints = 3;
    paymentDesc = 'Payment pending';
  }
  breakdown.push({ factor: 'Payment Status', points: paymentPoints, description: paymentDesc });

  // Calculate Base Score
  let score = breakdown.reduce((sum, item) => sum + item.points, 0);
  
  // Set default Priority based on base score
  let priority: PriorityLevel = 'Low';
  if (score >= 70) priority = 'High';
  else if (score >= 35) priority = 'Medium';

  // Apply Business Override Rules
  
  // Rule 1: Revenue Decline > 20% AND Renewal <= 45 days
  const isRevenueCrisis = revChange < 0 && Math.abs(revChange) > 0.20;
  const isImminentRenewal = merchant.daysUntilRenewal <= 45;
  if (isRevenueCrisis && isImminentRenewal) {
    if (score < 80) {
      score = 80;
    }
    priority = 'Critical';
    overridesTriggered.push('Revenue Crisis & Imminent Renewal: Severe risk of non-renewal with dropping revenue.');
  }

  // Rule 2: Payment Overdue AND Support Tickets >= 3
  const isPaymentOverdue = merchant.paymentStatus === 'Overdue';
  const isSupportBacklog = merchant.unresolvedSupportTickets >= 3;
  if (isPaymentOverdue && isSupportBacklog) {
    if (score < 75) {
      score = 75;
    }
    if (priority !== 'Critical') {
      priority = 'High';
    }
    overridesTriggered.push('Overdue Payment & Support Backlog: Invoices outstanding while client faces high tickets.');
  }

  // Rule 3: Last active > 14 days ago and historical NPS >= 8 (Recent drop in engagement)
  const isRecentlyInactive = diffDays > 14;
  const wasHighlySatisfied = merchant.nps >= 8;
  if (isRecentlyInactive && wasHighlySatisfied) {
    score = Math.min(100, score + 20);
    if (score >= 70) {
      priority = 'High';
    }
    overridesTriggered.push('Recent drop in engagement: Inactivity detected in an historically highly satisfied customer.');
  }

  // Rule 4: Severe Detractor (NPS <= 3)
  if (merchant.nps <= 3) {
    if (score < 85) {
      score = 85;
    }
    priority = 'Critical';
    overridesTriggered.push('Severe Detractor: Extremely low customer satisfaction score (NPS <= 3).');
  }

  // Final Cap
  score = Math.min(100, Math.max(0, score));

  // Classify risk level
  let level: RiskLevel = 'Low';
  if (score >= 70) {
    level = 'High';
  } else if (score >= 35) {
    level = 'Medium';
  }

  // Identify Primary Reason
  let primaryReason = '';
  if (overridesTriggered.length > 0) {
    primaryReason = overridesTriggered[0].split(':')[0];
  } else {
    // Find the factor that contributed the most points
    const sortedBreakdown = [...breakdown].sort((a, b) => b.points - a.points);
    if (sortedBreakdown[0].points > 0) {
      primaryReason = sortedBreakdown[0].factor;
    } else {
      primaryReason = 'Account is Stable';
    }
  }

  // Supporting Factors: Next 3 highest contributors (points > 0)
  const contributingFactors = breakdown
    .filter(item => item.points > 0 && item.factor !== primaryReason)
    .sort((a, b) => b.points - a.points);
  
  const supportingFactors = contributingFactors.slice(0, 3).map(item => item.factor);

  // Calculate Urgency Score
  let priorityWeight = 10;
  if (priority === 'Critical') priorityWeight = 100;
  else if (priority === 'High') priorityWeight = 70;
  else if (priority === 'Medium') priorityWeight = 40;

  const renewalFactor = Math.min(merchant.daysUntilRenewal, 100);
  const trendAdjustment = merchant.trend === 'Worsening' ? 5 : merchant.trend === 'Improving' ? -5 : 0;

  const urgencyScore = (score * 0.5) + ((100 - renewalFactor) * 0.3) + (priorityWeight * 0.2) + trendAdjustment;

  return {
    score,
    level,
    priority,
    breakdown,
    overridesTriggered,
    primaryReason,
    supportingFactors,
    urgencyScore
  };
}
