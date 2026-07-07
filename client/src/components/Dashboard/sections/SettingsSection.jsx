import React, { useState, useEffect } from 'react';
import { FiUser, FiLock, FiBell, FiGlobe, FiTrash2, FiSave, FiEye, FiEyeOff, FiCheck } from 'react-icons/fi';
import { HiOutlineCog6Tooth } from 'react-icons/hi2';
import api from '../../../utils/api';
import './SettingsSection.css';

const tabs = [
  { key: 'account', label: 'Account', icon: <FiUser /> },
  { key: 'security', label: 'Security', icon: <FiLock /> },
  { key: 'notifications', label: 'Notifications', icon: <FiBell /> },
];

export default function SettingsSection() {
  const [activeTab, setActiveTab] = useState('account');
  const [saved, setSaved] = useState(false);
  const [savingSection, setSavingSection] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountProvider, setAccountProvider] = useState('local');

  const [account, setAccount] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    bio: '',
    location: '',
    website: '',
  });

  const [notifications, setNotifications] = useState({
    emailUpdates: true,
    jobAlerts: true,
    interviewReminders: true,
    roadmapMilestones: true,
    deadlineAlerts: true,
    resumeFeedback: true,
    weeklyDigest: false,
  });

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [profileRes, settingsRes] = await Promise.all([
          api.get('/profile'),
          api.get('/settings'),
        ]);

        const u = profileRes.user;
        const nameParts = (u.name || '').split(' ');
        setAccount({
          firstName: nameParts[0] || '',
          lastName: nameParts.slice(1).join(' ') || '',
          email: u.email || '',
          phone: u.phone || '',
          bio: u.bio || '',
          location: u.location || '',
          website: u.website || '',
        });
        setAccountProvider(u.provider || 'local');

        const s = settingsRes.data || {};
        if (s.notifications) setNotifications((prev) => ({ ...prev, ...s.notifications }));
      } catch (err) {
        console.error('Failed to load settings:', err);
        setError('Failed to load settings');
      }
    };

    loadSettings();
  }, []);

  const showSaved = (text) => {
    setMessage(text);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setMessage('');
    }, 2000);
  };

  const handleSave = async () => {
    setError('');
    setSavingSection('all');
    try {
      // Save profile
      await api.put('/profile', {
        name: `${account.firstName} ${account.lastName}`.trim(),
        bio: account.bio,
        phone: account.phone,
        location: account.location,
        website: account.website,
      });

      // Save settings
      await api.put('/settings', { notifications, appearance: { theme: 'dark' } });

      showSaved('All settings saved!');
    } catch (err) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSavingSection('');
    }
  };

  const handleSaveNotifications = async () => {
    setError('');
    setSavingSection('notifications');
    try {
      await api.put('/settings', { notifications });
      showSaved('Notification preferences saved!');
    } catch (err) {
      setError(err.message || 'Failed to save notification preferences');
    } finally {
      setSavingSection('');
    }
  };

  const handleSaveAccount = async () => {
    setError('');
    setSavingSection('account');
    try {
      await api.put('/profile', {
        name: `${account.firstName} ${account.lastName}`.trim(),
        bio: account.bio,
        phone: account.phone,
        location: account.location,
        website: account.website,
      });
      showSaved('Account details saved!');
    } catch (err) {
      setError(err.message || 'Failed to save account details');
    } finally {
      setSavingSection('');
    }
  };

  const handleChangePassword = async () => {
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setSavingSection('security');
    try {
      await api.put('/settings/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showSaved('Password updated successfully!');
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setSavingSection('');
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;
    try {
      let password = '';

      if (accountProvider === 'local') {
        password = window.prompt('Enter your current password to confirm account deletion') || '';
        if (!password.trim()) {
          setError('Password is required to delete your account');
          return;
        }
      }

      await api.delete('/settings/account', password ? { password } : undefined);
      localStorage.removeItem('token');
      window.location.href = '/';
    } catch (err) {
      setError(err.message || 'Failed to delete account');
    }
  };

  const toggleNotification = (key) => {
    setNotifications((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="st-section">
      {/* Header */}
      <div className="st-header">
        <div className="st-header-left">
          <div className="st-header-icon"><HiOutlineCog6Tooth /></div>
          <div>
            <h2>Settings</h2>
            <p>Manage your account and preferences</p>
          </div>
        </div>
        <button className={`st-save-btn ${saved ? 'saved' : ''}`} onClick={handleSave} disabled={savingSection === 'all'}>
          {saved ? <><FiCheck /> Saved!</> : <><FiSave /> {savingSection === 'all' ? 'Saving...' : 'Save Changes'}</>}
        </button>
      </div>

      {error && <div className="st-error">{error}</div>}
      {message && !error && <div className="st-success">{message}</div>}

      <div className="st-layout">
        {/* Tabs Sidebar */}
        <div className="st-tabs-sidebar">
          {tabs.map((t) => (
            <button
              key={t.key}
              className={`st-tab ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
          <div className="st-tab-divider" />
          <button className="st-tab danger" onClick={handleDeleteAccount}>
            <FiTrash2 />
            Delete Account
          </button>
        </div>

        {/* Content */}
        <div className="st-content">
          {/* Account */}
          {activeTab === 'account' && (
            <div className="st-panel">
              <div className="st-panel-header">
                <div>
                  <h3>Account Information</h3>
                  <p className="st-panel-desc">Update your personal details</p>
                </div>
                <button className="st-save-btn st-save-btn--secondary" type="button" onClick={handleSaveAccount} disabled={savingSection === 'account'}>
                  <FiSave /> {savingSection === 'account' ? 'Saving...' : 'Save Account'}
                </button>
              </div>
              <div className="st-form-grid">
                <div className="st-field">
                  <label>First Name</label>
                  <input type="text" value={account.firstName} onChange={(e) => setAccount({ ...account, firstName: e.target.value })} />
                </div>
                <div className="st-field">
                  <label>Last Name</label>
                  <input type="text" value={account.lastName} onChange={(e) => setAccount({ ...account, lastName: e.target.value })} />
                </div>
                <div className="st-field full">
                  <label>Email Address</label>
                  <input type="email" value={account.email} readOnly disabled />
                  <span className="st-field-hint">Email is managed by your sign-in method and cannot be changed here.</span>
                </div>
                <div className="st-field">
                  <label>Phone Number</label>
                  <input type="tel" value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} />
                </div>
                <div className="st-field">
                  <label>Location</label>
                  <input type="text" value={account.location} onChange={(e) => setAccount({ ...account, location: e.target.value })} />
                </div>
                <div className="st-field full">
                  <label>Website</label>
                  <input type="url" value={account.website} onChange={(e) => setAccount({ ...account, website: e.target.value })} />
                </div>
                <div className="st-field full">
                  <label>Bio</label>
                  <textarea rows="3" value={account.bio} onChange={(e) => setAccount({ ...account, bio: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          {/* Security */}
          {activeTab === 'security' && (
            <div className="st-panel">
              <h3>Security Settings</h3>
              <p className="st-panel-desc">Manage your password and security options</p>
              <div className="st-form-grid">
                <div className="st-field full">
                  <label>Current Password</label>
                  <div className="st-password-wrap">
                    <input type={showPassword ? 'text' : 'password'} placeholder="Enter current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                    <button className="st-eye-btn" onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? <FiEyeOff /> : <FiEye />}
                    </button>
                  </div>
                </div>
                <div className="st-field">
                  <label>New Password</label>
                  <input type="password" placeholder="Enter new password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <div className="st-field">
                  <label>Confirm Password</label>
                  <input type="password" placeholder="Confirm new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </div>
              </div>
              <button className="st-save-btn" type="button" onClick={handleChangePassword} disabled={savingSection === 'security'} style={{ marginTop: '1rem' }}>
                <FiSave /> {savingSection === 'security' ? 'Updating...' : 'Update Password'}
              </button>
              <div className="st-security-options">
                <h4>Active Sessions</h4>
                <div className="st-session">
                  <div className="st-session-info">
                    <FiGlobe />
                    <div>
                      <strong>Chrome on Windows</strong>
                      <span>San Francisco, CA &middot; Current session</span>
                    </div>
                  </div>
                  <span className="st-session-active">Active</span>
                </div>
              </div>
            </div>
          )}

          {/* Notifications */}
          {activeTab === 'notifications' && (
            <div className="st-panel">
              <div className="st-panel-header">
                <div>
                  <h3>Notification Preferences</h3>
                  <p className="st-panel-desc">Choose what notifications you receive</p>
                </div>
                <button className="st-save-btn st-save-btn--secondary" type="button" onClick={handleSaveNotifications} disabled={savingSection === 'notifications'}>
                  <FiSave /> {savingSection === 'notifications' ? 'Saving...' : 'Save Notifications'}
                </button>
              </div>
              <div className="st-notifications-list">
                {[
                  { key: 'emailUpdates', label: 'Account Updates', desc: 'Get important account and security updates' },
                  { key: 'jobAlerts', label: 'Job Match Alerts', desc: 'Get notified when new jobs match your profile' },
                  { key: 'interviewReminders', label: 'Interview Reminders', desc: 'Reminders for scheduled mock interviews' },
                  { key: 'roadmapMilestones', label: 'Roadmap Milestones', desc: 'Updates when you complete a roadmap stage' },
                  { key: 'deadlineAlerts', label: 'Application Deadlines', desc: 'Alerts before job or interview deadlines' },
                  { key: 'resumeFeedback', label: 'Resume Feedback', desc: 'Notify me when resume analysis is ready' },
                  { key: 'weeklyDigest', label: 'Weekly Progress Digest', desc: 'A weekly summary of your activity and progress' },
                ].map((item) => (
                  <div className="st-toggle-row" key={item.key}>
                    <div>
                      <strong>{item.label}</strong>
                      <span>{item.desc}</span>
                    </div>
                    <label className="st-toggle">
                      <input type="checkbox" checked={notifications[item.key]} onChange={() => toggleNotification(item.key)} />
                      <span className="st-toggle-slider" />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
