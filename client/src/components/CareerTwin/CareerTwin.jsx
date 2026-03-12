import React from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import {
  HiOutlineSparkles,
  HiOutlineTrendingUp,
  HiOutlineRefresh,
} from 'react-icons/hi';
import {
  BsPerson,
  BsCodeSlash,
  BsRocketTakeoff,
  BsTrophy,
} from 'react-icons/bs';
import './CareerTwin.css';

const timelineNodes = [
  {
    year: 'Present',
    title: 'Computer Science Student',
    salary: 'Building Skills',
    skills: ['Python', 'React', 'SQL', 'Git'],
    dotClass: 'current',
    icon: <BsPerson />,
  },
  {
    year: '2027',
    title: 'SDE-1 @ Product Company',
    salary: '₹8–12 LPA',
    skills: ['System Design', 'Docker', 'AWS', 'CI/CD'],
    dotClass: 'future active',
    icon: <BsCodeSlash />,
  },
  {
    year: '2029',
    title: 'SDE-2 / ML Engineer',
    salary: '₹18–25 LPA',
    skills: ['MLOps', 'Kubernetes', 'TensorFlow', 'Leadership'],
    dotClass: 'future',
    icon: <BsRocketTakeoff />,
  },
  {
    year: '2032',
    title: 'Tech Lead / Staff Engineer',
    salary: '₹40–60 LPA',
    skills: ['Architecture', 'Mentoring', 'Strategy', 'Innovation'],
    dotClass: 'future-extra',
    icon: <BsTrophy />,
  },
];

const CareerTwin = () => {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.15 });

  return (
    <section className="career-twin section" id="career-twin">
      <div className="career-twin-bg" />

      <div className="career-twin-content">
        <div className="career-twin-header">
          <motion.span
            className="section-label"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            AI Career Digital Twin
          </motion.span>
          <motion.h2
            className="section-title"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
          >
            See Your <span className="gradient-text">Future, Simulated</span>
          </motion.h2>
          <motion.p
            className="section-subtitle"
            style={{ textAlign: 'center' }}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
          >
            AI generates a visual career timeline with projected milestones, required skills,
            and salary trajectory — powered by real market data.
          </motion.p>
        </div>

        <div className="career-twin-layout" ref={ref}>
          {/* Left — Info Blocks */}
          <motion.div
            className="ct-info"
            initial={{ opacity: 0, x: -40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          >
            <div className="ct-info-block">
              <div className="ct-info-icon ct-info-icon--purple">
                <HiOutlineSparkles />
              </div>
              <div className="ct-info-text">
                <h4>AI-Predicted Milestones</h4>
                <p>
                  Based on your resume, GitHub activity, and learning pace, AI maps your
                  career trajectory with realistic timelines an salary projections.
                </p>
              </div>
            </div>

            <div className="ct-info-block">
              <div className="ct-info-icon ct-info-icon--teal">
                <HiOutlineTrendingUp />
              </div>
              <div className="ct-info-text">
                <h4>Clickable Skill Nodes</h4>
                <p>
                  Each milestone shows exactly what skills, projects, and certifications
                  you need. Click any node to see detailed learning resources.
                </p>
              </div>
            </div>

            <div className="ct-info-block">
              <div className="ct-info-icon ct-info-icon--pink">
                <HiOutlineRefresh />
              </div>
              <div className="ct-info-text">
                <h4>"What If?" Simulation</h4>
                <p>
                  Ask "What if I learn Rust instead of Go?" or "What if I switch to Data Science?"
                  — AI re-simulates your entire path in real-time.
                </p>
              </div>
            </div>

            <div className="ct-whatif-badge">
              💡 Try: "What if I learn Rust instead of Go?"
            </div>
          </motion.div>

          {/* Right — Timeline Visual */}
          <motion.div
            className="ct-visual"
            initial={{ opacity: 0, x: 40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2, ease: 'easeOut' }}
          >
            <div className="ct-timeline">
              {timelineNodes.map((node, i) => (
                <motion.div
                  key={i}
                  className="ct-timeline-node"
                  initial={{ opacity: 0, x: 30 }}
                  animate={inView ? { opacity: 1, x: 0 } : {}}
                  transition={{ delay: 0.3 + i * 0.15, duration: 0.5 }}
                >
                  <div className={`ct-node-dot ct-node-dot--${node.dotClass}`}>
                    {node.icon}
                  </div>
                  <div className="ct-node-content">
                    <div className="ct-node-year">{node.year}</div>
                    <div className="ct-node-title">{node.title}</div>
                    <div className="ct-node-salary">{node.salary}</div>
                    <div className="ct-node-skills">
                      {node.skills.map((s, j) => (
                        <span key={j} className="ct-skill-chip">{s}</span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default CareerTwin;
