import React from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { BsUpload, BsCpu, BsMap, BsRocketTakeoff } from 'react-icons/bs';
import './HowItWorks.css';

const steps = [
  {
    icon: <BsUpload />,
    title: 'Upload & Connect',
    desc: 'Upload your resume, link your GitHub, and connect your LinkedIn in one click.',
  },
  {
    icon: <BsCpu />,
    title: 'AI Analyzes',
    desc: 'Our AI engine scans your profile against thousands of job postings and career paths.',
  },
  {
    icon: <BsMap />,
    title: 'Get Your Roadmap',
    desc: 'Receive a personalized, adaptive career roadmap with weekly goals and milestones.',
  },
  {
    icon: <BsRocketTakeoff />,
    title: 'Land Your Dream Job',
    desc: 'Practice with AI interviews, optimize your resume, and apply with confidence.',
  },
];

const HowItWorks = () => {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.2 });

  return (
    <section className="how-it-works section" id="how-it-works">
      <div className="how-it-works-header">
        <motion.span
          className="section-label"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          How It Works
        </motion.span>
        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
        >
          From Zero to <span className="gradient-text">Dream Job</span> in 4 Steps
        </motion.h2>
      </div>

      <div className="hiw-steps" ref={ref}>
        {steps.map((step, i) => (
          <motion.div
            key={i}
            className="hiw-step"
            initial={{ opacity: 0, y: 30 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: i * 0.15, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
          >
            <div className="hiw-step-number">{step.icon}</div>
            <h3 className="hiw-step-title">{step.title}</h3>
            <p className="hiw-step-desc">{step.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default HowItWorks;
