import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import CountUp from 'react-countup';
import {
  BsPeople,
  BsBriefcase,
  BsFileEarmarkText,
  BsCameraVideo,
} from 'react-icons/bs';
import api from '../../utils/api';
import './Stats.css';

const POLL_INTERVAL_MS = 5000;

const fallbackStats = [
  { icon: <BsPeople />, end: 50000, suffix: '+', label: 'Users Empowered' },
  { icon: <BsBriefcase />, end: 12000, suffix: '+', label: 'Jobs Matched' },
  { icon: <BsFileEarmarkText />, end: 85000, suffix: '+', label: 'Resumes Analyzed' },
  { icon: <BsCameraVideo />, end: 30000, suffix: '+', label: 'Mock Interviews' },
];

const mapPublicMetricsToStats = (metrics) => {
  const data = metrics?.data || {};
  const stats = data?.stats || {};

  return [
    {
      icon: <BsPeople />,
      end: stats.totalUsers || 0,
      suffix: '+',
      label: 'Active Users',
    },
    {
      icon: <BsBriefcase />,
      end: stats.activeJobs || 0,
      suffix: '+',
      label: 'Jobs Available',
    },
    {
      icon: <BsFileEarmarkText />,
      end: stats.resumesAnalyzed || 0,
      suffix: '+',
      label: 'Resumes Analyzed',
    },
    {
      icon: <BsCameraVideo />,
      end: stats.recentActivities || 0,
      suffix: '+',
      label: 'Activities This Week',
    },
  ];
};

const mapAnalyticsToStats = (analytics) => {
  const data = analytics?.data || {};
  const stats = data?.stats || {};

  return [
    {
      icon: <BsPeople />,
      end: stats.careerHealthScore || 0,
      suffix: '%',
      label: 'Career Health',
    },
    {
      icon: <BsFileEarmarkText />,
      end: stats.topResumeScore || 0,
      suffix: '%',
      label: 'Top Resume Score',
    },
    {
      icon: <BsCameraVideo />,
      end: stats.completedInterviews || 0,
      suffix: '',
      label: 'Interviews Done',
    },
    {
      icon: <BsBriefcase />,
      end: stats.totalActivitiesInPeriod || 0,
      suffix: '',
      label: 'Activities This Week',
    },
  ];
};

const Stats = () => {
  const [analytics, setAnalytics] = useState(null);
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.3 });
  const token = localStorage.getItem('token');

  const fetchDashboardStats = useCallback(async () => {
    try {
      const response = await api.get(token ? '/analytics?period=week' : '/analytics/public');
      if (response?.success) {
        setAnalytics(response);
      } else {
        setAnalytics(null);
      }
    } catch (error) {
      // Keep fallback stats on landing page if analytics cannot be loaded.
      setAnalytics(null);
    }
  }, [token]);

  useEffect(() => {
    fetchDashboardStats();

    const intervalId = window.setInterval(fetchDashboardStats, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboardStats();
      }
    };

    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchDashboardStats]);

  const stats = useMemo(() => {
    if (analytics?.success && token) {
      return mapAnalyticsToStats(analytics);
    }
    if (analytics?.success) {
      return mapPublicMetricsToStats(analytics);
    }
    return fallbackStats;
  }, [analytics, token]);

  const isLive = Boolean(analytics?.success);
  const sourceText = isLive
    ? token
      ? 'Live dashboard metrics · auto-refresh every 5s'
      : 'Live platform metrics · auto-refresh every 5s'
    : 'Platform-wide highlights';

  return (
    <section className="stats-section" ref={ref}>
      <div className="stats-grid">
        {stats.map((stat, i) => (
          <motion.div
            key={i}
            className="stat-card"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={inView ? { opacity: 1, scale: 1 } : {}}
            transition={{ delay: i * 0.1, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
          >
            <div className="stat-icon">{stat.icon}</div>
            <div className="stat-number">
              {inView ? (
                <CountUp end={stat.end} duration={2.5} suffix={stat.suffix} separator="," preserveValue />
              ) : (
                '0'
              )}
            </div>
            <div className="stat-label">{stat.label}</div>
          </motion.div>
        ))}
      </div>
      <p className="stats-source">{sourceText}</p>
    </section>
  );
};

export default Stats;
