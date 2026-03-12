import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiArrowRight } from 'react-icons/hi';
import { BsRocketTakeoff, BsStars } from 'react-icons/bs';
import { IoAnalytics } from 'react-icons/io5';
import { TypeAnimation } from 'react-type-animation';
import CountUp from 'react-countup';
import { useInView } from 'react-intersection-observer';
import './Hero.css';

const fadeUp = {
  hidden: { opacity: 0, y: 40 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.15, duration: 0.6, ease: [0.34, 1.56, 0.64, 1] },
  }),
};

const Hero = () => {
  const { ref: statsRef, inView: statsInView } = useInView({ triggerOnce: true, threshold: 0.3 });

  return (
    <section className="hero" id="home">
      {/* Background Effects */}
      <div className="hero-bg">
        <div className="hero-bg-orb hero-bg-orb--purple" />
        <div className="hero-bg-orb hero-bg-orb--teal" />
        <div className="hero-bg-orb hero-bg-orb--pink" />
        <div className="hero-grid-overlay" />
      </div>

      <div className="hero-content">
        {/* Left Column */}
        <div className="hero-left">
          <motion.div
            className="hero-badge"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={0}
          >
            <span className="hero-badge-dot" />
            AI-Powered Career Intelligence
          </motion.div>

          <motion.h1
            className="hero-title"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={1}
          >
            Your Career,{' '}
            <span className="line-break">
              <span className="highlight">
                <TypeAnimation
                  sequence={[
                    'Predicted.',
                    2000,
                    'Optimized.',
                    2000,
                    'Accelerated.',
                    2000,
                    'Transformed.',
                    2000,
                  ]}
                  wrapper="span"
                  speed={40}
                  repeat={Infinity}
                />
              </span>
            </span>
          </motion.h1>

          <motion.p
            className="hero-description"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={2}
          >
            The AI-powered career operating system that analyzes your skills, predicts your trajectory,
            and guides you from first resume to dream job — all in one platform.
          </motion.p>

          <motion.div
            className="hero-actions"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={3}
          >
            <Link to="/login" className="hero-btn-primary">
              <BsRocketTakeoff />
              Launch Your Career
              <HiArrowRight className="btn-icon" />
            </Link>
            <a href="#features" className="hero-btn-secondary">
              <BsStars />
              Explore Features
            </a>
          </motion.div>

          <motion.div
            className="hero-stats"
            ref={statsRef}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={4}
          >
            {/* <div className="hero-stat">
              <span className="hero-stat-number">
                {statsInView ? <CountUp end={50} duration={2.5} suffix="K+" /> : '0'}
              </span>
              <span className="hero-stat-label">Career Paths Mapped</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-number">
                {statsInView ? <CountUp end={95} duration={2.5} suffix="%" /> : '0'}
              </span>
              <span className="hero-stat-label">Success Rate</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-number">
                {statsInView ? <CountUp end={200} duration={2.5} suffix="+" /> : '0'}
              </span>
              <span className="hero-stat-label">Companies Covered</span>
            </div> */}
          </motion.div>
        </div>

        {/* Right Column — Dashboard Preview */}
        <motion.div
          className="hero-right"
          initial={{ opacity: 0, scale: 0.9, x: 40 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
        >
          <div className="hero-visual">
            {/* Floating Badge Top */}
            <div className="hero-floating-badge hero-floating-badge--top">
              <div className="floating-badge-icon floating-badge-icon--purple">
                <BsStars />
              </div>
              <div className="floating-badge-text">
                <span className="floating-badge-label">AI Score: 92</span>
                <span className="floating-badge-sub">Resume Optimized</span>
              </div>
            </div>

            {/* Dashboard Preview */}
            <div className="hero-dashboard-preview">
              <div className="preview-header">
                <div className="preview-dots">
                  <span className="preview-dot preview-dot--red" />
                  <span className="preview-dot preview-dot--yellow" />
                  <span className="preview-dot preview-dot--green" />
                </div>
                <span className="preview-title">career-dashboard.ai</span>
              </div>

              <div className="preview-body">
                {/* Career Health Score */}
                <div className="preview-score-card">
                  <div className="preview-score-circle">
                    <div className="preview-score-inner">86</div>
                  </div>
                  <div className="preview-score-info">
                    <h4>Career Health Score</h4>
                    <p>Top 15% among ML Engineer aspirants</p>
                  </div>
                </div>

                {/* Skill Bars */}
                <div className="preview-skills">
                  <div className="preview-skill">
                    <div className="preview-skill-header">
                      <span className="preview-skill-name">Python & ML</span>
                      <span className="preview-skill-pct">92%</span>
                    </div>
                    <div className="preview-skill-bar">
                      <motion.div
                        className="preview-skill-fill"
                        initial={{ width: 0 }}
                        animate={{ width: '92%' }}
                        transition={{ duration: 1.5, delay: 1, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                  <div className="preview-skill">
                    <div className="preview-skill-header">
                      <span className="preview-skill-name">System Design</span>
                      <span className="preview-skill-pct">78%</span>
                    </div>
                    <div className="preview-skill-bar">
                      <motion.div
                        className="preview-skill-fill preview-skill-fill--teal"
                        initial={{ width: 0 }}
                        animate={{ width: '78%' }}
                        transition={{ duration: 1.5, delay: 1.2, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                  <div className="preview-skill">
                    <div className="preview-skill-header">
                      <span className="preview-skill-name">Communication</span>
                      <span className="preview-skill-pct">65%</span>
                    </div>
                    <div className="preview-skill-bar">
                      <motion.div
                        className="preview-skill-fill preview-skill-fill--pink"
                        initial={{ width: 0 }}
                        animate={{ width: '65%' }}
                        transition={{ duration: 1.5, delay: 1.4, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Badge Bottom */}
            <div className="hero-floating-badge hero-floating-badge--bottom">
              <div className="floating-badge-icon floating-badge-icon--teal">
                <IoAnalytics />
              </div>
              <div className="floating-badge-text">
                <span className="floating-badge-label">+28% Growth</span>
                <span className="floating-badge-sub">This Month</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Hero;
