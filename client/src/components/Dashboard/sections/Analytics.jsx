import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { FiTrendingUp, FiCalendar, FiTarget, FiAward, FiClock, FiBarChart2 } from 'react-icons/fi';
import { HiOutlineChartBar } from 'react-icons/hi';
import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import api from '../../../utils/api';
import './Analytics.css';

ChartJS.register(
  ArcElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend
);

export default function Analytics() {
  const [period, setPeriod] = useState('week');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchAnalytics = useCallback(async (selectedPeriod, { silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/analytics?period=${selectedPeriod}`);
      setData(res.data);
      setError('');
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || 'Unable to load analytics data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics(period);

    const interval = setInterval(() => {
      fetchAnalytics(period, { silent: true });
    }, 15000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchAnalytics(period, { silent: true });
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [period, fetchAnalytics]);

  const stats = data?.stats || {};
  const timelineData = data?.timelineData || [];
  const skillProgress = data?.skillProgress || [];
  const recentActivity = data?.recentActivity || [];
  const performanceData = data?.performanceData || [];
  const typeDistribution = data?.typeDistribution || [];

  const activityBarData = useMemo(() => ({
    labels: timelineData.map((item) => item.label),
    datasets: [
      {
        label: 'Activities',
        data: timelineData.map((item) => item.activities),
        backgroundColor: 'rgba(124,108,240,0.75)',
        borderRadius: 8,
        maxBarThickness: 28,
      },
      {
        label: 'Points',
        data: timelineData.map((item) => item.points),
        backgroundColor: 'rgba(0,212,207,0.55)',
        borderRadius: 8,
        maxBarThickness: 28,
      },
    ],
  }), [timelineData]);

  const scoreTrendData = useMemo(() => ({
    labels: performanceData.map((item) => item.label),
    datasets: [
      {
        label: 'Overall',
        data: performanceData.map((item) => item.score),
        borderColor: '#7c6cf0',
        backgroundColor: 'rgba(124,108,240,0.15)',
        pointBackgroundColor: '#7c6cf0',
        tension: 0.35,
        fill: true,
      },
      {
        label: 'Confidence',
        data: performanceData.map((item) => item.confidence || 0),
        borderColor: '#00d4cf',
        backgroundColor: 'rgba(0,212,207,0.08)',
        pointBackgroundColor: '#00d4cf',
        tension: 0.35,
        fill: false,
      },
    ],
  }), [performanceData]);

  const distributionData = useMemo(() => ({
    labels: typeDistribution.map((item) => item._id),
    datasets: [
      {
        data: typeDistribution.map((item) => item.count),
        backgroundColor: ['#7c6cf0', '#00d4cf', '#ffd166', '#ff6b9d', '#4ade80', '#f97316', '#38bdf8'],
        borderWidth: 0,
      },
    ],
  }), [typeDistribution]);

  if (loading) return <div className="an-section" style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><div className="sgf-spinner" /></div>;

  return (
    <div className="an-section">
      {/* Header */}
      <div className="an-header">
        <div className="an-header-left">
          <div className="an-header-icon"><HiOutlineChartBar /></div>
          <div>
            <h2>Analytics & Insights</h2>
            <p>Live, activity-driven analytics synced every 15 seconds</p>
          </div>
        </div>
        <div className="an-live-pill">
          <span className="an-live-dot" />
          Live sync {lastUpdated ? `• ${lastUpdated.toLocaleTimeString()}` : ''}
        </div>
        <div className="an-period-toggle">
          {['week', 'month', 'all'].map((p) => (
            <button key={p} className={`an-period-btn ${period === p ? 'active' : ''}`} onClick={() => setPeriod(p)}>
              {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="an-error-msg">{error}</p>}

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
            <span className="an-summary-val">{stats.totalActivitiesInPeriod || 0}</span>
            <span className="an-summary-label">Activities ({period})</span>
          </div>
        </div>
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(255,107,157,0.1)', color: '#ff6b9d' }}><FiAward /></div>
          <div>
            <span className="an-summary-val">{stats.totalPointsInPeriod || 0}</span>
            <span className="an-summary-label">Points ({period})</span>
          </div>
        </div>
        <div className="an-summary-card">
          <div className="an-summary-icon" style={{ background: 'rgba(255,209,102,0.1)', color: '#ffd166' }}><FiCalendar /></div>
          <div>
            <span className="an-summary-val">{stats.streak || 0}</span>
            <span className="an-summary-label">Day Streak</span>
          </div>
          <span className="an-summary-change neutral">Top Resume: {stats.topResumeScore || 0}</span>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="an-charts-grid">
        {/* Weekly Activity Chart */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiBarChart2 /> Activity Timeline</h3>
            <span className="an-chart-subtitle">Activities and points by {period === 'week' ? 'day' : period === 'month' ? 'day' : 'week'}</span>
          </div>
          <div className="an-chart-canvas-wrap">
            <Bar
              data={activityBarData}
              options={{
                maintainAspectRatio: false,
                responsive: true,
                plugins: {
                  legend: { labels: { color: '#94a3b8' } },
                },
                scales: {
                  x: { ticks: { color: '#64748b' }, grid: { display: false } },
                  y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(124,108,240,0.08)' } },
                },
              }}
            />
          </div>
        </div>

        {/* Monthly Score Trend */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiTrendingUp /> Score Trend</h3>
            <span className="an-chart-subtitle">Interview performance</span>
          </div>
          <div className="an-chart-canvas-wrap">
            {performanceData.length > 0 ? (
              <Line
                data={scoreTrendData}
                options={{
                  maintainAspectRatio: false,
                  responsive: true,
                  plugins: {
                    legend: { labels: { color: '#94a3b8' } },
                  },
                  scales: {
                    x: { ticks: { color: '#64748b' }, grid: { display: false } },
                    y: {
                      min: 0,
                      max: 100,
                      ticks: { color: '#64748b' },
                      grid: { color: 'rgba(124,108,240,0.08)' },
                    },
                  },
                }}
              />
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

        {/* Activity Breakdown */}
        <div className="an-chart-card">
          <div className="an-chart-header">
            <h3><FiAward /> Activity Mix</h3>
            <span className="an-chart-subtitle">By activity type</span>
          </div>
          <div className="an-chart-canvas-wrap an-doughnut-wrap">
            {typeDistribution.length > 0 ? (
              <Doughnut
                data={distributionData}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: 'bottom', labels: { color: '#94a3b8' } },
                  },
                }}
              />
            ) : (
              <p style={{ color: '#94a3b8', textAlign: 'center' }}>No activity in selected period</p>
            )}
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
