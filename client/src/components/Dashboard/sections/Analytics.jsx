import React, { useState, useEffect } from 'react';
import { FiTrendingUp, FiCalendar, FiTarget, FiAward, FiClock, FiBarChart2, FiBookOpen, FiCheckCircle } from 'react-icons/fi';
import { HiOutlineChartBar } from 'react-icons/hi';
import api from '../../../utils/api';
import './Analytics.css';

export default function Analytics() {
  const [period, setPeriod] = useState('week');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/analytics').then(res => {
      setData(res.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="an-section" style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><div className="sgf-spinner" /></div>;

  const stats = data?.stats || {};
  const weeklyData = data?.weeklyData || [];
  const skillProgress = data?.skillProgress || [];
  const achievements = data?.achievements || [];
  const recentActivity = data?.recentActivity || [];
  const performanceData = data?.performanceData || [];
  const maxHours = Math.max(...weeklyData.map(d => d.activities || 0), 1);

  return (
    <div className="an-section">
      {/* Header */}
      <div className="an-header">
        <div className="an-header-left">
          <div className="an-header-icon"><HiOutlineChartBar /></div>
          <div>
            <h2>Analytics & Insights</h2>
            <p>Track your career development progress</p>
          </div>
        </div>
        <div className="an-period-toggle">
          {['week', 'month', 'all'].map((p) => (
            <button key={p} className={`an-period-btn ${period === p ? 'active' : ''}`} onClick={() => setPeriod(p)}>
              {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="an-summary">
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(124,108,240,0.1)', color: '#7c6cf0' }}><FiClock /></div>
          <div>
            <span className="an-summary-val">{stats.totalInterviews || 0}</span>
            <span className="an-summary-label">Interviews</span>
          </div>
        </div>
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(0,224,158,0.1)', color: '#00e09e' }}><FiTarget /></div>
          <div>
            <span className="an-summary-val">{stats.resumesAnalyzed || 0}</span>
            <span className="an-summary-label">Resumes Analyzed</span>
          </div>
        </div>
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(255,107,157,0.1)', color: '#ff6b9d' }}><FiAward /></div>
          <div>
            <span className="an-summary-val">{stats.points || 0}</span>
            <span className="an-summary-label">Points</span>
          </div>
        </div>
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(255,209,102,0.1)', color: '#ffd166' }}><FiCalendar /></div>
          <div>
            <span className="an-summary-val">{stats.streak || 0}</span>
            <span className="an-summary-label">Day Streak</span>
          </div>
          <span className="an-summary-change neutral">Best: 18</span>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="an-charts-grid">
        {/* Weekly Activity Chart */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiBarChart2 /> Weekly Activity</h3>
            <span className="an-chart-subtitle">Hours spent learning</span>
          </div>
          <div className="an-bar-chart">
            {weeklyData.map((d, i) => (
              <div className="an-bar-col" key={i}>
                <span className="an-bar-val">{d.activities}</span>
                <div className="an-bar-track">
                  <div
                    className="an-bar-fill"
                    style={{ height: `${(d.activities / maxHours) * 100}%` }}
                  />
                </div>
                <span className="an-bar-label">{d.label || d.week}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly Score Trend */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiTrendingUp /> Score Trend</h3>
            <span className="an-chart-subtitle">Interview performance</span>
          </div>
          <div className="an-line-chart">
            {performanceData.length > 0 ? (
              <>
                <svg viewBox="0 0 300 120" className="an-line-svg">
                  {[0, 25, 50, 75, 100].map((v) => (
                    <line key={v} x1="0" y1={100 - v} x2="300" y2={100 - v} stroke="rgba(124,108,240,0.06)" strokeWidth="0.5" />
                  ))}
                  <defs>
                    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7c6cf0" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#7c6cf0" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d={`M${performanceData.map((d, i) => `${i * (300 / Math.max(performanceData.length - 1, 1))},${100 - d.score}`).join(' L')} L${(performanceData.length - 1) * (300 / Math.max(performanceData.length - 1, 1))},100 L0,100 Z`}
                    fill="url(#areaGrad)"
                  />
                  <polyline
                    points={performanceData.map((d, i) => `${i * (300 / Math.max(performanceData.length - 1, 1))},${100 - d.score}`).join(' ')}
                    fill="none" stroke="#7c6cf0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  />
                  {performanceData.map((d, i) => (
                    <circle key={i} cx={i * (300 / Math.max(performanceData.length - 1, 1))} cy={100 - d.score} r="3.5" fill="#7c6cf0" stroke="#0c0c24" strokeWidth="2" />
                  ))}
                </svg>
                <div className="an-line-labels">
                  {performanceData.map((d, i) => (
                    <span key={i}>{d.label}</span>
                  ))}
                </div>
              </>
            ) : (
              <p style={{ color: '#94a3b8', textAlign: 'center', padding: '2rem' }}>Complete interviews to see your score trend</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid */}
      <div className="an-bottom-grid">
        {/* Skill Progress */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiTrendingUp /> Skill Growth</h3>
            <span className="an-chart-subtitle">Your improvement over time</span>
          </div>
          <div className="an-skill-list">
            {skillProgress.map((s, i) => (
              <div className="an-skill-row" key={i}>
                <div className="an-skill-info">
                  <span className="an-skill-name">{s.name}</span>
                  <span className="an-skill-pct">{s.level}%</span>
                </div>
                <div className="an-skill-bar">
                  <div className="an-skill-current" style={{ width: `${s.level}%`, background: '#7c6cf0' }} />
                </div>
                {s.change !== undefined && <span className="an-skill-gain">{s.change >= 0 ? '+' : ''}{s.change}%</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Achievements */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiAward /> Achievements</h3>
            <span className="an-chart-subtitle">{achievements.length} earned</span>
          </div>
          <div className="an-achievements">
            {achievements.length > 0 ? achievements.map((a, i) => (
              <div className="an-achievement earned" key={i}>
                <div className="an-achievement-icon">{a.icon}</div>
                <div className="an-achievement-info">
                  <strong>{a.label}</strong>
                  <span>{new Date(a.earnedAt).toLocaleDateString()}</span>
                </div>
              </div>
            )) : <p style={{ color: '#94a3b8', textAlign: 'center' }}>No achievements yet</p>}
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="an-chart-card an-activity-card">
        <div className="an-chart-header">
          <h3><FiClock /> Recent Activity</h3>
        </div>
        <div className="an-activity-list">
          {recentActivity.length > 0 ? recentActivity.map((a, i) => (
            <div className="an-activity-item" key={i}>
              <div className={`an-activity-icon ${a.type}`}><FiTarget /></div>
              <div className="an-activity-info">
                <strong>{a.title}</strong>
                <span>{a.detail || ''}</span>
              </div>
              <span className="an-activity-time">{new Date(a.createdAt).toLocaleDateString()}</span>
            </div>
          )) : <p style={{ color: '#94a3b8', textAlign: 'center', padding: '1rem' }}>No recent activity</p>}
        </div>
      </div>
    </div>
  );
}
