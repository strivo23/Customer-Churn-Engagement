import React, { useState, useEffect } from 'react';
import { X, Copy, Check, AlertTriangle, Mail, Calendar, CreditCard, Clock, Activity, MessageSquare, Sparkles, Edit, Trash2 } from 'lucide-react';
import type { AnalyzedMerchant } from '../types';

interface MerchantDrawerProps {
  merchant: AnalyzedMerchant | null;
  onClose: () => void;
  onEditMerchant: (merchant: AnalyzedMerchant) => void;
  onDeleteMerchant: (merchantId: string) => void;
  onAddOutreachLog: (merchantId: string, method: string, content: string) => void;
}

export const MerchantDrawer: React.FC<MerchantDrawerProps> = ({ 
  merchant, 
  onClose,
  onEditMerchant,
  onDeleteMerchant,
  onAddOutreachLog,
}) => {
  const [copied, setCopied] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const [directMessage, setDirectMessage] = useState('');
  const [outreachMethod, setOutreachMethod] = useState('In-App Chat');
  const [messageSentStatus, setMessageSentStatus] = useState('');

  useEffect(() => {
    if (merchant) {
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  }, [merchant]);

  // Pre-populate message when merchant changes
  useEffect(() => {
    if (merchant) {
      const reason = merchant.riskAnalysis.primaryReason;
      let msg = '';
      if (reason === 'Revenue Decline' || reason === 'Revenue Crisis & Imminent Renewal') {
        msg = `Hi Team, let's set up an executive alignment session to address your recent transaction drop and make sure you're getting full ROI.`;
      } else if (reason === 'Login Frequency' || reason === 'Recent drop in engagement') {
        msg = `Hi, I noticed account logins have slowed down. Would you like to host a training refresher for your active users or onboard new teammates?`;
      } else if (reason === 'Support Tickets' || reason === 'Overdue Payment & Support Backlog') {
        msg = `Hello, I've escalated your open tickets to our Engineering Directors. Let's schedule a brief sync to verify the roadmap to resolution.`;
      } else if (reason === 'Customer NPS' || reason === 'Severe Detractor') {
        msg = `Hi, thank you for rating us. I want to connect directly with your team and our Product Lead to address the roadblocks you face.`;
      } else if (reason === 'Payment Status') {
        msg = `Hi, I'm checking in regarding your subscription invoice which is flagged as ${merchant.paymentStatus}. Let's coordinate payment options.`;
      } else if (reason === 'Renewal Schedule') {
        msg = `Hi Team, hard to believe, but your subscription renews in ${merchant.daysUntilRenewal} days. Let's connect for 10 minutes to plan.`;
      } else if (reason === 'Inactivity') {
        msg = `Hi, it's been a few days since your last login. Let me know if you need help clearing any integration bottlenecks or workspace setup.`;
      } else {
        msg = `Hi, checking in to see how your team is adopting the platform and if there are new goals we can support this quarter!`;
      }
      setDirectMessage(msg);
      setOutreachMethod('In-App Chat');
      setMessageSentStatus('');
    }
  }, [merchant]);

  if (!merchant) return null;

  const handleSendMessage = () => {
    if (!directMessage.trim() || !merchant) return;
    onAddOutreachLog(merchant.id, outreachMethod, directMessage);
    setMessageSentStatus(`Outreach logged: ${outreachMethod} sent successfully!`);
    setDirectMessage('');
    setTimeout(() => {
      setMessageSentStatus('');
    }, 3000);
  };

  const risk = merchant.riskAnalysis;
  const rec = merchant.recommendation;

  const handleCopy = () => {
    navigator.clipboard.writeText(rec.outreachTemplate);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'High': return 'var(--color-danger)';
      case 'Medium': return 'var(--color-warning)';
      case 'Low':
      default:
        return 'var(--color-success)';
    }
  };

  // Safe Close Handler
  const handleClose = () => {
    setIsOpen(false);
    setTimeout(onClose, 250); // let animation finish
  };

  const revDeclinePct = merchant.revenuePrevMonth > 0
    ? ((merchant.revenueCurrentMonth - merchant.revenuePrevMonth) / merchant.revenuePrevMonth) * 100
    : 0;

  const orderDeclinePct = merchant.ordersPrevMonth > 0
    ? ((merchant.ordersCurrentMonth - merchant.ordersPrevMonth) / merchant.ordersPrevMonth) * 100
    : 0;

  return (
    <div 
      className={`drawer-backdrop ${isOpen ? 'open' : ''}`}
      onClick={handleClose}
    >
      <div 
        className="drawer-content"
        onClick={(e) => e.stopPropagation()} // Prevent closing when clicking drawer content
      >
        {/* Drawer Header */}
        <div className="drawer-header">
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: '22px', fontWeight: '700' }}>{merchant.name}</h2>
            <span style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>{merchant.industry}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button 
              className="btn btn-secondary text-sm" 
              onClick={() => onEditMerchant(merchant)}
              style={{ padding: '6px 12px', border: '1px solid var(--border-color)' }}
              title="Edit Merchant Details"
            >
              <Edit size={14} /> Edit
            </button>
            <button 
              className="btn text-sm" 
              onClick={() => onDeleteMerchant(merchant.id)}
              style={{ padding: '6px 12px', backgroundColor: 'var(--color-danger-light)', color: 'var(--color-danger)', border: 'none' }}
              title="Delete Merchant"
            >
              <Trash2 size={14} /> Delete
            </button>
            <button className="drawer-close-btn" onClick={handleClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="drawer-body">
          {/* Section: Risk Score Gauge */}
          <div className="gauge-outer">
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
              <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)' }}>Risk Score</span>
              <span className={`badge badge-${risk.level.toLowerCase()}`} style={{ fontSize: '13px' }}>
                {risk.level} Risk
              </span>
            </div>
            
            <div className="gauge-score" style={{ color: getRiskColor(risk.level) }}>
              {risk.score}<span style={{ fontSize: '20px', color: 'var(--text-tertiary)', fontWeight: '500' }}>/100</span>
            </div>

            <div className="gauge-progress-container">
              <div 
                className={`gauge-progress-bar ${risk.level.toLowerCase()}`} 
                style={{ width: `${risk.score}%` }} 
              />
            </div>

            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-tertiary)' }}>
              <span>Low (0-34)</span>
              <span>Medium (35-69)</span>
              <span>High (70-100)</span>
            </div>
          </div>

          {/* Business Override Warning Box (if any) */}
          {risk.overridesTriggered.map((override, index) => (
            <div key={index} className={`alert-box ${risk.priority === 'Critical' ? 'danger' : 'warning'}`}>
              <div className="alert-box-title">
                <AlertTriangle size={16} />
                <span>Business Rule Override Active</span>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: '500' }}>
                {override}
              </p>
            </div>
          ))}

          {/* Section: Primary Reason & Supporting Factors */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
            <h3 style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Risk Assessment Summary
            </h3>
            
            <div>
              <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Primary Risk Factor:</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontWeight: '700', color: 'var(--text-primary)' }}>
                <span className="legend-color-dot" style={{ backgroundColor: getRiskColor(risk.level) }} />
                {risk.primaryReason}
              </div>
            </div>

            {risk.supportingFactors.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Supporting Factors:</span>
                <ul style={{ listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                  {risk.supportingFactors.map((factor, index) => (
                    <li key={index} style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: 'var(--text-tertiary)' }} />
                      {factor}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Section: Score Explainability / Calculation Breakdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ fontSize: '14px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Explainability: Points Contribution
            </h3>
            <div className="breakdown-list">
              {risk.breakdown.map((item, idx) => (
                <div key={idx} className="breakdown-item">
                  <span className="breakdown-label">{item.factor}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <span className={`breakdown-val ${item.points > 0 ? 'positive' : 'zero'}`}>
                      {item.points > 0 ? `+${item.points}` : '0'} pts
                    </span>
                    <span style={{ fontSize: '10px', color: 'var(--text-tertiary)', textAlign: 'right' }}>
                      {item.description}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section: CSM Next Action Playbook */}
          <div className="action-box">
            <div className="action-header">
              <Sparkles size={18} style={{ color: 'var(--color-primary)' }} />
              <span>Recommended Next Steps</span>
            </div>
            
            <div style={{ fontSize: '14px', color: 'var(--text-primary)', fontWeight: '600' }}>
              {rec.action}
            </div>

            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              {rec.playbook}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mail size={14} /> Outreach Email Template
                </span>
                <button 
                  className="btn btn-secondary text-sm"
                  onClick={handleCopy}
                  style={{ padding: '4px 8px', borderRadius: '4px' }}
                >
                  {copied ? (
                    <span style={{ color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Check size={14} /> Copied
                    </span>
                  ) : (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Copy size={14} /> Copy Outreach
                    </span>
                  )}
                </button>
              </div>
              <textarea 
                className="outreach-textarea" 
                value={rec.outreachTemplate} 
                readOnly
              />
            </div>
          </div>

          {/* Direct Messaging Area */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '20px', borderLeft: '4px solid var(--color-primary)' }}>
            <h3 style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquare size={16} style={{ color: 'var(--color-primary)' }} />
              Quick Customer Messenger
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-tertiary)' }}>
              Send a message directly to the client's dashboard portal.
            </p>
            <textarea
              className="outreach-textarea"
              style={{ height: '80px', fontSize: '13px', fontFamily: 'var(--font-sans)', resize: 'none' }}
              placeholder={`Write a direct message to ${merchant.name}...`}
              value={directMessage}
              onChange={(e) => setDirectMessage(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <select
                className="select-filter"
                style={{ padding: '6px 20px 6px 10px', fontSize: '12px' }}
                value={outreachMethod}
                onChange={(e) => setOutreachMethod(e.target.value)}
              >
                <option value="In-App Chat">In-App Chat</option>
                <option value="Email Outreach">Email Outreach</option>
                <option value="Phone Call Log">Phone Call Log</option>
              </select>
              
              <button
                type="button"
                className="btn btn-primary text-sm"
                onClick={handleSendMessage}
                disabled={!directMessage.trim()}
                style={{ padding: '8px 14px' }}
              >
                Send Message
              </button>
            </div>

            {/* Simulated success message notification */}
            {messageSentStatus && (
              <div className="badge badge-low" style={{ fontSize: '12px', marginTop: '4px', width: '100%', justifyContent: 'flex-start', padding: '8px' }}>
                <Check size={14} style={{ marginRight: '6px' }} /> {messageSentStatus}
              </div>
            )}
          </div>

          {/* Outreach Logs Timeline */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h3 style={{ fontSize: '14px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Outreach Log History
            </h3>
            
            {!merchant.outreachLog || merchant.outreachLog.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                No message attempts have been logged yet for this account.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {merchant.outreachLog.slice().reverse().map((log, index) => (
                  <div key={index} style={{ padding: '12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '13px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                      <span style={{ color: 'var(--color-primary)' }}>{log.method}</span>
                      <span style={{ color: 'var(--text-tertiary)' }}>{log.date}</span>
                    </div>
                    <p style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>{log.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: Full Metrics / Merchant Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
            <h3 style={{ fontSize: '14px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Merchant Operational Details
            </h3>

            <div className="info-grid">
              <div className="info-item">
                <span className="info-label"><CreditCard size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Payment Status</span>
                <span className="info-value">
                  <span style={{ 
                    color: merchant.paymentStatus === 'Overdue' ? 'var(--color-danger)' :
                           merchant.paymentStatus === 'Failed' ? 'var(--color-danger)' :
                           merchant.paymentStatus === 'Pending' ? 'var(--color-warning)' :
                           'var(--color-success)'
                  }}>
                    {merchant.paymentStatus}
                  </span>
                </span>
              </div>

              <div className="info-item">
                <span className="info-label"><Calendar size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Renewal Timeline</span>
                <span className="info-value">{merchant.daysUntilRenewal} days remaining</span>
              </div>

              <div className="info-item">
                <span className="info-label"><Clock size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Last Active</span>
                <span className="info-value">{merchant.lastActiveDate}</span>
              </div>

              <div className="info-item">
                <span className="info-label"><MessageSquare size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Customer satisfaction</span>
                <span className="info-value">NPS Rating: {merchant.nps}/10</span>
              </div>

              <div className="info-item">
                <span className="info-label"><Activity size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Platform engagement</span>
                <span className="info-value">{merchant.loginFrequency30Days} logins (30 Days)</span>
              </div>

              <div className="info-item">
                <span className="info-label"><AlertTriangle size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} /> Support Tickets</span>
                <span className="info-value">{merchant.unresolvedSupportTickets} unresolved</span>
              </div>
            </div>

            {/* Financial & Order Details comparison */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginTop: '8px', backgroundColor: 'var(--bg-tertiary)', padding: '12px', borderRadius: '8px' }}>
              <div>
                <span className="info-label">Revenue Change</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <span className="info-value">{formatCurrency(merchant.revenueCurrentMonth)}</span>
                  <span style={{ fontSize: '12px', color: revDeclinePct < 0 ? 'var(--color-danger)' : 'var(--color-success)', fontWeight: 'bold' }}>
                    {revDeclinePct >= 0 ? '+' : ''}{revDeclinePct.toFixed(1)}%
                  </span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Prev: {formatCurrency(merchant.revenuePrevMonth)}</span>
              </div>

              <div>
                <span className="info-label">Orders Change</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <span className="info-value">{merchant.ordersCurrentMonth} orders</span>
                  <span style={{ fontSize: '12px', color: orderDeclinePct < 0 ? 'var(--color-danger)' : 'var(--color-success)', fontWeight: 'bold' }}>
                    {orderDeclinePct >= 0 ? '+' : ''}{orderDeclinePct.toFixed(1)}%
                  </span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Prev: {merchant.ordersPrevMonth} orders</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
