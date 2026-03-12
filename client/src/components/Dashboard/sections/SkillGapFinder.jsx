import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BsLightningCharge,
  BsCheckCircleFill,
  BsExclamationTriangleFill,
  BsXCircleFill,
  BsArrowRight,
  BsStars,
  BsSearch,
  BsBookmark,
  BsTrophy,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './SkillGapFinder.css';

const rolePresets = [
  { id: 'fullstack', title: 'Full Stack Developer', icon: '🖥️' },
  { id: 'frontend', title: 'Frontend Engineer', icon: '🎨' },
  { id: 'backend', title: 'Backend Engineer', icon: '⚙️' },
  { id: 'datascience', title: 'Data Scientist', icon: '📊' },
  { id: 'devops', title: 'DevOps Engineer', icon: '🚀' },
  { id: 'mobile', title: 'Mobile Developer', icon: '📱' },
];

const SkillGapFinder = () => {
  const [selectedRole, setSelectedRole] = useState(null);
  const [analyzed, setAnalyzed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expandedCat, setExpandedCat] = useState(0);
  const [skillAnalysis, setSkillAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [customRole, setCustomRole] = useState('');

  const handleAnalyze = async () => {
    setLoading(true);
    setError('');
    try {
      const body = selectedRole ? { role: selectedRole } : { customRole: customRole.trim() };
      const res = await api.post('/skillgap/analyze', body);
      setSkillAnalysis(res.analysis);
      setAnalyzed(true);
    } catch (err) {
      setError(err.message || 'Failed to analyze skills');
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status) => {
    if (status === 'strong') return <BsCheckCircleFill className="sgf-status-icon strong" />;
    if (status === 'gap') return <BsExclamationTriangleFill className="sgf-status-icon gap" />;
    return <BsXCircleFill className="sgf-status-icon critical" />;
  };

  const getBarColor = (status) => {
    if (status === 'strong') return '#00e09e';
    if (status === 'gap') return '#ffd166';
    return '#ff5252';
  };

  return (
    <div className="sgf-section">
      <div className="sgf-header">
        <div className="sgf-header-left">
          <div className="sgf-header-icon"><BsLightningCharge /></div>
          <div>
            <h2>Skill Gap Finder</h2>
            <p>Identify and close the gap between your skills and dream role</p>
          </div>
        </div>
      </div>

      {!analyzed ? (
        <motion.div className="sgf-setup" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h3>What role are you targeting?</h3>
          <div className="sgf-roles-grid">
            {rolePresets.map((role) => (
              <motion.div
                key={role.id}
                className={`sgf-role-card ${selectedRole === role.id ? 'selected' : ''}`}
                onClick={() => setSelectedRole(role.id)}
                whileHover={{ y: -3 }}
              >
                <span className="sgf-role-emoji">{role.icon}</span>
                <span className="sgf-role-title">{role.title}</span>
                {selectedRole === role.id && <BsCheckCircleFill className="sgf-role-check" />}
              </motion.div>
            ))}
          </div>

          <div className="sgf-custom-role">
            <BsSearch className="sgf-search-icon" />
            <input type="text" placeholder="Or type a custom role..." value={customRole} onChange={(e) => { setCustomRole(e.target.value); if (e.target.value) setSelectedRole(null); }} />
          </div>

          {(selectedRole || customRole.trim()) && (
            <motion.button className="sgf-analyze-btn" onClick={handleAnalyze} disabled={loading} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {loading ? <><div className="sgf-spinner" /> Analyzing Skills...</> : <><BsStars /> Find Skill Gaps</>}
            </motion.button>
          )}
          {error && <p style={{ color: '#ff5252', textAlign: 'center', marginTop: '0.8rem' }}>{error}</p>}
        </motion.div>
      ) : (
        <motion.div className="sgf-results" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Match Score */}
          <div className="sgf-match-card">
            <div className="sgf-match-left">
              <h3>Role Match Score</h3>
              <p>Your current skill alignment with <strong>{skillAnalysis.role}</strong></p>
            </div>
            <div className="sgf-match-score">
              <svg viewBox="0 0 120 120" className="sgf-match-ring">
                <circle className="sgf-ring-bg" cx="60" cy="60" r="52" />
                <motion.circle
                  className="sgf-ring-fill"
                  cx="60" cy="60" r="52"
                  strokeDasharray={2 * Math.PI * 52}
                  initial={{ strokeDashoffset: 2 * Math.PI * 52 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - skillAnalysis.matchScore / 100) }}
                  transition={{ duration: 1.5, ease: 'easeOut' }}
                />
              </svg>
              <span className="sgf-match-num">{skillAnalysis.matchScore}%</span>
            </div>
            <div className="sgf-match-summary">
              <div className="sgf-match-stat">
                <BsCheckCircleFill style={{ color: '#00e09e' }} />
                <span>{skillAnalysis.categories.reduce((a, c) => a + c.skills.filter(s => s.status === 'strong').length, 0)} Strong</span>
              </div>
              <div className="sgf-match-stat">
                <BsExclamationTriangleFill style={{ color: '#ffd166' }} />
                <span>{skillAnalysis.categories.reduce((a, c) => a + c.skills.filter(s => s.status === 'gap').length, 0)} Gaps</span>
              </div>
              <div className="sgf-match-stat">
                <BsXCircleFill style={{ color: '#ff5252' }} />
                <span>{skillAnalysis.categories.reduce((a, c) => a + c.skills.filter(s => s.status === 'critical').length, 0)} Critical</span>
              </div>
            </div>
          </div>

          {/* Skill Categories */}
          <div className="sgf-categories">
            {skillAnalysis.categories.map((cat, ci) => (
              <motion.div
                key={ci}
                className={`sgf-cat-card ${expandedCat === ci ? 'expanded' : ''}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: ci * 0.1 }}
              >
                <div className="sgf-cat-header" onClick={() => setExpandedCat(expandedCat === ci ? -1 : ci)}>
                  <h4>{cat.name}</h4>
                  <div className="sgf-cat-summary">
                    <span className="sgf-cat-strong">{cat.skills.filter(s => s.status === 'strong').length} ✓</span>
                    <span className="sgf-cat-gap">{cat.skills.filter(s => s.status !== 'strong').length} gaps</span>
                    <BsArrowRight className={`sgf-cat-arrow ${expandedCat === ci ? 'open' : ''}`} />
                  </div>
                </div>
                {expandedCat === ci && (
                  <motion.div
                    className="sgf-cat-skills"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    transition={{ duration: 0.3 }}
                  >
                    {cat.skills.map((skill, si) => (
                      <div key={si} className="sgf-skill-row">
                        <div className="sgf-skill-left">
                          {getStatusIcon(skill.status)}
                          <span className="sgf-skill-name">{skill.name}</span>
                        </div>
                        <div className="sgf-skill-bars">
                          <div className="sgf-skill-bar-wrap">
                            <span className="sgf-bar-label">You: {skill.level}%</span>
                            <div className="sgf-skill-bar">
                              <motion.div
                                className="sgf-skill-bar-fill"
                                style={{ background: getBarColor(skill.status) }}
                                initial={{ width: 0 }}
                                animate={{ width: `${skill.level}%` }}
                                transition={{ delay: 0.2 + si * 0.1, duration: 0.6 }}
                              />
                            </div>
                          </div>
                          <div className="sgf-skill-bar-wrap required">
                            <span className="sgf-bar-label">Required: {skill.required}%</span>
                            <div className="sgf-skill-bar">
                              <div className="sgf-skill-bar-fill required-fill" style={{ width: `${skill.required}%` }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                )}
              </motion.div>
            ))}
          </div>

          {/* Recommendations */}
          <div className="sgf-recs">
            <h3><BsBookmark /> Learning Recommendations</h3>
            <div className="sgf-recs-grid">
              {skillAnalysis.recommendations.map((rec, i) => (
                <motion.div
                  key={i}
                  className="sgf-rec-card"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + i * 0.05 }}
                >
                  <div className={`sgf-rec-priority sgf-rec-priority--${rec.priority}`}>
                    {rec.priority === 'high' ? <BsTrophy /> : <BsBookmark />}
                    {rec.priority}
                  </div>
                  <h4>{rec.skill}</h4>
                  <p>{rec.resource}</p>
                  <span className="sgf-rec-time">⏱ {rec.time}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default SkillGapFinder;
