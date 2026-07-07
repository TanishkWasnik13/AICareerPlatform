import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  BsGithub,
  BsLink45Deg,
  BsStarFill,
  BsCodeSlash,
  BsGraphUp,
  BsCalendar3,
  BsPeople,
  BsFolder,
  BsArrowUpRight,
  BsSearch,
  BsLightningCharge,
  BsUnlock,
  BsArrowCounterclockwise,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './GitHubDNA.css';

const GitHubDNA = () => {
  const [me, setMe] = useState(null);
  const [connected, setConnected] = useState(false);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => setMe(res.user || null))
      .catch(() => setMe(null));
  }, [connected]);

  const runAnalyze = useCallback(async (opts) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/github/analyze', opts);
      setProfile(res.github);
      setConnected(true);
    } catch (err) {
      setError(err.message || 'Failed to analyze GitHub profile');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleConnect = () => {
    if (!username.trim()) return;
    runAnalyze({ username: username.trim() });
  };

  const handleLoadLinked = () => {
    if (!me?.githubUsername) return;
    setUsername(me.githubUsername);
    runAnalyze({ useLinkedAccount: true });
  };

  const getLevelColor = (level) => {
    const colors = [
      'rgba(124,108,240,0.04)',
      'rgba(124,108,240,0.15)',
      'rgba(124,108,240,0.3)',
      'rgba(124,108,240,0.5)',
      '#7c6cf0',
    ];
    return colors[level] || colors[0];
  };

  const resetView = () => {
    setConnected(false);
    setProfile(null);
    setUsername(me?.githubUsername || '');
    setError('');
  };

  return (
    <div className="gh-section">
      <div className="gh-header">
        <div className="gh-header-left">
          <div className="gh-header-icon"><BsGithub /></div>
          <div>
            <h2>GitHub DNA</h2>
            <p>Real contribution calendar, streaks, and repo DNA — powered by GitHub’s API</p>
          </div>
        </div>
      </div>

      {!connected ? (
        <motion.div className="gh-connect" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="gh-connect-card">
            <BsGithub className="gh-connect-icon" />
            <h3>Analyze a GitHub profile</h3>
            <p>
              <strong>Public data</strong> is available for any username.{' '}
              <strong>Your contribution graph</strong> unlocks when you sign in with GitHub (we store a token securely) or when the server has a <code className="gh-code">GITHUB_TOKEN</code>.
            </p>
            {me?.githubUsername && (
              <button
                type="button"
                className="gh-link-github-btn"
                onClick={handleLoadLinked}
                disabled={loading}
              >
                <BsLightningCharge /> Load @{me.githubUsername} (linked account)
              </button>
            )}
            <div className="gh-connect-input-wrap">
              <BsSearch className="gh-input-icon" />
              <input
                type="text"
                placeholder="GitHub username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConnect()}
              />
            </div>
            <button className="gh-connect-btn" onClick={handleConnect} disabled={loading || !username.trim()}>
              {loading ? <><div className="gh-spinner" /> Analyzing...</> : <><BsLink45Deg /> Analyze profile</>}
            </button>
            {error && <p className="gh-error">{error}</p>}
            {/* <p className="gh-footnote">
              We never show private emails. Private repos appear only if you add <code className="gh-code">repo</code> to{' '}
              <code className="gh-code">GITHUB_OAUTH_SCOPES</code> in <code className="gh-code">server/.env</code> (optional).
            </p> */}
          </div>
        </motion.div>
      ) : (
        <motion.div className="gh-results" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <button type="button" className="gh-reset-btn" onClick={resetView}>
            <BsArrowCounterclockwise /> Analyze another username
          </button>

          {/* Profile Card */}
          <div className="gh-profile-card">
            {profile?.avatar ? (
              <img src={profile.avatar} alt="" className="gh-avatar gh-avatar-img" />
            ) : (
              <div className="gh-avatar">
                <BsGithub />
              </div>
            )}
            <div className="gh-profile-info">
              <h3>{profile.name} <span>@{profile.username}</span></h3>
              <p>{profile.bio || '—'}</p>
              <a href={profile.profileUrl} target="_blank" rel="noreferrer" className="gh-profile-open">
                Open on GitHub <BsArrowUpRight />
              </a>
            </div>
            <div className="gh-profile-stats gh-profile-stats-wide">
              <div className="gh-stat"><BsFolder /><strong>{profile.repos}</strong><span>Public (profile)</span></div>
              <div className="gh-stat"><BsFolder /><strong>{profile.visibleRepoCount}</strong><span>Repos loaded</span></div>
              {profile.privateRepoCount > 0 && (
                <div className="gh-stat"><BsUnlock /><strong>{profile.privateRepoCount}</strong><span>Private</span></div>
              )}
              <div className="gh-stat"><BsPeople /><strong>{profile.followers}</strong><span>Followers</span></div>
              <div className="gh-stat"><BsGraphUp /><strong>{profile.totalContributions}</strong><span>Contribs (yr)</span></div>
              <div className="gh-stat"><BsCalendar3 /><strong>{profile.streak}</strong><span>Current streak</span></div>
            </div>
          </div>

          <div className="gh-metrics-row">
            <div className="gh-metric-chip"><span>Best streak</span><strong>{profile.maxStreak}d</strong></div>
            <div className="gh-metric-chip"><span>Active days</span><strong>{profile.activeDays}</strong></div>
            <div className="gh-metric-chip"><span>Commits (yr)</span><strong>{profile.totalCommits}</strong></div>
            <div className="gh-metric-chip"><span>PRs</span><strong>{profile.totalPullRequests}</strong></div>
            <div className="gh-metric-chip"><span>Issues</span><strong>{profile.totalIssues}</strong></div>
            <div className="gh-metric-chip" title="How the contribution calendar was loaded">
              <span>Calendar source</span>
              <strong>
                {profile.contributionDataFrom === 'oauth' && 'Your login'}
                {profile.contributionDataFrom === 'server_token' && 'Server PAT'}
                {profile.contributionDataFrom === 'none' && 'Unavailable'}
                {profile.contributionDataFrom === 'error' && 'Error'}
              </strong>
            </div>
          </div>

          {/* Contribution Grid */}
          <div className="gh-contrib-card">
            <h3>{profile.totalContributions} contributions in the last year (GitHub calendar)</h3>
            <div className="gh-grid-wrap">
              <div className="gh-contrib-grid">
                {profile.contributionGrid.map((week, wi) => (
                  <div key={wi} className="gh-grid-col">
                    {week.map((level, di) => (
                      <div
                        key={di}
                        className="gh-grid-cell"
                        style={{ background: getLevelColor(level) }}
                        title={`Level ${level}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="gh-grid-legend">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((l) => (
                <div key={l} className="gh-grid-cell" style={{ background: getLevelColor(l) }} />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="gh-two-col">
            <div className="gh-lang-card">
              <h3><BsCodeSlash /> Top languages (by repo size)</h3>
              <div className="gh-lang-bar-container">
                <div className="gh-lang-bar">
                  {profile.topLanguages.map((lang, i) => (
                    <div key={i} className="gh-lang-segment" style={{ width: `${lang.pct}%`, background: lang.color }} title={`${lang.name}: ${lang.pct}%`} />
                  ))}
                </div>
              </div>
              <div className="gh-lang-list">
                {profile.topLanguages.map((lang, i) => (
                  <div key={i} className="gh-lang-item">
                    <div className="gh-lang-dot" style={{ background: lang.color }} />
                    <span className="gh-lang-name">{lang.name}</span>
                    <span className="gh-lang-pct">{lang.pct}%</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="gh-insights-card">
              <h3><BsGraphUp /> Insights</h3>
              <div className="gh-insights-list">
                {profile.insights.map((insight, i) => (
                  <motion.div
                    key={i}
                    className="gh-insight"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 + i * 0.06 }}
                  >
                    <span className="gh-insight-num">{i + 1}</span>
                    <p>{insight}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>

          <div className="gh-repos-section">
            <h3>Top repositories</h3>
            <div className="gh-repos-grid">
              {profile.pinnedRepos.map((repo, i) => (
                <motion.div
                  key={i}
                  className="gh-repo-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => repo.url && window.open(repo.url, '_blank', 'noopener,noreferrer')}
                  onKeyDown={(e) => e.key === 'Enter' && repo.url && window.open(repo.url, '_blank', 'noopener,noreferrer')}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + i * 0.08 }}
                  whileHover={{ y: -4 }}
                >
                  <div className="gh-repo-top">
                    <BsFolder className="gh-repo-icon" />
                    <span className="gh-repo-name">{repo.name}</span>
                    {repo.private && <span className="gh-repo-private">Private</span>}
                    <BsArrowUpRight className="gh-repo-link" />
                  </div>
                  <p className="gh-repo-desc">{repo.desc}</p>
                  <div className="gh-repo-bottom">
                    <span className="gh-repo-lang">
                      <div className="gh-lang-dot" style={{ background: repo.langColor }} />
                      {repo.lang}
                    </span>
                    <span className="gh-repo-stars"><BsStarFill /> {repo.stars}</span>
                    <span className="gh-repo-forks">{repo.forks} forks</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default GitHubDNA;
