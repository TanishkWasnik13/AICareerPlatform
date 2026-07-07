import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlineSparkles,
  HiOutlineSearch,
  HiOutlineBell,
  HiOutlineMenu,
  HiOutlineX,
} from 'react-icons/hi';
import {
  BsGrid,
  BsFileEarmarkText,
  BsCameraVideo,
  BsGithub,
  BsLightningCharge,
  BsMap,
  BsChatDots,
  BsBarChartLine,
  BsBriefcase,
  BsGear,
  BsPerson,
  BsTrophy,
  BsArrowUpRight,
  BsBoxArrowRight,
  BsCheckCircleFill,
  BsCircle,
  BsXLg,
  BsPencilSquare,
} from 'react-icons/bs';
import ResumeAnalyzer from './sections/ResumeAnalyzer';
import MockInterview from './sections/MockInterview';
import GitHubDNA from './sections/GitHubDNA';
import SkillGapFinder from './sections/SkillGapFinder';
import CareerRoadmap from './sections/CareerRoadmap';
import JobMatcher from './sections/JobMatcher';
import AIChatbot from './sections/AIChatbot';
import Analytics from './sections/Analytics';
import LeaderboardSection from './sections/LeaderboardSection';
import SettingsSection from './sections/SettingsSection';
import api from '../../utils/api';
import './Dashboard.css';

const sidebarLinks = [
  { icon: <BsGrid />, label: 'Overview', key: 'overview' },
  { icon: <BsFileEarmarkText />, label: 'Resume Analyzer', key: 'resume', badge: null },
  { icon: <BsCameraVideo />, label: 'Mock Interview', key: 'interview', badge: 'NEW', badgeClass: 'new' },
  { icon: <BsGithub />, label: 'GitHub DNA', key: 'github', badge: null },
  { icon: <BsLightningCharge />, label: 'Skill Gap Finder', key: 'skillgap', badge: null },
  { icon: <BsMap />, label: 'Career Roadmap', key: 'roadmap', badge: null },
  { icon: <BsBriefcase />, label: 'Job Matcher', key: 'jobs', badge: null, badgeClass: '' },
  { icon: <BsChatDots />, label: 'AI Chatbot', key: 'chatbot', badge: null },
  { icon: <BsBarChartLine />, label: 'Analytics', key: 'analytics', badge: null },
  { icon: <BsTrophy />, label: 'Leaderboard', key: 'leaderboard', badge: null },
];

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

const formatRelativeTime = (value) => {
  if (!value) return 'No activity yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No activity yet';

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60000);
  const diffHours = Math.round(diffMinutes / 60);
  const diffDays = Math.round(diffHours / 24);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
};

const getActivityTone = (type) => {
  if (type === 'resume') return 'purple';
  if (type === 'interview') return 'teal';
  if (type === 'roadmap' || type === 'course') return 'green';
  if (type === 'job_apply') return 'pink';
  if (type === 'chatbot' || type === 'login') return 'purple';
  return 'green';
};

const getActivityIcon = (type) => {
  if (type === 'resume') return <BsFileEarmarkText />;
  if (type === 'interview') return <BsCameraVideo />;
  if (type === 'roadmap') return <BsMap />;
  if (type === 'job_apply') return <BsBriefcase />;
  if (type === 'chatbot') return <BsChatDots />;
  if (type === 'course') return <BsLightningCharge />;
  return <BsTrophy />;
};

const getActivityTitle = (activity) => {
  if (!activity?.type) return activity?.title || 'Activity recorded';
  if (activity.type === 'login') return activity.title || 'Daily login';
  return activity.title || 'Activity recorded';
};

const buildNextActions = (stats = {}) => {
  const actions = [];

  if (!stats.topResumeScore) {
    actions.push({ title: 'Upload your first resume', meta: 'No resume score recorded yet', priority: 'high', status: 'pending' });
  } else if (stats.topResumeScore < 80) {
    actions.push({ title: 'Raise your resume score', meta: `Top resume score is ${stats.topResumeScore}/100`, priority: 'high', status: 'progress' });
  }

  if ((stats.completedInterviews || 0) < 2) {
    actions.push({ title: 'Complete another mock interview', meta: `${stats.completedInterviews || 0} completed so far`, priority: 'medium', status: 'pending' });
  }

  if ((stats.roadmapProgress || 0) < 60) {
    actions.push({ title: 'Push roadmap progress forward', meta: `Roadmap is at ${stats.roadmapProgress || 0}%`, priority: 'medium', status: 'progress' });
  }

  if ((stats.totalActivitiesInPeriod || 0) < 5) {
    actions.push({ title: 'Build a stronger activity streak', meta: `${stats.totalActivitiesInPeriod || 0} activities this week`, priority: 'low', status: 'pending' });
  }

  if (!actions.length) {
    actions.push({ title: 'Keep the momentum', meta: 'Your latest record looks healthy. Maintain the streak.', priority: 'low', status: 'done' });
  }

  return actions.slice(0, 4);
};

const Dashboard = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('overview');
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [completion, setCompletion] = useState({ percentage: 0, fields: [] });
  const [profileForm, setProfileForm] = useState({ name: '', bio: '', skills: '', careerGoal: '', avatar: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [overviewUpdatedAt, setOverviewUpdatedAt] = useState(null);
  const [jobMatchesCount, setJobMatchesCount] = useState(0);
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const stored = localStorage.getItem('user');
  const user = stored ? JSON.parse(stored) : null;
  const firstName = user?.name?.split(' ')[0] || 'User';

  const fetchProfile = useCallback(async () => {
    try {
      const data = await api.get('/profile');
      if (data.success) {
        setProfileData(data.user);
        setCompletion(data.completion);
        setProfileForm({
          name: data.user.name || '',
          bio: data.user.bio || '',
          skills: (data.user.skills || []).join(', '),
          careerGoal: data.user.careerGoal || '',
          avatar: data.user.avatar || '',
        });
        localStorage.setItem('user', JSON.stringify(data.user));
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    }
  }, []);

  const fetchOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await api.get('/analytics?period=week');
      setOverviewData(data.data);
      setOverviewError('');
      setOverviewUpdatedAt(new Date());
    } catch (err) {
      setOverviewError(err.message || 'Failed to load overview data');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const fetchJobMatchesCount = useCallback(async () => {
    try {
      const data = await api.get('/jobs?limit=1');
      const total = Number(data?.totalMatches ?? data?.jobs?.length ?? 0);
      setJobMatchesCount(Number.isFinite(total) ? total : 0);
    } catch {
      setJobMatchesCount(0);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
    fetchOverview();
    fetchJobMatchesCount();
  }, [fetchProfile, fetchOverview, fetchJobMatchesCount]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchOverview();
        fetchJobMatchesCount();
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [fetchOverview, fetchJobMatchesCount]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    try {
      const data = await api.put('/profile', {
          name: profileForm.name,
          bio: profileForm.bio,
          skills: profileForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
          careerGoal: profileForm.careerGoal,
          avatar: profileForm.avatar,
      });
      if (data.success) {
        setProfileData(data.user);
        setCompletion(data.completion);
        localStorage.setItem('user', JSON.stringify(data.user));
        setProfileMsg('Profile updated!');
        setTimeout(() => setProfileMsg(''), 2500);
      } else {
        setProfileMsg(data.message || data.errors?.[0]?.msg || 'Update failed');
      }
    } catch (err) {
      setProfileMsg('Network error');
    } finally {
      setProfileSaving(false);
    }
  };

  const stats = useMemo(() => overviewData?.stats || {}, [overviewData]);
  const avgScores = useMemo(() => overviewData?.avgScores || {}, [overviewData]);
  const recentActivity = useMemo(() => overviewData?.recentActivity || [], [overviewData]);
  const skillProgress = useMemo(() => overviewData?.skillProgress || [], [overviewData]);
  const topResumeScore = stats.topResumeScore || 0;
  const careerHealthScore = stats.careerHealthScore || 0;
  const totalActivities = stats.totalActivitiesInPeriod || 0;
  const totalPoints = stats.totalPointsInPeriod || 0;
  const latestActivityLabel = formatRelativeTime(overviewData?.latestActivity);
  const healthStatus = careerHealthScore >= 80 ? 'Strong' : careerHealthScore >= 60 ? 'Growing' : 'Needs focus';
  const healthStatusClass = careerHealthScore >= 80 ? 'good' : careerHealthScore >= 60 ? 'warn' : 'bad';
  const healthBreakdown = useMemo(() => ([
    {
      name: 'Resume',
      pct: topResumeScore || 0,
      color: 'var(--primary)',
      dotClass: 'resume',
    },
    {
      name: 'Interviews',
      pct: avgScores.overall || 0,
      color: 'var(--secondary)',
      dotClass: 'projects',
    },
    {
      name: 'Roadmap',
      pct: stats.roadmapProgress || 0,
      color: 'var(--accent)',
      dotClass: 'interview',
    },
    {
      name: 'Activity',
      pct: stats.activityMomentum || Math.min(100, totalActivities * 12),
      color: '#fdcb6e',
      dotClass: 'skills',
    },
  ]), [avgScores.overall, stats.activityMomentum, stats.roadmapProgress, topResumeScore, totalActivities]);
  const overviewStats = useMemo(() => ([
    {
      icon: <BsBarChartLine />,
      iconClass: 'purple',
      value: `${careerHealthScore}`,
      label: 'Career Health',
      change: healthStatus,
      changeClass: healthStatusClass === 'good' ? 'up' : healthStatusClass === 'warn' ? 'up' : 'down',
    },
    {
      icon: <BsFileEarmarkText />,
      iconClass: 'teal',
      value: `${topResumeScore}%`,
      label: 'Top Resume Score',
      change: topResumeScore >= 80 ? 'Strong' : 'Needs polish',
      changeClass: topResumeScore >= 80 ? 'up' : 'down',
    },
    {
      icon: <BsCameraVideo />,
      iconClass: 'pink',
      value: `${stats.completedInterviews || 0}`,
      label: 'Interviews Done',
      change: `${avgScores.overall || 0}% avg`,
      changeClass: (stats.completedInterviews || 0) > 0 ? 'up' : 'down',
    },
    {
      icon: <BsLightningCharge />,
      iconClass: 'green',
      value: `${totalActivities}`,
      label: 'Activities This Week',
      change: `${totalPoints} pts`,
      changeClass: totalActivities > 0 ? 'up' : 'down',
    },
  ]), [avgScores.overall, careerHealthScore, healthStatus, healthStatusClass, stats.completedInterviews, topResumeScore, totalActivities, totalPoints]);
  const quickStats = useMemo(() => (Array.isArray(overviewStats) ? overviewStats : []), [overviewStats]);
  const nextActions = useMemo(() => buildNextActions(stats), [stats]);
  const overviewSubtitle = overviewLoading
    ? 'Syncing your latest activity records...'
    : overviewError
      ? overviewError
      : `Last synced ${overviewUpdatedAt ? overviewUpdatedAt.toLocaleTimeString() : 'just now'} · ${latestActivityLabel}`;

  return (
    <div className="dashboard">
      {/* Sidebar */}
      <aside className={`dashboard-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Link to="/" className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <HiOutlineSparkles />
          </div>
          <div className="sidebar-logo-text">
            Career<span>AI</span>
          </div>
        </Link>

        <nav className="sidebar-nav">
          <span className="sidebar-section-label">Main</span>
          {sidebarLinks.slice(0, 5).map((link, i) => (
            <div key={i} className={`sidebar-link ${activeSection === link.key ? 'active' : ''}`} onClick={() => { setActiveSection(link.key); setSidebarOpen(false); }}>
              <span className="sidebar-link-icon">{link.icon}</span>
              {link.label}
              {(link.badge || (link.key === 'jobs' && jobMatchesCount > 0)) && (
                <span className={`sidebar-link-badge ${link.badgeClass ? `sidebar-link-badge--${link.badgeClass}` : ''}`}>
                  {link.key === 'jobs' ? jobMatchesCount : link.badge}
                </span>
              )}
            </div>
          ))}

          <span className="sidebar-section-label">Career Tools</span>
          {sidebarLinks.slice(5).map((link, i) => (
            <div key={i} className={`sidebar-link ${activeSection === link.key ? 'active' : ''}`} onClick={() => { setActiveSection(link.key); setSidebarOpen(false); }}>
              <span className="sidebar-link-icon">{link.icon}</span>
              {link.label}
              {(link.badge || (link.key === 'jobs' && jobMatchesCount > 0)) && (
                <span className={`sidebar-link-badge ${link.badgeClass ? `sidebar-link-badge--${link.badgeClass}` : ''}`}>
                  {link.key === 'jobs' ? jobMatchesCount : link.badge}
                </span>
              )}
            </div>
          ))}

          <span className="sidebar-section-label">Account</span>
          <div className="sidebar-link" onClick={() => setProfileOpen(true)}>
            <span className="sidebar-link-icon"><BsPerson /></span>
            Profile
            {completion.percentage < 100 && (
              <span className="sidebar-link-badge sidebar-link-badge--new">{completion.percentage}%</span>
            )}
          </div>
          <div className={`sidebar-link ${activeSection === 'settings' ? 'active' : ''}`} onClick={() => { setActiveSection('settings'); setSidebarOpen(false); }}>
            <span className="sidebar-link-icon"><BsGear /></span>
            Settings
          </div>
          <div className="sidebar-link sidebar-link--logout" onClick={handleLogout}>
            <span className="sidebar-link-icon"><BsBoxArrowRight /></span>
            Logout
          </div>
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-avatar">{firstName.charAt(0).toUpperCase()}</div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">{user?.name || 'User'}</div>
            <div className="sidebar-user-email">{user?.email || ''}</div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="dashboard-main">
        {/* Header */}
        <motion.div
          className="dashboard-header"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="dashboard-greeting">
            <h1>{getGreeting()}, {firstName} 👋</h1>
            <p>Your career score improved by 5 points this week. Keep it up!</p>
          </div>
          <div className="dashboard-header-actions">
            <div className="dashboard-search">
              <HiOutlineSearch className="dashboard-search-icon" />
              <input type="text" placeholder="Search modules..." />
            </div>
            <button className="dashboard-notif-btn">
              <HiOutlineBell />
              <span className="notif-dot" />
            </button>
          </div>
        </motion.div>

        {/* Section Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3 }}
          >
          {activeSection === 'overview' && (
            <>
              <div className="quick-stats">
                {quickStats.map((stat, i) => (
                  <motion.div
                    key={i}
                    className="quick-stat-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.1, duration: 0.4 }}
                  >
                    <div className="quick-stat-top">
                      <div className={`quick-stat-icon quick-stat-icon--${stat.iconClass}`}>
                        {stat.icon}
                      </div>
                      <span className={`quick-stat-change quick-stat-change--${stat.changeClass}`}>
                        <BsArrowUpRight style={{ marginRight: 3 }} />
                        {stat.change}
                      </span>
                    </div>
                    <div className="quick-stat-value">{stat.value}</div>
                    <div className="quick-stat-label">{stat.label}</div>
                  </motion.div>
                ))}
              </div>

              {completion.percentage < 100 && (
                <motion.div
                  className="profile-completion-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25, duration: 0.5 }}
                >
                  <div className="pcc-left">
                    <div className="pcc-icon"><BsPerson /></div>
                    <div className="pcc-info">
                      <h3>Complete Your Profile</h3>
                      <p>{completion.percentage}% complete — fill in missing details to unlock full features</p>
                      <div className="pcc-bar">
                        <motion.div
                          className="pcc-bar-fill"
                          initial={{ width: 0 }}
                          animate={{ width: `${completion.percentage}%` }}
                          transition={{ delay: 0.4, duration: 0.8 }}
                        />
                      </div>
                      <div className="pcc-checklist">
                        {completion.fields.map((f, i) => (
                          <span key={i} className={`pcc-check-item ${f.done ? 'done' : ''}`}>
                            {f.done ? <BsCheckCircleFill /> : <BsCircle />}
                            {f.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button className="pcc-btn" onClick={() => setProfileOpen(true)}>
                    <BsPencilSquare /> Complete Profile
                  </button>
                </motion.div>
              )}

              <div className="dashboard-grid">
                <motion.div
                  className="dash-card"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.5 }}
                >
                  <div className="dash-card-header">
                    <h3>Career Health Score</h3>
                    <span className="dash-card-header-action">Live from records</span>
                  </div>
                  <div className="dash-card-body">
                    <div className="career-health">
                      <div className="career-health-ring">
                        <svg viewBox="0 0 120 120">
                          <defs>
                            <linearGradient id="healthGradientCard" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="var(--primary)" />
                              <stop offset="100%" stopColor="var(--secondary)" />
                            </linearGradient>
                          </defs>
                          <circle className="ring-bg" cx="60" cy="60" r="55" />
                          <circle
                            className="ring-fill"
                            cx="60"
                            cy="60"
                            r="55"
                            style={{ stroke: 'url(#healthGradientCard)' }}
                            strokeDasharray={2 * Math.PI * 55}
                            strokeDashoffset={(2 * Math.PI * 55) - ((careerHealthScore / 100) * (2 * Math.PI * 55))}
                          />
                        </svg>
                        <div className="career-health-score">
                          <span className="score-num">{careerHealthScore}</span>
                          <span className={`score-status score-status--${healthStatusClass}`}>{healthStatus}</span>
                        </div>
                      </div>

                      <div className="career-health-details">
                        {healthBreakdown.map((d, i) => (
                          <div key={i} className="ch-detail">
                            <div className="ch-detail-left">
                              <div className={`ch-detail-dot ch-detail-dot--${d.dotClass}`} />
                              <span className="ch-detail-name">{d.name}</span>
                            </div>
                            <div className="ch-detail-bar">
                              <motion.div
                                className="ch-detail-fill"
                                style={{ background: d.color }}
                                initial={{ width: 0 }}
                                animate={{ width: `${d.pct}%` }}
                                transition={{ delay: 0.5 + i * 0.15, duration: 0.8 }}
                              />
                            </div>
                            <span className="ch-detail-pct">{d.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  className="dash-card"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.5 }}
                >
                  <div className="dash-card-header">
                    <h3>Next Best Actions</h3>
                    <span className="dash-card-header-action">Based on your records</span>
                  </div>
                  <div className="dash-card-body">
                    <div className="upcoming-tasks">
                      {nextActions.map((task, i) => (
                        <div key={i} className="task-item">
                          <div className={`task-priority task-priority--${task.priority}`} />
                          <div className="task-info">
                            <div className="task-title">{task.title}</div>
                            <div className="task-meta">{task.meta}</div>
                          </div>
                          <span className={`task-status task-status--${task.status}`}>
                            {task.status === 'progress' ? 'In Progress' : task.status === 'done' ? 'Done' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>

              <div className="dashboard-bottom-grid">
                <motion.div
                  className="dash-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                >
                  <div className="dash-card-header">
                    <h3>Career Signals</h3>
                    <span className="dash-card-header-action">From your latest platform activity</span>
                  </div>
                  <div className="dash-card-body">
                    {skillProgress.length > 0 ? (
                      <div className="overview-signal-list">
                        {skillProgress.map((signal, i) => (
                          <div key={i} className="overview-signal-row">
                            <div className="overview-signal-info">
                              <span className="overview-signal-name">{signal.name}</span>
                              <span className="overview-signal-value">{signal.level}%</span>
                            </div>
                            <div className="overview-signal-bar">
                              <motion.div
                                className="overview-signal-fill"
                                initial={{ width: 0 }}
                                animate={{ width: `${signal.level}%` }}
                                transition={{ delay: 0.55 + i * 0.12, duration: 0.8 }}
                              />
                            </div>
                            {signal.change !== undefined && (
                              <span className="overview-signal-change">
                                {signal.change >= 0 ? '+' : ''}{signal.change}%
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="overview-empty-state">
                        <BsLightningCharge />
                        <p>Complete interviews and roadmap milestones to populate your career signals.</p>
                      </div>
                    )}
                  </div>
                </motion.div>

                <motion.div
                  className="dash-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6, duration: 0.5 }}
                >
                  <div className="dash-card-header">
                    <h3>Recent Activity</h3>
                    <span className="dash-card-header-action">Updated live</span>
                  </div>
                  <div className="dash-card-body">
                    <div className="recent-activity">
                      {recentActivity.length > 0 ? recentActivity.map((activity, i) => (
                        <div key={i} className="activity-item">
                          <div className={`activity-icon activity-icon--${getActivityTone(activity.type)}`}>
                            {getActivityIcon(activity.type)}
                          </div>
                          <div className="activity-text">
                            <p>{getActivityTitle(activity)}</p>
                            <span>{formatRelativeTime(activity.createdAt)}</span>
                          </div>
                        </div>
                      )) : (
                        <div className="overview-empty-state">
                          <BsTrophy />
                          <p>No recent activity yet. Resume uploads, interviews, roadmap updates, and logins will appear here.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            </>
          )}

        {activeSection === 'resume' && <ResumeAnalyzer />}
        {activeSection === 'interview' && <MockInterview />}
        {activeSection === 'github' && <GitHubDNA />}
        {activeSection === 'skillgap' && <SkillGapFinder />}
        {activeSection === 'roadmap' && <CareerRoadmap />}
        {activeSection === 'jobs' && <JobMatcher />}
        {activeSection === 'chatbot' && <AIChatbot />}
        {activeSection === 'analytics' && <Analytics />}
        {activeSection === 'leaderboard' && <LeaderboardSection />}
        {activeSection === 'settings' && <SettingsSection />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Profile Panel */}
      <AnimatePresence>
        {profileOpen && (
          <>
            <motion.div
              className="profile-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setProfileOpen(false)}
            />
            <motion.div
              className="profile-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            >
              <div className="profile-panel-header">
                <h2>Edit Profile</h2>
                <button className="profile-panel-close" onClick={() => setProfileOpen(false)}>
                  <BsXLg />
                </button>
              </div>

              <div className="profile-panel-avatar-section">
                <div className="profile-panel-avatar">
                  {profileData?.avatar ? (
                    <img src={profileData.avatar} alt={profileData.name} />
                  ) : (
                    <span>{firstName.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="profile-panel-avatar-info">
                  <h3>{profileData?.name || 'User'}</h3>
                  <p>{profileData?.email || ''}</p>
                </div>
              </div>

              <div className="profile-panel-progress">
                <div className="profile-panel-progress-label">
                  <span>Profile Completion</span>
                  <span className="profile-panel-progress-pct">{completion.percentage}%</span>
                </div>
                <div className="profile-panel-progress-bar">
                  <div className="profile-panel-progress-fill" style={{ width: `${completion.percentage}%` }} />
                </div>
              </div>

              <form className="profile-panel-form" onSubmit={handleProfileSave}>
                <div className="profile-field">
                  <label>Full Name</label>
                  <input
                    type="text"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    placeholder="Your full name"
                  />
                </div>
                <div className="profile-field">
                  <label>Avatar URL</label>
                  <input
                    type="text"
                    value={profileForm.avatar}
                    onChange={(e) => setProfileForm({ ...profileForm, avatar: e.target.value })}
                    placeholder="https://example.com/avatar.jpg"
                  />
                </div>
                <div className="profile-field">
                  <label>Bio</label>
                  <textarea
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    placeholder="Tell us about yourself..."
                    rows={3}
                    maxLength={300}
                  />
                  <span className="profile-field-hint">{profileForm.bio.length}/300</span>
                </div>
                <div className="profile-field">
                  <label>Skills <span className="profile-field-hint">(comma-separated)</span></label>
                  <input
                    type="text"
                    value={profileForm.skills}
                    onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                    placeholder="React, Node.js, Python, Machine Learning"
                  />
                </div>
                <div className="profile-field">
                  <label>Career Goal</label>
                  <input
                    type="text"
                    value={profileForm.careerGoal}
                    onChange={(e) => setProfileForm({ ...profileForm, careerGoal: e.target.value })}
                    placeholder="e.g. Full Stack Developer at a top tech company"
                  />
                </div>

                {profileMsg && (
                  <div className={`profile-msg ${profileMsg === 'Profile updated!' ? 'success' : 'error'}`}>
                    {profileMsg}
                  </div>
                )}

                <button type="submit" className="profile-save-btn" disabled={profileSaving}>
                  {profileSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Sidebar Toggle */}
      <button
        className="sidebar-mobile-toggle"
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        {sidebarOpen ? <HiOutlineX /> : <HiOutlineMenu />}
      </button>
    </div>
  );
};

export default Dashboard;
