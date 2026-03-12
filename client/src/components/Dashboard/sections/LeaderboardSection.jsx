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
      const d = res.data;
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
          {leaderboardData.length >= 3 && (
          <div className="lb-podium">
            {[leaderboardData[1], leaderboardData[0], leaderboardData[2]].map((user, i) => {
              const podiumOrder = [2, 1, 3];
              return (
                <div className={`lb-podium-item rank-${podiumOrder[i]}`} key={user.rank}>
                  <div className="lb-podium-avatar" style={{ borderColor: podiumOrder[i] === 1 ? '#ffd700' : podiumOrder[i] === 2 ? '#c0c0c0' : '#cd7f32' }}>
                    {user.avatar || (user.name || '').slice(0, 2).toUpperCase()}
                  </div>
                  <span className="lb-podium-name">{user.name}</span>
                  <span className="lb-podium-score">{(user.points || user.score || 0).toLocaleString()} pts</span>
                  <div className={`lb-podium-medal ${getMedalClass(podiumOrder[i])}`}>
                    {podiumOrder[i] === 1 ? '🥇' : podiumOrder[i] === 2 ? '🥈' : '🥉'}
                  </div>
                </div>
              );
            })}
          </div>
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
            {leaderboardData.slice(3).map((user) => (
              <div className={`lb-table-row ${user.isCurrentUser ? 'is-user' : ''}`} key={user.rank}>
                <span className="lb-rank-cell">
                  <strong>#{user.rank}</strong>
                </span>
                <span className="lb-user-cell">
                  <div className="lb-user-avatar">{user.avatar || (user.name || '').slice(0, 2).toUpperCase()}</div>
                  <strong>{user.name}</strong>
                </span>
                <span className="lb-score-cell">{(user.points || user.score || 0).toLocaleString()}</span>
                <span className="lb-streak-cell">🔥 {user.streak || 0}</span>
                <span className="lb-badges-cell"><FiAward /> {user.badges || 0}</span>
              </div>
            ))}
            {leaderboardData.length === 0 && (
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
