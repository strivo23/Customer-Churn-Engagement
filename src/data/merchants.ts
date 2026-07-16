import type { Merchant } from '../types';

export const mockMerchants: Merchant[] = [
  {
    id: 'm1',
    name: 'Acme Corporation',
    industry: 'Enterprise Software',
    revenueCurrentMonth: 45000,
    revenuePrevMonth: 44500,
    ordersCurrentMonth: 1250,
    ordersPrevMonth: 1240,
    loginFrequency30Days: 28,
    unresolvedSupportTickets: 0,
    nps: 9,
    daysUntilRenewal: 185,
    lastActiveDate: '2026-07-15',
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm2',
    name: 'ByteDance Retail',
    industry: 'E-commerce',
    revenueCurrentMonth: 18000,
    revenuePrevMonth: 27000, // 33% decline
    ordersCurrentMonth: 450,
    ordersPrevMonth: 680,   // 33% decline
    loginFrequency30Days: 14,
    unresolvedSupportTickets: 2,
    nps: 6,
    daysUntilRenewal: 40,    // Imminent renewal
    lastActiveDate: '2026-07-10',
    paymentStatus: 'Paid',
    trend: 'Worsening' // Declining revenue + imminent renewal (Trigger Rule 1)
  },
  {
    id: 'm3',
    name: 'Nova Labs',
    industry: 'Healthcare Tech',
    revenueCurrentMonth: 12500,
    revenuePrevMonth: 12500,
    ordersCurrentMonth: 320,
    ordersPrevMonth: 320,
    loginFrequency30Days: 1, // Critical low engagement
    unresolvedSupportTickets: 0,
    nps: 8,
    daysUntilRenewal: 120,
    lastActiveDate: '2026-07-01', // Active 15 days ago
    paymentStatus: 'Paid',
    trend: 'Worsening' // Recent drop in engagement (Trigger Rule 3)
  },
  {
    id: 'm4',
    name: 'Apex Logistics',
    industry: 'Transportation & Logistics',
    revenueCurrentMonth: 31000,
    revenuePrevMonth: 32000,
    ordersCurrentMonth: 890,
    ordersPrevMonth: 920,
    loginFrequency30Days: 22,
    unresolvedSupportTickets: 7, // High support issues
    nps: 4,                      // Detractor
    daysUntilRenewal: 210,
    lastActiveDate: '2026-07-16',
    paymentStatus: 'Paid',
    trend: 'Worsening'
  },
  {
    id: 'm5',
    name: 'Fintech Prime',
    industry: 'Financial Services',
    revenueCurrentMonth: 55000,
    revenuePrevMonth: 55000,
    ordersCurrentMonth: 1500,
    ordersPrevMonth: 1520,
    loginFrequency30Days: 18,
    unresolvedSupportTickets: 4, // High tickets
    nps: 7,
    daysUntilRenewal: 95,
    lastActiveDate: '2026-07-14',
    paymentStatus: 'Overdue',   // Payment overdue + unresolved tickets >= 3 (Trigger Rule 2)
    trend: 'Worsening'
  },
  {
    id: 'm6',
    name: 'Vortex Media',
    industry: 'Media & Entertainment',
    revenueCurrentMonth: 8200,
    revenuePrevMonth: 8100,
    ordersCurrentMonth: 210,
    ordersPrevMonth: 205,
    loginFrequency30Days: 26,
    unresolvedSupportTickets: 1,
    nps: 10,
    daysUntilRenewal: 320,
    lastActiveDate: '2026-07-16',
    paymentStatus: 'Paid',
    trend: 'Improving'
  },
  {
    id: 'm7',
    name: 'Solstice Solar',
    industry: 'Clean Energy',
    revenueCurrentMonth: 15400,
    revenuePrevMonth: 15000,
    ordersCurrentMonth: 410,
    ordersPrevMonth: 400,
    loginFrequency30Days: 19,
    unresolvedSupportTickets: 0,
    nps: 8,
    daysUntilRenewal: 145,
    lastActiveDate: '2026-07-14',
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm8',
    name: 'Zenith Biotech',
    industry: 'Healthcare Tech',
    revenueCurrentMonth: 22000,
    revenuePrevMonth: 20000, // Improving revenue
    ordersCurrentMonth: 580,
    ordersPrevMonth: 520,
    loginFrequency30Days: 25,
    unresolvedSupportTickets: 1, // Resolving support issues (was high before)
    nps: 9,                      // NPS rising
    daysUntilRenewal: 85,
    lastActiveDate: '2026-07-16',
    paymentStatus: 'Paid',
    trend: 'Improving' // Recovering merchant
  },
  {
    id: 'm9',
    name: 'Catalyst EdTech',
    industry: 'Education',
    revenueCurrentMonth: 14200,
    revenuePrevMonth: 14500, // Slight decline
    ordersCurrentMonth: 380,
    ordersPrevMonth: 390,
    loginFrequency30Days: 12,
    unresolvedSupportTickets: 1,
    nps: 7,
    daysUntilRenewal: 28,    // Renewal approaching
    lastActiveDate: '2026-07-13',
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm10',
    name: 'Nexus Cyber',
    industry: 'Enterprise Software',
    revenueCurrentMonth: 62000,
    revenuePrevMonth: 61500,
    ordersCurrentMonth: 1800,
    ordersPrevMonth: 1790,
    loginFrequency30Days: 29,
    unresolvedSupportTickets: 0,
    nps: 9,
    daysUntilRenewal: 240,
    lastActiveDate: '2026-07-16',
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm11',
    name: 'Omega Health',
    industry: 'Healthcare Tech',
    revenueCurrentMonth: 9500,
    revenuePrevMonth: 13000, // Decline
    ordersCurrentMonth: 220,
    ordersPrevMonth: 300,
    loginFrequency30Days: 6,  // Low engagement
    unresolvedSupportTickets: 6, // High tickets
    nps: 5,                  // Detractor
    daysUntilRenewal: 55,
    lastActiveDate: '2026-07-09',
    paymentStatus: 'Failed', // Failed payment
    trend: 'Worsening'
  },
  {
    id: 'm12',
    name: 'Orion Travel',
    industry: 'Travel & Hospitality',
    revenueCurrentMonth: 28000,
    revenuePrevMonth: 28000,
    ordersCurrentMonth: 710,
    ordersPrevMonth: 710,
    loginFrequency30Days: 15,
    unresolvedSupportTickets: 2,
    nps: 8,
    daysUntilRenewal: 110,
    lastActiveDate: '2026-07-12',
    paymentStatus: 'Pending', // Pending invoice
    trend: 'Stable'
  },
  {
    id: 'm13',
    name: 'Quantum Cyber',
    industry: 'Enterprise Software',
    revenueCurrentMonth: 17000,
    revenuePrevMonth: 22000, // Significant decline
    ordersCurrentMonth: 480,
    ordersPrevMonth: 610,
    loginFrequency30Days: 8,  // Low logins
    unresolvedSupportTickets: 1,
    nps: 6,
    daysUntilRenewal: 160,
    lastActiveDate: '2026-07-08',
    paymentStatus: 'Paid',
    trend: 'Worsening'
  },
  {
    id: 'm14',
    name: 'Alpha Agri',
    industry: 'Agriculture Tech',
    revenueCurrentMonth: 11500,
    revenuePrevMonth: 10000, // High growth
    ordersCurrentMonth: 310,
    ordersPrevMonth: 270,
    loginFrequency30Days: 27,
    unresolvedSupportTickets: 0,
    nps: 10,
    daysUntilRenewal: 200,
    lastActiveDate: '2026-07-16',
    paymentStatus: 'Paid',
    trend: 'Improving'
  },
  {
    id: 'm15',
    name: 'Beta Builders',
    industry: 'Real Estate & Construction',
    revenueCurrentMonth: 38000,
    revenuePrevMonth: 38000,
    ordersCurrentMonth: 950,
    ordersPrevMonth: 950,
    loginFrequency30Days: 23,
    unresolvedSupportTickets: 1,
    nps: 8,
    daysUntilRenewal: 135,
    lastActiveDate: '2026-07-15',
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm16',
    name: 'Gamma Foods',
    industry: 'Food & Beverage',
    revenueCurrentMonth: 12000,
    revenuePrevMonth: 12000,
    ordersCurrentMonth: 350,
    ordersPrevMonth: 420, // Order decline
    loginFrequency30Days: 14,
    unresolvedSupportTickets: 2,
    nps: 7,
    daysUntilRenewal: 70,
    lastActiveDate: '2026-07-11',
    paymentStatus: 'Paid',
    trend: 'Worsening'
  },
  {
    id: 'm17',
    name: 'Delta Delivery',
    industry: 'Transportation & Logistics',
    revenueCurrentMonth: 19500,
    revenuePrevMonth: 20000,
    ordersCurrentMonth: 530,
    ordersPrevMonth: 550,
    loginFrequency30Days: 11,
    unresolvedSupportTickets: 5, // High support issues
    nps: 5,
    daysUntilRenewal: 82,
    lastActiveDate: '2026-07-13',
    paymentStatus: 'Overdue',   // Overdue payment + unresolved support >= 3 (Trigger Rule 2)
    trend: 'Worsening'
  },
  {
    id: 'm18',
    name: 'Epsilon Energy',
    industry: 'Clean Energy',
    revenueCurrentMonth: 48000,
    revenuePrevMonth: 47500,
    ordersCurrentMonth: 1120,
    ordersPrevMonth: 1110,
    loginFrequency30Days: 0, // Inactivity
    unresolvedSupportTickets: 0,
    nps: 9,                  // Historical NPS is high
    daysUntilRenewal: 190,
    lastActiveDate: '2026-06-30', // Inactive > 14 days (Trigger Rule 3)
    paymentStatus: 'Paid',
    trend: 'Stable'
  },
  {
    id: 'm19',
    name: 'Zeta Labs',
    industry: 'Healthcare Tech',
    revenueCurrentMonth: 16000,
    revenuePrevMonth: 16000,
    ordersCurrentMonth: 420,
    ordersPrevMonth: 420,
    loginFrequency30Days: 20,
    unresolvedSupportTickets: 4,
    nps: 2,                  // NPS <= 3 Detractor (Trigger Rule 4)
    daysUntilRenewal: 150,
    lastActiveDate: '2026-07-15',
    paymentStatus: 'Paid',
    trend: 'Worsening'
  },
  {
    id: 'm20',
    name: 'Eta Enterprise',
    industry: 'Financial Services',
    revenueCurrentMonth: 70000,
    revenuePrevMonth: 95000, // Major revenue decline (26%)
    ordersCurrentMonth: 1800,
    ordersPrevMonth: 2450, // Major order decline (26%)
    loginFrequency30Days: 15,
    unresolvedSupportTickets: 1,
    nps: 6,
    daysUntilRenewal: 18,    // Very close renewal (< 45 days) (Trigger Rule 1)
    lastActiveDate: '2026-07-14',
    paymentStatus: 'Paid',
    trend: 'Worsening'
  }
];
