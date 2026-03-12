import React from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import CountUp from 'react-countup';
import {
  BsPeople,
  BsBriefcase,
  BsFileEarmarkText,
  BsCameraVideo,
} from 'react-icons/bs';
import './Stats.css';

const stats = [
  { icon: <BsPeople />, end: 50000, suffix: '+', label: 'Users Empowered' },
  { icon: <BsBriefcase />, end: 12000, suffix: '+', label: 'Jobs Matched' },
  { icon: <BsFileEarmarkText />, end: 85000, suffix: '+', label: 'Resumes Analyzed' },
  { icon: <BsCameraVideo />, end: 30000, suffix: '+', label: 'Mock Interviews' },
];

const Stats = () => {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.3 });

  return (
    <section className="stats-section" ref={ref}>
      <div className="stats-grid">
        {stats.map((stat, i) => (
          <motion.div
            key={i}
            className="stat-card"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={inView ? { opacity: 1, scale: 1 } : {}}
            transition={{ delay: i * 0.1, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
          >
            <div className="stat-icon">{stat.icon}</div>
            <div className="stat-number">
              {inView ? (
                <CountUp end={stat.end} duration={2.5} suffix={stat.suffix} separator="," />
              ) : (
                '0'
              )}
            </div>
            <div className="stat-label">{stat.label}</div>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default Stats;
