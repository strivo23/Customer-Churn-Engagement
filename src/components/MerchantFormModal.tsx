import React, { useState, useEffect } from 'react';
import { X, Save } from 'lucide-react';
import type { Merchant, PaymentStatus, TrendDirection } from '../types';

interface MerchantFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (merchantData: Omit<Merchant, 'id'>) => void;
  initialData?: Merchant;
  title: string;
}

const INDUSTRIES = [
  'Enterprise Software',
  'E-commerce',
  'Healthcare Tech',
  'Transportation & Logistics',
  'Financial Services',
  'Media & Entertainment',
  'Clean Energy',
  'Education',
  'Travel & Hospitality',
  'Agriculture Tech',
  'Real Estate & Construction',
  'Food & Beverage'
];

export const MerchantFormModal: React.FC<MerchantFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  title,
}) => {
  // Form states
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [revenueCurrentMonth, setRevenueCurrentMonth] = useState<number>(10000);
  const [revenuePrevMonth, setRevenuePrevMonth] = useState<number>(10000);
  const [ordersCurrentMonth, setOrdersCurrentMonth] = useState<number>(100);
  const [ordersPrevMonth, setOrdersPrevMonth] = useState<number>(100);
  const [loginFrequency30Days, setLoginFrequency30Days] = useState<number>(20);
  const [unresolvedSupportTickets, setUnresolvedSupportTickets] = useState<number>(0);
  const [nps, setNps] = useState<number>(8);
  const [daysUntilRenewal, setDaysUntilRenewal] = useState<number>(180);
  const [lastActiveDate, setLastActiveDate] = useState('2026-07-15');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Paid');
  const [trend, setTrend] = useState<TrendDirection>('Stable');

  const [error, setError] = useState('');

  // Populate data when modal opens in edit mode
  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setIndustry(initialData.industry);
      setRevenueCurrentMonth(initialData.revenueCurrentMonth);
      setRevenuePrevMonth(initialData.revenuePrevMonth);
      setOrdersCurrentMonth(initialData.ordersCurrentMonth);
      setOrdersPrevMonth(initialData.ordersPrevMonth);
      setLoginFrequency30Days(initialData.loginFrequency30Days);
      setUnresolvedSupportTickets(initialData.unresolvedSupportTickets);
      setNps(initialData.nps);
      setDaysUntilRenewal(initialData.daysUntilRenewal);
      setLastActiveDate(initialData.lastActiveDate);
      setPaymentStatus(initialData.paymentStatus);
      setTrend(initialData.trend);
    } else {
      // Reset form for create mode
      setName('');
      setIndustry(INDUSTRIES[0]);
      setRevenueCurrentMonth(10000);
      setRevenuePrevMonth(10000);
      setOrdersCurrentMonth(100);
      setOrdersPrevMonth(100);
      setLoginFrequency30Days(20);
      setUnresolvedSupportTickets(0);
      setNps(8);
      setDaysUntilRenewal(180);
      setLastActiveDate('2026-07-15');
      setPaymentStatus('Paid');
      setTrend('Stable');
    }
    setError('');
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setError('Merchant name is required.');
      return;
    }

    if (loginFrequency30Days < 0 || loginFrequency30Days > 30) {
      setError('Login frequency must be between 0 and 30 days.');
      return;
    }

    if (nps < 0 || nps > 10) {
      setError('NPS score must be between 0 and 10.');
      return;
    }

    if (revenueCurrentMonth < 0 || revenuePrevMonth < 0 || ordersCurrentMonth < 0 || ordersPrevMonth < 0 || unresolvedSupportTickets < 0) {
      setError('Numerical metrics cannot be negative.');
      return;
    }

    onSubmit({
      name,
      industry,
      revenueCurrentMonth,
      revenuePrevMonth,
      ordersCurrentMonth,
      ordersPrevMonth,
      loginFrequency30Days,
      unresolvedSupportTickets,
      nps,
      daysUntilRenewal,
      lastActiveDate,
      paymentStatus,
      trend,
    });
  };

  return (
    <div className={`modal-backdrop ${isOpen ? 'open' : ''}`} onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="drawer-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {error && (
            <div className="alert-box danger" style={{ padding: '12px' }}>
              <div className="alert-box-title" style={{ fontSize: '13px' }}>
                <span>Error: {error}</span>
              </div>
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Merchant Name</label>
              <input 
                type="text" 
                className="form-input" 
                value={name} 
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Acme Retail"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Industry</label>
              <select 
                className="select-filter" 
                style={{ width: '100%' }}
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
              >
                {INDUSTRIES.map(ind => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Revenue Current Month ($)</label>
              <input 
                type="number" 
                className="form-input" 
                value={revenueCurrentMonth} 
                onChange={(e) => setRevenueCurrentMonth(Number(e.target.value))}
                min={0}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Revenue Previous Month ($)</label>
              <input 
                type="number" 
                className="form-input" 
                value={revenuePrevMonth} 
                onChange={(e) => setRevenuePrevMonth(Number(e.target.value))}
                min={0}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Orders Current Month</label>
              <input 
                type="number" 
                className="form-input" 
                value={ordersCurrentMonth} 
                onChange={(e) => setOrdersCurrentMonth(Number(e.target.value))}
                min={0}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Orders Previous Month</label>
              <input 
                type="number" 
                className="form-input" 
                value={ordersPrevMonth} 
                onChange={(e) => setOrdersPrevMonth(Number(e.target.value))}
                min={0}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Login Frequency (Last 30 Days)</label>
              <input 
                type="number" 
                className="form-input" 
                value={loginFrequency30Days} 
                onChange={(e) => setLoginFrequency30Days(Number(e.target.value))}
                min={0}
                max={30}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Unresolved Support Tickets</label>
              <input 
                type="number" 
                className="form-input" 
                value={unresolvedSupportTickets} 
                onChange={(e) => setUnresolvedSupportTickets(Number(e.target.value))}
                min={0}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">NPS Score (0 - 10)</label>
              <input 
                type="number" 
                className="form-input" 
                value={nps} 
                onChange={(e) => setNps(Number(e.target.value))}
                min={0}
                max={10}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Days Until Renewal</label>
              <input 
                type="number" 
                className="form-input" 
                value={daysUntilRenewal} 
                onChange={(e) => setDaysUntilRenewal(Number(e.target.value))}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Last Active Date</label>
              <input 
                type="date" 
                className="form-input" 
                value={lastActiveDate} 
                onChange={(e) => setLastActiveDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Payment Status</label>
              <select 
                className="select-filter" 
                style={{ width: '100%' }}
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              >
                <option value="Paid">Paid</option>
                <option value="Failed">Failed</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Trend</label>
              <select 
                className="select-filter" 
                style={{ width: '100%' }}
                value={trend}
                onChange={(e) => setTrend(e.target.value as TrendDirection)}
              >
                <option value="Stable">Stable</option>
                <option value="Improving">Improving</option>
                <option value="Worsening">Worsening</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Save size={16} /> Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default MerchantFormModal;
