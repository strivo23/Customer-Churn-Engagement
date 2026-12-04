import React, { useState, useEffect, useMemo } from 'react';
import { Sun, Moon, Briefcase } from 'lucide-react';
import { mockMerchants } from '../data/merchants';
import { getAnalyzedMerchants } from '../domain/recommendations';
import { SummaryCards } from './SummaryCards';
import { RiskCharts } from './RiskCharts';
import { MerchantTable } from './MerchantTable';
import { MerchantDrawer } from './MerchantDrawer';
import { MerchantFormModal } from './MerchantFormModal';
import type { Merchant, AnalyzedMerchant, RiskLevel } from '../types';

export const Dashboard: React.FC = () => {
  // Theme state
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Merchants state loaded from localStorage or falling back to static mock data
  const [merchants, setMerchants] = useState<Merchant[]>(() => {
    const saved = localStorage.getItem('csm_merchants');
    return saved ? JSON.parse(saved) : mockMerchants;
  });
  
  // Selected merchant state (drawer)
  const [selectedMerchant, setSelectedMerchant] = useState<AnalyzedMerchant | null>(null);

  // Selected risk filter state (Total, High, Medium, Low)
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<RiskLevel | 'All'>('All');

  // Form modal states for creation/modification
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [formModalTitle, setFormModalTitle] = useState('');
  const [editingMerchant, setEditingMerchant] = useState<Merchant | undefined>(undefined);

  // Trigger dark class on DOM root
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Persist merchant changes to localStorage
  useEffect(() => {
    localStorage.setItem('csm_merchants', JSON.stringify(merchants));
  }, [merchants]);

  // Analyze all merchants dynamically when state changes
  const analyzedMerchants = useMemo(() => {
    return getAnalyzedMerchants(merchants);
  }, [merchants]);

  // Aggregated counts for Summary Cards
  const stats = useMemo(() => {
    const total = analyzedMerchants.length;
    const high = analyzedMerchants.filter(m => m.riskAnalysis.level === 'High').length;
    const medium = analyzedMerchants.filter(m => m.riskAnalysis.level === 'Medium').length;
    const low = analyzedMerchants.filter(m => m.riskAnalysis.level === 'Low').length;
    return { total, high, medium, low };
  }, [analyzedMerchants]);

  // Toggle Theme helper
  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  // CRUD: Open Create modal
  const handleAddMerchant = () => {
    setEditingMerchant(undefined);
    setFormModalTitle('Create New Merchant');
    setIsFormModalOpen(true);
  };

  // CRUD: Open Edit modal
  const handleEditMerchant = (merchant: AnalyzedMerchant) => {
    // Extract core merchant properties (remove analyzed fields)
    const { riskAnalysis: _riskAnalysis, recommendation: _recommendation, ...rawMerchant } = merchant;
    setEditingMerchant(rawMerchant);
    setFormModalTitle(`Edit Merchant: ${merchant.name}`);
    setIsFormModalOpen(true);
  };

  // CRUD: Save Form (Create or Edit)
  const handleFormSubmit = (formData: Omit<Merchant, 'id'>) => {
    if (editingMerchant) {
      // Edit Mode
      setMerchants(prev => prev.map(m => m.id === editingMerchant.id ? { ...formData, id: m.id } : m));
      
      // Update selected drawer target if currently open
      if (selectedMerchant?.id === editingMerchant.id) {
        const updated = getAnalyzedMerchants([{ ...formData, id: editingMerchant.id }])[0];
        setSelectedMerchant(updated);
      }
    } else {
      // Create Mode
      const newId = 'm-' + Math.random().toString(36).substr(2, 9);
      const newMerchant: Merchant = { ...formData, id: newId };
      setMerchants(prev => [...prev, newMerchant]);
    }
    setIsFormModalOpen(false);
  };

  // CRUD: Delete merchant
  const handleDeleteMerchant = (merchantId: string) => {
    const merchantToDelete = merchants.find(m => m.id === merchantId);
    if (!merchantToDelete) return;

    if (window.confirm(`Are you sure you want to delete ${merchantToDelete.name} from your portfolio?`)) {
      setMerchants(prev => prev.filter(m => m.id !== merchantId));
      if (selectedMerchant?.id === merchantId) {
        setSelectedMerchant(null);
      }
    }
  };

  // CRUD: Add outreach attempt to log history
  const handleAddOutreachLog = (merchantId: string, method: string, content: string) => {
    const todayStr = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    
    setMerchants(prev => prev.map(m => {
      if (m.id === merchantId) {
        const currentLog = m.outreachLog || [];
        return {
          ...m,
          outreachLog: [...currentLog, { date: todayStr, method, content }]
        };
      }
      return m;
    }));

    // Update active selected merchant if currently focused in the drawer
    if (selectedMerchant?.id === merchantId) {
      setSelectedMerchant(prev => {
        if (!prev) return null;
        const currentLog = prev.outreachLog || [];
        return {
          ...prev,
          outreachLog: [...currentLog, { date: todayStr, method, content }]
        };
      });
    }
  };

  return (
    <div className="app-container">
      {/* Dashboard Top Header */}
      <header className="dashboard-header">
        <div className="header-title-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Briefcase size={28} style={{ color: 'var(--color-primary)' }} />
            <h1>Merchant Success Hub</h1>
          </div>
          <p>Analyze merchant health risks, identify churn drivers, and execute playbook actions.</p>
        </div>

        <div className="header-actions">
          <button 
            className="theme-toggle-btn" 
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            aria-label="Toggle Theme"
          >
            {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
          </button>

          <div className="user-profile">
            <div className="avatar">JD</div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', lineHeight: '1.2' }}>Jane Doe</span>
              <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Success Manager</span>
            </div>
          </div>
        </div>
      </header>

      {/* Summary Cards Row */}
      <SummaryCards 
        totalCount={stats.total}
        highRiskCount={stats.high}
        mediumRiskCount={stats.medium}
        lowRiskCount={stats.low}
        selectedFilter={selectedRiskFilter}
        onFilterSelect={(filter) => setSelectedRiskFilter(filter)}
      />

      {/* Visual Analytics Row */}
      <RiskCharts merchants={analyzedMerchants} />

      {/* Main Merchant Table Grid */}
      <MerchantTable 
        merchants={analyzedMerchants}
        selectedMerchantId={selectedMerchant?.id}
        onSelectMerchant={(m) => setSelectedMerchant(m)}
        selectedRiskFilter={selectedRiskFilter}
        onRiskFilterSelect={(filter) => setSelectedRiskFilter(filter)}
        onAddMerchant={handleAddMerchant}
      />

      {/* Slide-out Panel Details Drawer */}
      <MerchantDrawer 
        merchant={selectedMerchant}
        onClose={() => setSelectedMerchant(null)}
        onEditMerchant={handleEditMerchant}
        onDeleteMerchant={handleDeleteMerchant}
        onAddOutreachLog={handleAddOutreachLog}
      />

      {/* Reusable Form Modal for Create & Update Operations */}
      <MerchantFormModal 
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={editingMerchant}
        title={formModalTitle}
      />
    </div>
  );
};
export default Dashboard;
