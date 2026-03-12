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

const getTypeIcon = (type) => {
  if (type === 'course') return <BsBookHalf />;
  if (type === 'project') return <BsCodeSlash />;
  return <BsTrophy />;
};

const CareerRoadmap = () => {
  const [selectedPhase, setSelectedPhase] = useState(2);
  const [roadmapData, setRoadmapData] = useState([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRoadmap();
  }, []);

  const loadRoadmap = async () => {
    try {
      const res = await api.get('/roadmap');
      const rm = res.roadmap;
      setRoadmapData(rm.phases || []);
      setOverallProgress(rm.overallProgress || 0);
      // Select first in-progress phase
      const inProgressIdx = (rm.phases || []).findIndex(p => p.status === 'in-progress');
      if (inProgressIdx >= 0) setSelectedPhase(inProgressIdx);
    } catch (err) {
      console.error('Failed to load roadmap:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleMilestone = async (phaseIdx, milestoneIdx) => {
    try {
      const res = await api.put('/roadmap/milestone', { phaseIndex: phaseIdx, milestoneIndex: milestoneIdx });
      setRoadmapData(res.roadmap.phases || []);
      setOverallProgress(res.roadmap.overallProgress || 0);
    } catch (err) {
      console.error('Failed to toggle milestone:', err);
    }
  };

  const totalMilestones = roadmapData.reduce((a, p) => a + (p.milestones || []).length, 0);
  const completedMilestones = roadmapData.reduce((a, p) => a + (p.milestones || []).filter(m => m.done).length, 0);

  if (loading) return <div className="cr-section" style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><div className="sgf-spinner" /></div>;

  const currentPhase = roadmapData[selectedPhase];

  if (!currentPhase) return <div className="cr-section" style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}><p style={{ color: '#94a3b8' }}>No roadmap data available</p></div>;

  return (
    <div className="cr-section">
      <div className="cr-header">
        <div className="cr-header-left">
          <div className="cr-header-icon"><BsMap /></div>
          <div>
            <h2>Career Roadmap</h2>
            <p>Your personalized path to Full Stack Developer</p>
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
                    <div className="cr-phase-progress-fill" style={{ width: `${(phase.milestones.filter(m => m.done).length / phase.milestones.length) * 100}%`, background: phase.color }} />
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
              <p><strong>AI Tip:</strong> Focus on completing the REST API Design milestone next. It builds directly on your MongoDB knowledge.</p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default CareerRoadmap;
