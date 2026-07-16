import React, { useState } from 'react';
import type { AnalyzedMerchant } from '../types';

interface RiskChartsProps {
  merchants: AnalyzedMerchant[];
}

export const RiskCharts: React.FC<RiskChartsProps> = ({ merchants }) => {
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);

  // 1. Risk Distribution Calculations
  const total = merchants.length;
  const highCount = merchants.filter(m => m.riskAnalysis.level === 'High').length;
  const mediumCount = merchants.filter(m => m.riskAnalysis.level === 'Medium').length;
  const lowCount = merchants.filter(m => m.riskAnalysis.level === 'Low').length;

  const highPct = total > 0 ? (highCount / total) * 100 : 0;
  const mediumPct = total > 0 ? (mediumCount / total) * 100 : 0;
  const lowPct = total > 0 ? (lowCount / total) * 100 : 0;

  // Donut SVG Math
  // Radius = 60, Circumference = 2 * PI * 60 = 376.99
  const radius = 60;
  const circumference = 2 * Math.PI * radius;

  const highStroke = (highPct / 100) * circumference;
  const mediumStroke = (mediumPct / 100) * circumference;
  const lowStroke = (lowPct / 100) * circumference;

  const highOffset = circumference - highStroke;
  const mediumOffset = circumference - highStroke - mediumStroke;
  const lowOffset = circumference - highStroke - mediumStroke - lowStroke;

  // 2. Industry Average Risk Calculations
  const industryRiskMap: Record<string, { totalScore: number; count: number }> = {};
  merchants.forEach(m => {
    const ind = m.industry;
    if (!industryRiskMap[ind]) {
      industryRiskMap[ind] = { totalScore: 0, count: 0 };
    }
    industryRiskMap[ind].totalScore += m.riskAnalysis.score;
    industryRiskMap[ind].count += 1;
  });

  const industryAverages = Object.entries(industryRiskMap)
    .map(([industry, data]) => ({
      industry,
      avgScore: Math.round(data.totalScore / data.count),
      count: data.count
    }))
    .sort((a, b) => b.avgScore - a.avgScore)
    .slice(0, 5); // Show top 5 highest risk industries for clarity

  // Helper to determine color based on average risk score
  const getBarColor = (score: number) => {
    if (score >= 70) return 'var(--color-danger)';
    if (score >= 35) return 'var(--color-warning)';
    return 'var(--color-success)';
  };

  return (
    <div className="charts-grid">
      {/* Donut Chart Card */}
      <div className="card chart-card">
        <div className="chart-header">
          <h2>Risk Distribution</h2>
        </div>
        <div className="chart-container">
          {total === 0 ? (
            <div className="text-secondary text-sm">No data available</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '24px', width: '100%', justifyContent: 'space-around', flexWrap: 'wrap' }}>
              <svg width="150" height="150" viewBox="0 0 150 150" style={{ transform: 'rotate(-90deg)' }}>
                {/* Background track */}
                <circle
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="transparent"
                  stroke="var(--bg-tertiary)"
                  strokeWidth="15"
                />

                {/* Low Risk Segment (Green) */}
                {lowCount > 0 && (
                  <circle
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="transparent"
                    stroke="var(--color-success)"
                    strokeWidth="16"
                    strokeDasharray={circumference}
                    strokeDashoffset={lowOffset}
                    style={{ transition: 'stroke-dashoffset 0.5s ease-in-out' }}
                    onMouseEnter={() => setHoveredSegment(`Low Risk: ${lowCount} (${Math.round(lowPct)}%)`)}
                    onMouseLeave={() => setHoveredSegment(null)}
                  />
                )}

                {/* Medium Risk Segment (Amber) */}
                {mediumCount > 0 && (
                  <circle
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="transparent"
                    stroke="var(--color-warning)"
                    strokeWidth="16"
                    strokeDasharray={circumference}
                    strokeDashoffset={mediumOffset}
                    style={{ transition: 'stroke-dashoffset 0.5s ease-in-out' }}
                    onMouseEnter={() => setHoveredSegment(`Medium Risk: ${mediumCount} (${Math.round(mediumPct)}%)`)}
                    onMouseLeave={() => setHoveredSegment(null)}
                  />
                )}

                {/* High Risk Segment (Red) */}
                {highCount > 0 && (
                  <circle
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="transparent"
                    stroke="var(--color-danger)"
                    strokeWidth="16"
                    strokeDasharray={circumference}
                    strokeDashoffset={highOffset}
                    style={{ transition: 'stroke-dashoffset 0.5s ease-in-out' }}
                    onMouseEnter={() => setHoveredSegment(`High Risk: ${highCount} (${Math.round(highPct)}%)`)}
                    onMouseLeave={() => setHoveredSegment(null)}
                  />
                )}

                {/* Center Text */}
                <g className="donut-center-text" style={{ transform: 'rotate(90deg)', transformOrigin: '75px 75px' }}>
                  <text x="75" y="70" className="donut-label-value">{total}</text>
                  <text x="75" y="90" className="donut-label-text">Accounts</text>
                </g>
              </svg>

              <div className="legend-list">
                {hoveredSegment ? (
                  <div style={{ minHeight: '80px', display: 'flex', alignItems: 'center', fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)', width: '120px' }}>
                    {hoveredSegment}
                  </div>
                ) : (
                  <>
                    <div className="legend-item">
                      <div className="legend-label-group">
                        <span className="legend-color-dot" style={{ backgroundColor: 'var(--color-danger)' }} />
                        <span>High</span>
                      </div>
                      <span style={{ fontWeight: 'bold' }}>{highCount}</span>
                    </div>
                    <div className="legend-item">
                      <div className="legend-label-group">
                        <span className="legend-color-dot" style={{ backgroundColor: 'var(--color-warning)' }} />
                        <span>Medium</span>
                      </div>
                      <span style={{ fontWeight: 'bold' }}>{mediumCount}</span>
                    </div>
                    <div className="legend-item">
                      <div className="legend-label-group">
                        <span className="legend-color-dot" style={{ backgroundColor: 'var(--color-success)' }} />
                        <span>Low</span>
                      </div>
                      <span style={{ fontWeight: 'bold' }}>{lowCount}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Industry Risk Heatmap / Bar Chart Card */}
      <div className="card chart-card">
        <div className="chart-header">
          <h2>Top 5 Highest Risk Industries</h2>
          <span className="text-secondary text-sm">Avg Risk Score</span>
        </div>
        <div className="chart-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '16px', minHeight: '220px', width: '100%', alignItems: 'stretch' }}>
          {industryAverages.length === 0 ? (
            <div className="text-secondary text-sm" style={{ textAlign: 'center' }}>No data available</div>
          ) : (
            industryAverages.map(({ industry, avgScore, count }) => (
              <div key={industry} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '500' }}>
                  <span>{industry} <span style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>({count} {count === 1 ? 'merchant' : 'merchants'})</span></span>
                  <span style={{ fontWeight: '700', color: getBarColor(avgScore) }}>{avgScore}/100</span>
                </div>
                <div style={{ height: '10px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '5px', overflow: 'hidden', position: 'relative' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${avgScore}%`,
                      backgroundColor: getBarColor(avgScore),
                      borderRadius: '5px',
                      transition: 'width 0.8s ease-in-out'
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
