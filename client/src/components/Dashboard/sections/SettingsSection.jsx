import React, { useState, useEffect } from 'react';
import { FiUser, FiLock, FiBell, FiMoon, FiGlobe, FiShield, FiTrash2, FiSave, FiEye, FiEyeOff, FiCheck } from 'react-icons/fi';
import { HiOutlineCog6Tooth } from 'react-icons/hi2';
import api from '../../../utils/api';
import './SettingsSection.css';

const tabs = [
  { key: 'account', label: 'Account', icon: <FiUser /> },
  { key: 'security', label: 'Security', icon: <FiLock /> },
  { key: 'notifications', label: 'Notifications', icon: <FiBell /> },
  { key: 'appearance', label: 'Appearance', icon: <FiMoon /> },
  { key: 'privacy', label: 'Privacy', icon: <FiShield /> },
];

export default function SettingsSection() {
  const [activeTab, setActiveTab] = useState('account');
  const [saved, setSaved] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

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
    weeklyDigest: false,
    interviewReminders: true,
    communityMessages: true,
    marketingEmails: false,
  });

  const [appearance, setAppearance] = useState({
    theme: 'dark',
    fontSize: 'medium',
    animations: true,
    compactMode: false,
  });

  const [privacy, setPrivacy] = useState({
    profileVisibility: 'public',
    showEmail: false,
    showActivity: true,
    showLeaderboard: true,
    dataSharingAnalytics: true,
  });

  useEffect(() => {
    // Load profile data
    api.get('/profile').then(res => {
      const u = res.user;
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
    }).catch(() => {});

    // Load settings
    api.get('/settings').then(res => {
      const s = res.data;
      if (s.notifications) setNotifications(s.notifications);
      if (s.appearance) setAppearance(s.appearance);
      if (s.privacy) setPrivacy(s.privacy);
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setError('');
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
      await api.put('/settings', { notifications, appearance, privacy });

      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message || 'Failed to save settings');
    }
  };

  const handleChangePassword = async () => {
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    try {
      await api.put('/settings/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message || 'Failed to change password');
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;
    try {
      await api.delete('/settings/account');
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
        <button className={`st-save-btn ${saved ? 'saved' : ''}`} onClick={handleSave}>
          {saved ? <><FiCheck /> Saved!</> : <><FiSave /> Save Changes</>}
        </button>
      </div>

      {error && <div className="st-error">{error}</div>}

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
              <h3>Account Information</h3>
              <p className="st-panel-desc">Update your personal details</p>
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
                  <input type="email" value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} />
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
              <button className="st-save-btn" onClick={handleChangePassword} style={{ marginTop: '1rem' }}>
                <FiSave /> Update Password
              </button>
              <div className="st-security-options">
                <h4>Two-Factor Authentication</h4>
                <div className="st-toggle-row">
                  <div>
                    <strong>Enable 2FA</strong>
                    <span>Add an extra layer of security to your account</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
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
              <h3>Notification Preferences</h3>
              <p className="st-panel-desc">Choose what notifications you receive</p>
              <div className="st-notifications-list">
                {[
                  { key: 'emailUpdates', label: 'Email Updates', desc: 'Receive important account updates via email' },
                  { key: 'jobAlerts', label: 'Job Match Alerts', desc: 'Get notified when new jobs match your profile' },
                  { key: 'weeklyDigest', label: 'Weekly Digest', desc: 'Receive a weekly summary of your progress' },
                  { key: 'interviewReminders', label: 'Interview Reminders', desc: 'Reminders for scheduled mock interviews' },
                  { key: 'communityMessages', label: 'Community Messages', desc: 'Notifications from community members' },
                  { key: 'marketingEmails', label: 'Marketing Emails', desc: 'Promotional content and feature announcements' },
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

          {/* Appearance */}
          {activeTab === 'appearance' && (
            <div className="st-panel">
              <h3>Appearance</h3>
              <p className="st-panel-desc">Customize the look and feel</p>
              <div className="st-appearance-section">
                <h4>Theme</h4>
                <div className="st-theme-options">
                  {['dark', 'light', 'system'].map((t) => (
                    <button
                      key={t}
                      className={`st-theme-btn ${appearance.theme === t ? 'active' : ''}`}
                      onClick={() => setAppearance({ ...appearance, theme: t })}
                    >
                      <div className={`st-theme-preview ${t}`} />
                      <span>{t.charAt(0).toUpperCase() + t.slice(1)}</span>
                    </button>
                  ))}
                </div>
                <h4>Font Size</h4>
                <div className="st-font-options">
                  {['small', 'medium', 'large'].map((f) => (
                    <button
                      key={f}
                      className={`st-font-btn ${appearance.fontSize === f ? 'active' : ''}`}
                      onClick={() => setAppearance({ ...appearance, fontSize: f })}
                    >
                      {f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Animations</strong>
                    <span>Enable smooth transitions and animations</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={appearance.animations} onChange={() => setAppearance({ ...appearance, animations: !appearance.animations })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Compact Mode</strong>
                    <span>Reduce spacing for denser layout</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={appearance.compactMode} onChange={() => setAppearance({ ...appearance, compactMode: !appearance.compactMode })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Privacy */}
          {activeTab === 'privacy' && (
            <div className="st-panel">
              <h3>Privacy Settings</h3>
              <p className="st-panel-desc">Control your data and visibility</p>
              <div className="st-privacy-section">
                <h4>Profile Visibility</h4>
                <div className="st-radio-group">
                  {[
                    { val: 'public', label: 'Public', desc: 'Anyone can view your profile' },
                    { val: 'friends', label: 'Friends Only', desc: 'Only connections can see your profile' },
                    { val: 'private', label: 'Private', desc: 'Only you can see your profile' },
                  ].map((opt) => (
                    <label className={`st-radio-option ${privacy.profileVisibility === opt.val ? 'active' : ''}`} key={opt.val}>
                      <input type="radio" name="visibility" value={opt.val} checked={privacy.profileVisibility === opt.val} onChange={() => setPrivacy({ ...privacy, profileVisibility: opt.val })} />
                      <div>
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Show Email Address</strong>
                    <span>Display email on your public profile</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={privacy.showEmail} onChange={() => setPrivacy({ ...privacy, showEmail: !privacy.showEmail })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Show Activity Status</strong>
                    <span>Let others see when you're online</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={privacy.showActivity} onChange={() => setPrivacy({ ...privacy, showActivity: !privacy.showActivity })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Show on Leaderboard</strong>
                    <span>Appear in public leaderboard rankings</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={privacy.showLeaderboard} onChange={() => setPrivacy({ ...privacy, showLeaderboard: !privacy.showLeaderboard })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
                <div className="st-toggle-row">
                  <div>
                    <strong>Data Sharing for Analytics</strong>
                    <span>Help improve the platform with anonymized usage data</span>
                  </div>
                  <label className="st-toggle">
                    <input type="checkbox" checked={privacy.dataSharingAnalytics} onChange={() => setPrivacy({ ...privacy, dataSharingAnalytics: !privacy.dataSharingAnalytics })} />
                    <span className="st-toggle-slider" />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
