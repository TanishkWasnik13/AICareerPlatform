import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BsMap,
  BsCheckCircleFill,
  BsCircle,
  BsLockFill,
  BsPlayCircle,
  BsBookHalf,
  BsCodeSlash,
  BsTrophy,
  BsStars,
  BsArrowRight,
  BsCalendar3,
  BsClock,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './CareerRoadmap.css';

const normalizeMilestones = (milestones = []) => {
  if (!Array.isArray(milestones)) return [];
  return milestones
    .filter(Boolean)
    .map((milestone) => ({
      title: String(milestone?.title || 'Untitled milestone'),
      type: String(milestone?.type || 'course'),
      done: Boolean(milestone?.done),
    }));
};

const normalizePhase = (phase, index) => ({
  phase: phase?.phase || index + 1,
  title: String(phase?.title || `Phase ${index + 1}`),
  duration: String(phase?.duration || 'TBD'),
  status: phase?.status || 'locked',
  color: phase?.color || '#7c6cf0',
  milestones: normalizeMilestones(phase?.milestones),
});

const getTypeIcon = (type) => {
  if (type === 'course') return <BsBookHalf />;
  if (type === 'project') return <BsCodeSlash />;
  return <BsTrophy />;
};

const CareerRoadmap = () => {
  const [selectedPhase, setSelectedPhase] = useState(0);
  const [roadmapData, setRoadmapData] = useState([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [roadmapSource, setRoadmapSource] = useState('default');
  const [eligibility, setEligibility] = useState({ hasAnalyzedResume: false, hasProfileSkills: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadRoadmap();
  }, []);

  const loadRoadmap = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/roadmap');
      const rm = res?.roadmap || {};
      const phases = Array.isArray(rm.phases) ? rm.phases.map(normalizePhase) : [];
      if (phases.length === 0) {
        setError('No roadmap phases were returned from the server.');
      }
      setRoadmapData(phases);
      setOverallProgress(rm.overallProgress || 0);
      setTargetRole(rm.targetRole || 'Full Stack Developer');
      setRoadmapSource(res?.source || rm?.generationSource || 'default');
      setEligibility(res?.eligibility || { hasAnalyzedResume: false, hasProfileSkills: false });
      // Select first in-progress phase, then first phase
      const inProgressIdx = phases.findIndex((p) => p.status === 'in-progress');
      if (inProgressIdx >= 0) {
        setSelectedPhase(inProgressIdx);
      } else if (phases.length > 0) {
        setSelectedPhase(0);
      }
    } catch (err) {
      console.error('Failed to load roadmap:', err);
      setError(err.message || 'Failed to load your career roadmap. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMilestone = async (phaseIdx, milestoneIdx) => {
    try {
      const res = await api.put('/roadmap/milestone', { phaseIndex: phaseIdx, milestoneIndex: milestoneIdx });
      const phases = Array.isArray(res?.roadmap?.phases) ? res.roadmap.phases.map(normalizePhase) : [];
      setRoadmapData(phases);
      setOverallProgress(res.roadmap.overallProgress || 0);
    } catch (err) {
      console.error('Failed to toggle milestone:', err);
    }
  };

  useEffect(() => {
    if (!roadmapData.length) return;
    if (selectedPhase < 0 || selectedPhase >= roadmapData.length) {
      setSelectedPhase(0);
    }
  }, [roadmapData, selectedPhase]);

  const completedMilestones = roadmapData.reduce((a, p) => a + (p.milestones || []).filter(m => m.done).length, 0);

  if (loading) return (
    <div className="cr-section" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4rem', gap: '1rem' }}>
      <div className="sgf-spinner" />
      <p style={{ color: '#94a3b8', margin: 0 }}>Loading your career roadmap...</p>
    </div>
  );

  const currentPhase = roadmapData[selectedPhase >= 0 && selectedPhase < roadmapData.length ? selectedPhase : 0];

  if (error || !currentPhase) return (
    <div className="cr-section" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4rem', gap: '1.5rem', textAlign: 'center' }}>
      <BsMap style={{ fontSize: '2.5rem', color: '#7c6cf0', opacity: 0.5 }} />
      <div>
        <p style={{ color: '#e2e8f0', margin: '0 0 0.5rem', fontWeight: 600, fontSize: '1.1rem' }}>Roadmap Unavailable</p>
        <p style={{ color: '#94a3b8', margin: 0, maxWidth: 380, fontSize: '0.9rem' }}>
          {error || 'Your roadmap could not be loaded. Make sure the server is running and you are logged in.'}
        </p>
      </div>
      <button
        onClick={loadRoadmap}
        style={{ padding: '0.6rem 1.5rem', background: 'linear-gradient(135deg, #7c6cf0, #00d4cf)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: '0.95rem' }}
      >
        Retry
      </button>
    </div>
  );

  return (
    <div className="cr-section">
      <div className="cr-header">
        <div className="cr-header-left">
          <div className="cr-header-icon"><BsMap /></div>
          <div>
            <h2>Career Roadmap</h2>
            <p>Your personalized path to {targetRole}</p>
            <p className="cr-source-note">
              {roadmapSource === 'ai'
                ? 'AI-generated roadmap based on your analyzed resume and profile skills.'
                : 'Default roadmap is shown. Analyze a resume and add profile skills to unlock AI roadmap.'}
            </p>
          </div>
        </div>
        <div className="cr-overall">
          <div className="cr-overall-bar">
            <motion.div
              className="cr-overall-fill"
              initial={{ width: 0 }}
              animate={{ width: `${overallProgress}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
            />
          </div>
          <span className="cr-overall-pct">{overallProgress}% Complete</span>
        </div>
      </div>

      {/* Stats Row */}
      <div className="cr-stats-row">
        {[
          { icon: <BsCheckCircleFill />, label: 'Completed', value: completedMilestones, color: '#00e09e' },
          { icon: <BsPlayCircle />, label: 'In Progress', value: roadmapData.filter(p => p.status === 'in-progress').length, color: '#7c6cf0' },
          { icon: <BsCalendar3 />, label: 'Est. Completion', value: '8 weeks', color: '#ffd166' },
          { icon: <BsClock />, label: 'Time Invested', value: '120 hrs', color: '#00d4cf' },
        ].map((stat, i) => (
          <motion.div
            key={i}
            className="cr-stat-card"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
          >
            <div className="cr-stat-icon" style={{ color: stat.color }}>{stat.icon}</div>
            <div className="cr-stat-value">{stat.value}</div>
            <div className="cr-stat-label">{stat.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Timeline */}
      <div className="cr-timeline-container">
        <div className="cr-timeline">
          {roadmapData.map((phase, i) => (
            <motion.div
              key={i}
              className={`cr-phase ${phase.status} ${selectedPhase === i ? 'selected' : ''}`}
              onClick={() => phase.status !== 'locked' && setSelectedPhase(i)}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <div className="cr-phase-line" style={{ background: phase.color }}>
                <div className="cr-phase-dot" style={{ borderColor: phase.color, background: phase.status === 'completed' ? phase.color : 'var(--bg-primary)' }}>
                  {phase.status === 'completed' ? <BsCheckCircleFill /> : phase.status === 'locked' ? <BsLockFill /> : <BsPlayCircle />}
                </div>
              </div>
              <div className="cr-phase-content">
                <div className="cr-phase-badge" style={{ color: phase.color, borderColor: `${phase.color}40`, background: `${phase.color}10` }}>{phase.phase}</div>
                <h3>{phase.title}</h3>
                <span className="cr-phase-duration"><BsClock /> {phase.duration}</span>
                <div className="cr-phase-progress">
                  <div className="cr-phase-progress-bar">
                    <div
                      className="cr-phase-progress-fill"
                      style={{
                        width: `${phase.milestones.length ? (phase.milestones.filter(m => m.done).length / phase.milestones.length) * 100 : 0}%`,
                        background: phase.color,
                      }}
                    />
                  </div>
                  <span>{phase.milestones.filter(m => m.done).length}/{phase.milestones.length}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Phase Detail */}
        <motion.div
          className="cr-phase-detail"
          key={selectedPhase}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <div className="cr-detail-header" style={{ borderColor: roadmapData[selectedPhase].color }}>
            <h3>{roadmapData[selectedPhase].title}</h3>
            <span className={`cr-detail-status cr-detail-status--${roadmapData[selectedPhase].status}`}>
              {roadmapData[selectedPhase].status === 'completed' ? 'Completed' : roadmapData[selectedPhase].status === 'in-progress' ? 'In Progress' : 'Locked'}
            </span>
          </div>

          <div className="cr-milestones">
            {roadmapData[selectedPhase].milestones.map((m, mi) => (
              <motion.div
                key={mi}
                className={`cr-milestone ${m.done ? 'done' : ''}`}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: mi * 0.08 }}
                onClick={() => roadmapData[selectedPhase].status !== 'locked' && toggleMilestone(selectedPhase, mi)}
                style={{ cursor: roadmapData[selectedPhase].status !== 'locked' ? 'pointer' : 'default' }}
              >
                <div className="cr-milestone-check">
                  {m.done ? <BsCheckCircleFill style={{ color: '#00e09e' }} /> : <BsCircle style={{ color: '#64748b' }} />}
                </div>
                <div className="cr-milestone-info">
                  <span className="cr-milestone-title">{m.title}</span>
                  <span className="cr-milestone-type">
                    {getTypeIcon(m.type)} {m.type}
                  </span>
                </div>
                {!m.done && roadmapData[selectedPhase].status !== 'locked' && (
                  <button className="cr-milestone-start"><BsArrowRight /></button>
                )}
              </motion.div>
            ))}
          </div>

          {roadmapData[selectedPhase].status === 'in-progress' && (
            <div className="cr-ai-tip">
              <BsStars className="cr-ai-tip-icon" />
              <p>
                <strong>AI Tip:</strong>{' '}
                {roadmapSource === 'ai' && eligibility.hasAnalyzedResume && eligibility.hasProfileSkills
                  ? 'This plan is personalized from your profile. Complete one milestone from the current phase before moving ahead.'
                  : 'Analyze your resume and add your skills in profile to get a fully personalized AI roadmap.'}
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default CareerRoadmap;
