import { describe, it, expect } from 'vitest';
import { calculateRisk } from './riskModel';
import { generateRecommendation } from './recommendations';
import type { Merchant } from '../types';

describe('Risk Model Calculations', () => {
  const baseMerchant: Merchant = {
    id: 'test-m',
    name: 'Test Merchant',
    industry: 'Enterprise Software',
    revenueCurrentMonth: 10000,
    revenuePrevMonth: 10000,
    ordersCurrentMonth: 100,
    ordersPrevMonth: 100,
    loginFrequency30Days: 30,
    unresolvedSupportTickets: 0,
    nps: 9,
    daysUntilRenewal: 180,
    lastActiveDate: '2026-07-15', // Active 1 day ago
    paymentStatus: 'Paid',
    trend: 'Stable'
  };

  it('should calculate low risk for a healthy merchant', () => {
    const risk = calculateRisk(baseMerchant);
    expect(risk.score).toBe(0);
    expect(risk.level).toBe('Low');
    expect(risk.priority).toBe('Low');
    expect(risk.overridesTriggered.length).toBe(0);
  });

  it('should increase risk score for revenue decline', () => {
    const decliningMerchant = {
      ...baseMerchant,
      revenueCurrentMonth: 7000, // 30% decline -> +20 pts
      ordersCurrentMonth: 80,   // 20% decline -> +10 pts
    };
    const risk = calculateRisk(decliningMerchant);
    expect(risk.score).toBe(30); // 20 + 10 = 30
    expect(risk.level).toBe('Low'); // 30 < 35 is Low
  });

  it('should trigger Rule 1 (Revenue Crisis & Imminent Renewal)', () => {
    const crisisMerchant = {
      ...baseMerchant,
      revenueCurrentMonth: 7000, // 30% decline
      revenuePrevMonth: 10000,
      daysUntilRenewal: 30,      // Imminent renewal
    };
    const risk = calculateRisk(crisisMerchant);
    // Base score would be: 20 (rev) + 0 (orders) + 0 (logins) + 0 (tickets) + 0 (nps) + 0 (active) + 5 (renewal <= 30) + 0 (payment) = 25
    // But since revenue decline is > 20% and renewal is <= 45 days, Rule 1 triggers.
    // Score should be overridden to 80, priority to Critical.
    expect(risk.score).toBe(80);
    expect(risk.priority).toBe('Critical');
    expect(risk.level).toBe('High');
    expect(risk.overridesTriggered[0]).toContain('Revenue Crisis & Imminent Renewal');
  });

  it('should trigger Rule 2 (Payment Overdue & Support Backlog)', () => {
    const paymentBacklogMerchant = {
      ...baseMerchant,
      paymentStatus: 'Overdue' as const, // +10 pts
      unresolvedSupportTickets: 3,       // +10 pts
    };
    const risk = calculateRisk(paymentBacklogMerchant);
    // Base score would be 20.
    // Overdue + tickets >= 3 triggers Rule 2 override to at least 75 and priority High.
    expect(risk.score).toBe(75);
    expect(risk.priority).toBe('High');
    expect(risk.level).toBe('High');
    expect(risk.overridesTriggered[0]).toContain('Overdue Payment & Support Backlog');
  });

  it('should trigger Rule 3 (Recent Drop in Engagement)', () => {
    const inactiveMerchant = {
      ...baseMerchant,
      lastActiveDate: '2026-06-30', // Inactive 16 days ago -> +10 pts
      nps: 9,                       // High satisfaction
    };
    const risk = calculateRisk(inactiveMerchant);
    // Base score: 10 (inactivity) + 0 = 10 pts.
    // Rule 3 adds +20 points bump -> 30 pts.
    expect(risk.score).toBe(30);
    expect(risk.overridesTriggered[0]).toContain('Recent drop in engagement');
  });

  it('should trigger Rule 4 (Severe Detractor NPS <= 3)', () => {
    const detractorMerchant = {
      ...baseMerchant,
      nps: 2, // detractor NPS <= 3
    };
    const risk = calculateRisk(detractorMerchant);
    // Base score: 15 (nps). Overridden to at least 85, Priority Critical.
    expect(risk.score).toBe(85);
    expect(risk.priority).toBe('Critical');
    expect(risk.level).toBe('High');
    expect(risk.overridesTriggered[0]).toContain('Severe Detractor');
  });

  it('should generate appropriate recommendations based on primary reason', () => {
    const detractorMerchant = {
      ...baseMerchant,
      nps: 2,
    };
    const risk = calculateRisk(detractorMerchant);
    const rec = generateRecommendation(detractorMerchant, risk);
    expect(rec.action).toBe('Schedule Customer Satisfaction Remediation Call');
    expect(rec.playbook).toContain('NPS of 2');
    expect(rec.outreachTemplate).toContain('rating of 2/10');
  });
});
