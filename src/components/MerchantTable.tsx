import React, { useMemo } from 'react';
import { 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  Search, 
  TrendingDown, 
  TrendingUp, 
  Minus,
  Sparkles
} from 'lucide-react';
import type { AnalyzedMerchant, RiskLevel, PaymentStatus } from '../types';

type SortField = 'urgency' | 'score' | 'daysUntilRenewal' | 'revenue' | 'name';
type SortOrder = 'asc' | 'desc';

interface MerchantTableProps {
  merchants: AnalyzedMerchant[];
  onSelectMerchant: (merchant: AnalyzedMerchant) => void;
  selectedMerchantId?: string;
  selectedRiskFilter: RiskLevel | 'All';
  onRiskFilterSelect: (filter: RiskLevel | 'All') => void;
  onAddMerchant: () => void;
}

export const MerchantTable: React.FC<MerchantTableProps> = ({
  merchants,
  onSelectMerchant,
  selectedMerchantId,
  selectedRiskFilter,
  onRiskFilterSelect,
  onAddMerchant,
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedIndustry, setSelectedIndustry] = React.useState<string>('All');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = React.useState<PaymentStatus | 'All'>('All');
  
  // Sort state
  const [sortField, setSortField] = React.useState<SortField>('urgency');
  const [sortOrder, setSortOrder] = React.useState<SortOrder>('desc');

  // Extract all unique industries for filter dropdown
  const industries = useMemo(() => {
    const set = new Set(merchants.map(m => m.industry));
    return ['All', ...Array.from(set)].sort();
  }, [merchants]);

  // Handle sort request
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      // Toggle order
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder(field === 'daysUntilRenewal' ? 'asc' : 'desc'); // Ascending renewal (sooner) makes more sense as top default
    }
  };

  // Filter and sort logic
  const filteredAndSortedMerchants = useMemo(() => {
    return merchants
      .filter(m => {
        // Search filter (Name or Industry)
        const matchesSearch = 
          m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.industry.toLowerCase().includes(searchQuery.toLowerCase());

        // Industry filter
        const matchesIndustry = selectedIndustry === 'All' || m.industry === selectedIndustry;

        // Risk Level filter (both from SummaryCards click or local dropdown)
        const matchesRisk = selectedRiskFilter === 'All' || m.riskAnalysis.level === selectedRiskFilter;

        // Payment status filter
        const matchesPayment = selectedPaymentStatus === 'All' || m.paymentStatus === selectedPaymentStatus;

        return matchesSearch && matchesIndustry && matchesRisk && matchesPayment;
      })
      .sort((a, b) => {
        let valA: any;
        let valB: any;

        switch (sortField) {
          case 'score':
            valA = a.riskAnalysis.score;
            valB = b.riskAnalysis.score;
            break;
          case 'daysUntilRenewal':
            valA = a.daysUntilRenewal;
            valB = b.daysUntilRenewal;
            break;
          case 'revenue':
            valA = a.revenueCurrentMonth;
            valB = b.revenueCurrentMonth;
            break;
          case 'name':
            valA = a.name.toLowerCase();
            valB = b.name.toLowerCase();
            break;
          case 'urgency':
          default:
            valA = a.riskAnalysis.urgencyScore;
            valB = b.riskAnalysis.urgencyScore;
            break;
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [merchants, searchQuery, selectedIndustry, selectedRiskFilter, selectedPaymentStatus, sortField, sortOrder]);

  // Sort direction icon renderer
  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={14} style={{ marginLeft: '4px', opacity: 0.5 }} />;
    return sortOrder === 'asc' 
      ? <ArrowUp size={14} style={{ marginLeft: '4px', color: 'var(--color-primary)' }} /> 
      : <ArrowDown size={14} style={{ marginLeft: '4px', color: 'var(--color-primary)' }} />;
  };

  // Trend Badge helper
  const renderTrend = (trend: 'Improving' | 'Stable' | 'Worsening') => {
    switch (trend) {
      case 'Worsening':
        return <span className="badge-trend-worsening"><TrendingDown size={16} /> Worsening</span>;
      case 'Improving':
        return <span className="badge-trend-improving"><TrendingUp size={16} /> Improving</span>;
      case 'Stable':
      default:
        return <span className="badge-trend-stable"><Minus size={16} /> Stable</span>;
    }
  };

  // Priority Badge helper
  const getPriorityBadgeClass = (priority: string) => {
    switch (priority) {
      case 'Critical': return 'badge badge-critical';
      case 'High': return 'badge badge-high';
      case 'Medium': return 'badge badge-medium';
      case 'Low':
      default:
        return 'badge badge-low';
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Filters and search section */}
      <div className="table-controls">
        <div className="search-input-wrapper">
          <Search className="search-icon" size={18} />
          <input 
            type="text" 
            placeholder="Search merchant or industry..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>

        <div className="filters-group">
          {/* Industry Filter */}
          <select 
            value={selectedIndustry} 
            onChange={(e) => setSelectedIndustry(e.target.value)}
            className="select-filter"
          >
            <option value="All">All Industries</option>
            {industries.filter(ind => ind !== 'All').map(ind => (
              <option key={ind} value={ind}>{ind}</option>
            ))}
          </select>

          {/* Risk Filter (Dropdown mirror) */}
          <select 
            value={selectedRiskFilter} 
            onChange={(e) => onRiskFilterSelect(e.target.value as RiskLevel | 'All')}
            className="select-filter"
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>

          {/* Payment Status Filter */}
          <select 
            value={selectedPaymentStatus} 
            onChange={(e) => setSelectedPaymentStatus(e.target.value as PaymentStatus | 'All')}
            className="select-filter"
          >
            <option value="All">All Payment Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Overdue">Overdue</option>
            <option value="Failed">Failed</option>
            <option value="Pending">Pending</option>
          </select>

          {/* Reset Filters */}
          {(searchQuery || selectedIndustry !== 'All' || selectedRiskFilter !== 'All' || selectedPaymentStatus !== 'All') && (
            <button 
              className="btn btn-secondary text-sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedIndustry('All');
                onRiskFilterSelect('All');
                setSelectedPaymentStatus('All');
              }}
              style={{ padding: '6px 12px' }}
            >
              Reset Filters
            </button>
          )}
        </div>
        <button 
          className="btn btn-primary text-sm"
          onClick={onAddMerchant}
          style={{ padding: '10px 16px' }}
        >
          + Add Merchant
        </button>
      </div>

      {/* Merchant Table Grid */}
      <div className="table-wrapper">
        {filteredAndSortedMerchants.length === 0 ? (
          <div className="empty-state">
            <h3>No Merchants Found</h3>
            <p>Adjust your search query or filters to find merchants in your portfolio.</p>
          </div>
        ) : (
          <table className="merchant-table">
            <thead>
              <tr>
                <th className="sortable" onClick={() => handleSort('name')}>
                  Merchant Name {renderSortIcon('name')}
                </th>
                <th>Industry</th>
                <th className="sortable" onClick={() => handleSort('score')}>
                  Risk Score {renderSortIcon('score')}
                </th>
                <th>Risk Level</th>
                <th>Trend</th>
                <th className="sortable" onClick={() => handleSort('daysUntilRenewal')}>
                  Renewal {renderSortIcon('daysUntilRenewal')}
                </th>
                <th>Priority</th>
                <th className="sortable" onClick={() => handleSort('revenue')}>
                  Revenue {renderSortIcon('revenue')}
                </th>
                <th>Recommended Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedMerchants.map((merchant) => {
                const isSelected = merchant.id === selectedMerchantId;
                const risk = merchant.riskAnalysis;
                const isUrgencyActive = sortField === 'urgency';

                return (
                  <tr 
                    key={merchant.id}
                    className={isSelected ? 'selected' : ''}
                    onClick={() => onSelectMerchant(merchant)}
                  >
                    <td style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {merchant.name}
                        {isUrgencyActive && merchant.riskAnalysis.priority === 'Critical' && (
                          <Sparkles size={14} style={{ color: 'var(--color-warning)' }} />
                        )}
                      </div>
                    </td>
                    <td>{merchant.industry}</td>
                    <td style={{ fontWeight: '700' }}>
                      <span style={{ 
                        color: risk.level === 'High' ? 'var(--color-danger)' : 
                               risk.level === 'Medium' ? 'var(--color-warning)' : 
                               'var(--color-success)'
                      }}>
                        {risk.score}/100
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${risk.level.toLowerCase()}`}>
                        {risk.level}
                      </span>
                    </td>
                    <td>{renderTrend(merchant.trend)}</td>
                    <td style={{ fontWeight: '500' }}>
                      <span style={{ 
                        color: merchant.daysUntilRenewal <= 30 ? 'var(--color-danger)' : 
                               merchant.daysUntilRenewal <= 90 ? 'var(--color-warning)' : 
                               'inherit'
                      }}>
                        {merchant.daysUntilRenewal} days
                      </span>
                    </td>
                    <td>
                      <span className={getPriorityBadgeClass(risk.priority)}>
                        {risk.priority}
                      </span>
                    </td>
                    <td style={{ fontWeight: '500', color: 'var(--text-primary)' }}>
                      {formatCurrency(merchant.revenueCurrentMonth)}
                    </td>
                    <td style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)', fontWeight: '500' }}>
                      {merchant.recommendation.action}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-tertiary)' }}>
        <span>Showing {filteredAndSortedMerchants.length} of {merchants.length} merchants</span>
        <span>Default sorting: Default Urgency ranking (High Risk, Close Renewal, Priority)</span>
      </div>
    </div>
  );
};
