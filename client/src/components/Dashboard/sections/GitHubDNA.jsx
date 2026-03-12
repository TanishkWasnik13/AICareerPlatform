import React, { useState } from 'react';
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
} from 'react-icons/bs';
import api from '../../../utils/api';
import './GitHubDNA.css';

const GitHubDNA = () => {
  const [connected, setConnected] = useState(false);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  const handleConnect = async () => {
    if (!username.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/github/analyze', { username: username.trim() });
      setProfile(res.github);
      setConnected(true);
    } catch (err) {
      setError(err.message || 'Failed to analyze GitHub profile');
    } finally {
      setLoading(false);
    }
  };

  const getLevelColor = (level) => {
    const colors = ['rgba(124,108,240,0.04)', 'rgba(124,108,240,0.15)', 'rgba(124,108,240,0.3)', 'rgba(124,108,240,0.5)', '#7c6cf0'];
    return colors[level] || colors[0];
  };

  return (
    <div className="gh-section">
      <div className="gh-header">
        <div className="gh-header-left">
          <div className="gh-header-icon"><BsGithub /></div>
          <div>
            <h2>GitHub DNA</h2>
            <p>Analyze your GitHub profile and coding patterns</p>
          </div>
        </div>
      </div>

      {!connected ? (
        <motion.div className="gh-connect" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="gh-connect-card">
            <BsGithub className="gh-connect-icon" />
            <h3>Connect Your GitHub</h3>
            <p>Enter your GitHub username to analyze your coding DNA</p>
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
              {loading ? <><div className="gh-spinner" /> Analyzing...</> : <><BsLink45Deg /> Analyze Profile</>}
            </button>
            {error && <p style={{ color: '#ff5252', marginTop: '0.8rem', fontSize: '0.9rem' }}>{error}</p>}
          </div>
        </motion.div>
      ) : (
        <motion.div className="gh-results" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Profile Card */}
          <div className="gh-profile-card">
            <div className="gh-avatar">
              <BsGithub />
            </div>
            <div className="gh-profile-info">
              <h3>{profile.name} <span>@{profile.username}</span></h3>
              <p>{profile.bio}</p>
            </div>
            <div className="gh-profile-stats">
              <div className="gh-stat"><BsFolder /><strong>{profile.repos}</strong><span>Repos</span></div>
              <div className="gh-stat"><BsPeople /><strong>{profile.followers}</strong><span>Followers</span></div>
              <div className="gh-stat"><BsGraphUp /><strong>{profile.contributions}</strong><span>Contributions</span></div>
              <div className="gh-stat"><BsCalendar3 /><strong>{profile.streak}</strong><span>Day Streak</span></div>
            </div>
          </div>

          {/* Contribution Grid */}
          <div className="gh-contrib-card">
            <h3>{profile.contributions} contributions in the last year</h3>
            <div className="gh-grid-wrap">
              <div className="gh-contrib-grid">
                {profile.contributionGrid.map((week, wi) => (
                  <div key={wi} className="gh-grid-col">
                    {week.map((level, di) => (
                      <div
                        key={di}
                        className="gh-grid-cell"
                        style={{ background: getLevelColor(level) }}
                        title={`${level} contributions`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="gh-grid-legend">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map(l => (
                <div key={l} className="gh-grid-cell" style={{ background: getLevelColor(l) }} />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="gh-two-col">
            {/* Top Languages */}
            <div className="gh-lang-card">
              <h3><BsCodeSlash /> Top Languages</h3>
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

            {/* AI Insights */}
            <div className="gh-insights-card">
              <h3><BsGraphUp /> AI Insights</h3>
              <div className="gh-insights-list">
                {profile.insights.map((insight, i) => (
                  <motion.div
                    key={i}
                    className="gh-insight"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 + i * 0.1 }}
                  >
                    <span className="gh-insight-num">{i + 1}</span>
                    <p>{insight}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>

          {/* Pinned Repos */}
          <div className="gh-repos-section">
            <h3>Pinned Repositories</h3>
            <div className="gh-repos-grid">
              {profile.pinnedRepos.map((repo, i) => (
                <motion.div
                  key={i}
                  className="gh-repo-card"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + i * 0.08 }}
                  whileHover={{ y: -4 }}
                >
                  <div className="gh-repo-top">
                    <BsFolder className="gh-repo-icon" />
                    <span className="gh-repo-name">{repo.name}</span>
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
