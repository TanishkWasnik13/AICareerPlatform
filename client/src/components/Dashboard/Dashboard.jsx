import React, { useState, useEffect, useCallback } from 'react';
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
import './Dashboard.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const sidebarLinks = [
  { icon: <BsGrid />, label: 'Overview', key: 'overview' },
  { icon: <BsFileEarmarkText />, label: 'Resume Analyzer', key: 'resume', badge: null },
  { icon: <BsCameraVideo />, label: 'Mock Interview', key: 'interview', badge: 'NEW', badgeClass: 'new' },
  { icon: <BsGithub />, label: 'GitHub DNA', key: 'github', badge: null },
  { icon: <BsLightningCharge />, label: 'Skill Gap Finder', key: 'skillgap', badge: null },
  { icon: <BsMap />, label: 'Career Roadmap', key: 'roadmap', badge: null },
  { icon: <BsBriefcase />, label: 'Job Matcher', key: 'jobs', badge: '3', badgeClass: '' },
  { icon: <BsChatDots />, label: 'AI Chatbot', key: 'chatbot', badge: null },
  { icon: <BsBarChartLine />, label: 'Analytics', key: 'analytics', badge: null },
  { icon: <BsTrophy />, label: 'Leaderboard', key: 'leaderboard', badge: null },
];

const quickStats = [
  { icon: <BsBarChartLine />, iconClass: 'purple', value: '86', label: 'Career Health', change: '+5', changeClass: 'up' },
  { icon: <BsFileEarmarkText />, iconClass: 'teal', value: '92%', label: 'Resume Score', change: '+12', changeClass: 'up' },
  { icon: <BsCameraVideo />, iconClass: 'pink', value: '7', label: 'Interviews Done', change: '+2', changeClass: 'up' },
  { icon: <BsLightningCharge />, iconClass: 'green', value: '23', label: 'Skills Tracked', change: '+4', changeClass: 'up' },
];

const tasks = [
  { title: 'Complete System Design Module', meta: 'Career Roadmap · Due Today', priority: 'high', status: 'progress' },
  { title: 'Practice Mock Interview #8', meta: 'AI Interview · Due Tomorrow', priority: 'medium', status: 'pending' },
  { title: 'Upload Updated Resume', meta: 'Resume Analyzer · Due in 3 days', priority: 'low', status: 'pending' },
  { title: 'Review Docker Basics', meta: 'Skill Gap · Completed', priority: 'low', status: 'done' },
];

const activities = [
  { icon: <BsFileEarmarkText />, iconClass: 'purple', text: 'Resume score improved to 92%', time: '2 hours ago' },
  { icon: <BsCameraVideo />, iconClass: 'teal', text: 'Completed Mock Interview #7 — Score: 78/100', time: '5 hours ago' },
  { icon: <BsLightningCharge />, iconClass: 'pink', text: 'New skill gap detected: Kubernetes', time: '1 day ago' },
  { icon: <BsTrophy />, iconClass: 'green', text: 'Achievement unlocked: 7-Day Streak 🔥', time: '2 days ago' },
];

const healthDetails = [
  { name: 'Skills', pct: 88, color: 'var(--primary)', dotClass: 'skills' },
  { name: 'Projects', pct: 72, color: 'var(--secondary)', dotClass: 'projects' },
  { name: 'Interview', pct: 78, color: 'var(--accent)', dotClass: 'interview' },
  { name: 'Resume', pct: 92, color: '#fdcb6e', dotClass: 'resume' },
];

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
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
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const stored = localStorage.getItem('user');
  const user = stored ? JSON.parse(stored) : null;
  const firstName = user?.name?.split(' ')[0] || 'User';
  const token = localStorage.getItem('token');

  const fetchProfile = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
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
  }, [token]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    try {
      const res = await fetch(`${API_URL}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: profileForm.name,
          bio: profileForm.bio,
          skills: profileForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
          careerGoal: profileForm.careerGoal,
          avatar: profileForm.avatar,
        }),
      });
      const data = await res.json();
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

  const circumference = 2 * Math.PI * 55;
  const healthScore = 86;
  const offset = circumference - (healthScore / 100) * circumference;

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
              {link.badge && (
                <span className={`sidebar-link-badge ${link.badgeClass ? `sidebar-link-badge--${link.badgeClass}` : ''}`}>
                  {link.badge}
                </span>
              )}
            </div>
          ))}

          <span className="sidebar-section-label">Career Tools</span>
          {sidebarLinks.slice(5).map((link, i) => (
            <div key={i} className={`sidebar-link ${activeSection === link.key ? 'active' : ''}`} onClick={() => { setActiveSection(link.key); setSidebarOpen(false); }}>
              <span className="sidebar-link-icon">{link.icon}</span>
              {link.label}
              {link.badge && (
                <span className={`sidebar-link-badge ${link.badgeClass ? `sidebar-link-badge--${link.badgeClass}` : ''}`}>
                  {link.badge}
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
        {/* Quick Stats */}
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

        {/* Profile Completion Card */}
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

        {/* Main Grid */}
        <div className="dashboard-grid">
          {/* Career Health Score */}
          <motion.div
            className="dash-card"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <div className="dash-card-header">
              <h3>Career Health Score</h3>
              <span className="dash-card-header-action">View Details →</span>
            </div>
            <div className="dash-card-body">
              <div className="career-health">
                <div className="career-health-ring">
                  <svg viewBox="0 0 120 120">
                    <defs>
                      <linearGradient id="healthGradient" x1="0%" y1="0%" x2="100%" y2="100%">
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
                      strokeDasharray={circumference}
                      strokeDashoffset={offset}
                    />
                  </svg>
                  <div className="career-health-score">
                    <span className="score-num">{healthScore}</span>
                    <span className="score-label">out of 100</span>
                  </div>
                </div>

                <div className="career-health-details">
                  {healthDetails.map((d, i) => (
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

          {/* Upcoming Tasks */}
          <motion.div
            className="dash-card"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <div className="dash-card-header">
              <h3>Upcoming Tasks</h3>
              <span className="dash-card-header-action">See All →</span>
            </div>
            <div className="dash-card-body">
              <div className="upcoming-tasks">
                {tasks.map((task, i) => (
                  <div key={i} className="task-item">
                    <div className={`task-priority task-priority--${task.priority}`} />
                    <div className="task-info">
                      <div className="task-title">{task.title}</div>
                      <div className="task-meta">{task.meta}</div>
                    </div>
                    <span className={`task-status task-status--${task.status}`}>
                      {task.status === 'progress' ? 'In Progress' :
                       task.status === 'done' ? 'Done' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom Grid */}
        <div className="dashboard-bottom-grid">
          {/* Skill Radar */}
          <motion.div
            className="dash-card"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
          >
            <div className="dash-card-header">
              <h3>Skill Radar</h3>
              <span className="dash-card-header-action">Expand →</span>
            </div>
            <div className="dash-card-body">
              <div className="skill-radar-placeholder">
                <div className="radar-rings">
                  <div className="radar-ring radar-ring--1" />
                  <div className="radar-ring radar-ring--2" />
                  <div className="radar-ring radar-ring--3" />
                  <div className="radar-dot radar-dot--1" />
                  <div className="radar-dot radar-dot--2" />
                  <div className="radar-dot radar-dot--3" />
                  <div className="radar-dot radar-dot--4" />
                </div>
              </div>
            </div>
          </motion.div>

          {/* Recent Activity */}
          <motion.div
            className="dash-card"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.5 }}
          >
            <div className="dash-card-header">
              <h3>Recent Activity</h3>
              <span className="dash-card-header-action">View All →</span>
            </div>
            <div className="dash-card-body">
              <div className="recent-activity">
                {activities.map((a, i) => (
                  <div key={i} className="activity-item">
                    <div className={`activity-icon activity-icon--${a.iconClass}`}>
                      {a.icon}
                    </div>
                    <div className="activity-text">
                      <p>{a.text}</p>
                      <span>{a.time}</span>
                    </div>
                  </div>
                ))}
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
