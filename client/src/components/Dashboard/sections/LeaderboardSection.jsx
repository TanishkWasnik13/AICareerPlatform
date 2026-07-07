import React, { useState, useEffect } from 'react';
import { FiTrendingUp, FiStar, FiAward, FiChevronUp, FiChevronDown, FiMinus } from 'react-icons/fi';
import { HiOutlineTrophy } from 'react-icons/hi2';
import api from '../../../utils/api';
import './LeaderboardSection.css';

const tabs = ['Global', 'Weekly'];

export default function LeaderboardSection() {
  const [activeTab, setActiveTab] = useState('Global');
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [userStats, setUserStats] = useState({ rank: 0, totalUsers: 1, percentile: 'Top 100%', pointsToNext: 0, weeklyGain: '0' });
  const [weeklyLeaders, setWeeklyLeaders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/leaderboard').then(res => {
      const d = res.data?.data || res.data || {};
      setLeaderboardData(d.leaderboard || []);
      setUserStats({
        rank: d.currentUser?.rank || 0,
        totalUsers: d.currentUser?.totalUsers || 1,
        percentile: `Top ${100 - (d.currentUser?.percentile || 0)}%`,
        pointsToNext: d.currentUser?.points || 0,
        weeklyGain: `+${d.currentUser?.streak || 0}`,
      });
      setWeeklyLeaders(d.weeklyLeaders || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const activeEntries = activeTab === 'Weekly' ? weeklyLeaders : leaderboardData;
  const podiumEntries = [activeEntries[1], activeEntries[0], activeEntries[2]];
  const tableEntries = activeEntries.length > 3 ? activeEntries.slice(3) : activeEntries;

  const getRankChange = (rank, prev) => {
    if (rank < prev) return <span className="lb-rank-up"><FiChevronUp /> {prev - rank}</span>;
    if (rank > prev) return <span className="lb-rank-down"><FiChevronDown /> {rank - prev}</span>;
    return <span className="lb-rank-same"><FiMinus /></span>;
  };

  const getMedalClass = (rank) => {
    if (rank === 1) return 'gold';
    if (rank === 2) return 'silver';
    if (rank === 3) return 'bronze';
    return '';
  };

  const getInitials = (name = '') => {
    const trimmed = String(name).trim();
    if (!trimmed) return '--';
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    }
    return trimmed.slice(0, 2).toUpperCase();
  };

  const isAvatarUrl = (avatar) => {
    if (!avatar || typeof avatar !== 'string') return false;
    const value = avatar.trim();
    return /^https?:\/\//i.test(value) || /^data:image\//i.test(value);
  };

  const renderAvatar = (user, className) => {
    const avatar = user?.avatar;
    const name = user?.name || '';

    if (isAvatarUrl(avatar)) {
      return <img src={avatar} alt={name || 'User avatar'} className={className} loading="lazy" />;
    }

    return getInitials(name);
  };

  return (
    <div className="lb-section">
      {/* Header */}
      <div className="lb-header">
        <div className="lb-header-left">
          <div className="lb-header-icon"><HiOutlineTrophy /></div>
          <div>
            <h2>Leaderboard</h2>
            <p>Compete with peers and climb the ranks</p>
          </div>
        </div>
        <div className="lb-tabs">
          {tabs.map((t) => (
            <button key={t} className={`lb-tab-btn ${activeTab === t ? 'active' : ''}`} onClick={() => setActiveTab(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Your Position */}
      <div className="lb-your-position">
        <div className="lb-your-rank">
          <span className="lb-your-rank-num">#{userStats.rank}</span>
          <span className="lb-your-rank-total">of {userStats.totalUsers.toLocaleString()}</span>
        </div>
        <div className="lb-your-stats">
          <div className="lb-your-stat">
            <strong>{userStats.percentile}</strong>
            <span>Percentile</span>
          </div>
          <div className="lb-your-stat">
            <strong>{userStats.pointsToNext}</strong>
            <span>Points to #5</span>
          </div>
          <div className="lb-your-stat">
            <strong className="positive">{userStats.weeklyGain}</strong>
            <span>This Week</span>
          </div>
        </div>
      </div>

      <div className="lb-layout">
        {/* Leaderboard Table */}
        <div className="lb-table-wrap">
          {/* Top 3 Podium */}
          {activeEntries.length > 0 && (
          <div className="lb-podium">
            {podiumEntries.map((user, i) => {
              const podiumOrder = [2, 1, 3];
              const rankNumber = podiumOrder[i];
              const scoreValue = user?.points || user?.weeklyPoints || user?.score || 0;
              return (
                <div className={`lb-podium-item rank-${rankNumber} ${user ? '' : 'empty'}`} key={rankNumber}>
                  <div className="lb-podium-avatar" style={{ borderColor: rankNumber === 1 ? '#ffd700' : rankNumber === 2 ? '#c0c0c0' : '#cd7f32' }}>
                    {user ? renderAvatar(user, 'lb-podium-avatar-img') : '--'}
                  </div>
                  <span className="lb-podium-name">{user ? user.name : 'No user yet'}</span>
                  <span className="lb-podium-score">{user ? `${scoreValue.toLocaleString()} pts` : '—'}</span>
                  <div className={`lb-podium-medal ${getMedalClass(rankNumber)}`}>
                    {rankNumber === 1 ? '🥇' : rankNumber === 2 ? '🥈' : '🥉'}
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {activeEntries.length > 0 && activeEntries.length < 3 && (
            <p style={{ color: '#94a3b8', textAlign: 'center', marginBottom: '12px' }}>
              Not enough same-sector users for a full top 3 yet. Showing all available ranks below.
            </p>
          )}

          {/* Table */}
          <div className="lb-table">
            <div className="lb-table-head">
              <span>Rank</span>
              <span>User</span>
              <span>Score</span>
              <span>Streak</span>
              <span>Badges</span>
            </div>
            {tableEntries.map((user) => (
              <div className={`lb-table-row ${user.isCurrentUser ? 'is-user' : ''}`} key={user.rank}>
                <span className="lb-rank-cell">
                  <strong>#{user.rank}</strong>
                </span>
                <span className="lb-user-cell">
                  <div className="lb-user-avatar">{renderAvatar(user, 'lb-user-avatar-img')}</div>
                  <strong>{user.name}</strong>
                </span>
                <span className="lb-score-cell">{(user.points || user.weeklyPoints || user.score || 0).toLocaleString()}</span>
                <span className="lb-streak-cell">🔥 {user.streak || 0}</span>
                <span className="lb-badges-cell"><FiAward /> {user.badges || 0}</span>
              </div>
            ))}
            {activeEntries.length === 0 && (
              <p style={{ color: '#94a3b8', textAlign: 'center', padding: '2rem' }}>No leaderboard data yet. Start earning points!</p>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="lb-sidebar">
          <div className="lb-sidebar-card">
            <h3><FiTrendingUp /> How to Earn Points</h3>
            <div className="lb-points-rules">
              <div className="lb-rule"><span className="lb-rule-pts">+50</span> Complete a mock interview</div>
              <div className="lb-rule"><span className="lb-rule-pts">+30</span> Analyze your resume</div>
              <div className="lb-rule"><span className="lb-rule-pts">+20</span> Complete a roadmap milestone</div>
              <div className="lb-rule"><span className="lb-rule-pts">+10</span> Daily login streak</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
