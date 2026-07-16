import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { RiskLevel } from '../types';

interface SummaryCardsProps {
  totalCount: number;
  highRiskCount: number;
  mediumRiskCount: number;
  lowRiskCount: number;
  selectedFilter: RiskLevel | 'All';
  onFilterSelect: (filter: RiskLevel | 'All') => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  totalCount,
  highRiskCount,
  mediumRiskCount,
  lowRiskCount,
  selectedFilter,
  onFilterSelect,
}) => {
  return (
    <div className="summary-grid">
      <div 
        className={`card summary-card card-all ${selectedFilter === 'All' ? 'active' : ''}`}
        onClick={() => onFilterSelect('All')}
      >
        <div className="summary-card-header">
          <span className="summary-card-title">Total Merchants</span>
          <ShieldCheck className="text-secondary" size={20} style={{ color: 'var(--color-primary)' }} />
        </div>
        <div className="summary-card-value">{totalCount}</div>
        <div className="summary-card-subtitle">Active accounts monitored</div>
      </div>

      <div 
        className={`card summary-card card-high ${selectedFilter === 'High' ? 'active' : ''}`}
        onClick={() => onFilterSelect('High')}
      >
        <div className="summary-card-header">
          <span className="summary-card-title">High Risk</span>
          <ShieldAlert className="text-secondary" size={20} style={{ color: 'var(--color-danger)' }} />
        </div>
        <div className="summary-card-value" style={{ color: 'var(--color-danger)' }}>{highRiskCount}</div>
        <div className="summary-card-subtitle">
          {totalCount > 0 ? Math.round((highRiskCount / totalCount) * 100) : 0}% of portfolio. Action required.
        </div>
      </div>

      <div 
        className={`card summary-card card-medium ${selectedFilter === 'Medium' ? 'active' : ''}`}
        onClick={() => onFilterSelect('Medium')}
      >
        <div className="summary-card-header">
          <span className="summary-card-title">Medium Risk</span>
          <AlertTriangle className="text-secondary" size={20} style={{ color: 'var(--color-warning)' }} />
        </div>
        <div className="summary-card-value" style={{ color: 'var(--color-warning)' }}>{mediumRiskCount}</div>
        <div className="summary-card-subtitle">
          {totalCount > 0 ? Math.round((mediumRiskCount / totalCount) * 100) : 0}% of portfolio. Monitor closely.
        </div>
      </div>

      <div 
        className={`card summary-card card-low ${selectedFilter === 'Low' ? 'active' : ''}`}
        onClick={() => onFilterSelect('Low')}
      >
        <div className="summary-card-header">
          <span className="summary-card-title">Low Risk</span>
          <ShieldCheck className="text-secondary" size={20} style={{ color: 'var(--color-success)' }} />
        </div>
        <div className="summary-card-value" style={{ color: 'var(--color-success)' }}>{lowRiskCount}</div>
        <div className="summary-card-subtitle">
          {totalCount > 0 ? Math.round((lowRiskCount / totalCount) * 100) : 0}% of portfolio. Healthy status.
        </div>
      </div>
    </div>
  );
};
