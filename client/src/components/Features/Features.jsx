import React from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import {
  HiOutlineDocumentText,
  HiOutlineLightningBolt,
  HiOutlineAcademicCap,
  HiOutlineChatAlt2,
} from 'react-icons/hi';
import {
  BsBriefcase,
  BsBarChartLine,
  BsCameraVideo,
  BsGithub,
} from 'react-icons/bs';
import './Features.css';

const features = [
  {
    icon: <HiOutlineDocumentText />,
    iconClass: 'purple',
    title: 'AI Resume Analyzer',
    desc: 'Upload your resume and get instant AI-powered analysis with side-by-side before/after comparison, ATS scoring, and one-click optimization.',
    tag: 'Core',
    tagClass: '',
  },
  {
    icon: <BsCameraVideo />,
    iconClass: 'teal',
    title: 'Mock Interview + Emotion AI',
    desc: 'AI-driven mock interviews with real-time emotion detection, body language analysis, voice confidence scoring, and detailed performance reports.',
    tag: '🔥 Hero Feature',
    tagClass: 'hot',
  },
  {
    icon: <BsGithub />,
    iconClass: 'pink',
    title: 'GitHub DNA Analyzer',
    desc: 'Cross-reference your resume claims with actual code. Get verified skill badges, code quality scoring, and a shareable Developer Identity Card.',
    tag: '✨ Unique',
    tagClass: 'new',
  },
  {
    icon: <HiOutlineLightningBolt />,
    iconClass: 'yellow',
    title: 'Skill Gap Detection',
    desc: 'Real-time analysis against live job postings via API. Discover exactly what skills you need and get curated learning resources to bridge the gap.',
    tag: 'Core',
    tagClass: '',
  },
  {
    icon: <HiOutlineAcademicCap />,
    iconClass: 'green',
    title: 'Adaptive Learning Engine',
    desc: 'A living roadmap that adjusts weekly based on your progress, learning pace, and market trends — with gamification, XP, and streaks.',
    tag: '✨ Unique',
    tagClass: 'new',
  },
  {
    icon: <BsBriefcase />,
    iconClass: 'blue',
    title: 'Smart Job Matching',
    desc: 'Vector-embedding powered semantic matching that goes beyond keywords. Find perfect-fit roles based on your real skills, values, and career goals.',
    tag: 'Core',
    tagClass: '',
  },
  {
    icon: <HiOutlineChatAlt2 />,
    iconClass: 'orange',
    title: 'AI Career Chatbot (RAG)',
    desc: 'Chat with an AI mentor powered by RAG on a curated career knowledge base. Get personalized advice on salary, growth, and strategy.',
    tag: 'Core',
    tagClass: '',
  },
  {
    icon: <BsBarChartLine />,
    iconClass: 'mixed',
    title: 'Career Health Dashboard',
    desc: 'One unified score tracking your skills, projects, interviews, and readiness. Benchmark anonymously against peers targeting the same roles.',
    tag: '🔥 Impressive',
    tagClass: 'hot',
  },
];

const cardVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.1,
      duration: 0.5,
      ease: [0.34, 1.56, 0.64, 1],
    },
  }),
};

const Features = () => {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.1 });

  return (
    <section className="features section" id="features">
      <div className="features-header">
        <motion.span
          className="section-label"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          Features
        </motion.span>
        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          Everything You Need to{' '}
          <span className="gradient-text">Dominate Your Career</span>
        </motion.h2>
        <motion.p
          className="section-subtitle"
          style={{ textAlign: 'center' }}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          Eight powerful AI modules working together as one unified career intelligence platform.
        </motion.p>
      </div>

      <div className="features-grid" ref={ref}>
        {features.map((f, i) => (
          <motion.div
            key={i}
            className="feature-card"
            variants={cardVariants}
            initial="hidden"
            animate={inView ? 'visible' : 'hidden'}
            custom={i}
          >
            <div className={`feature-icon feature-icon--${f.iconClass}`}>
              {f.icon}
            </div>
            <h3 className="feature-card-title">{f.title}</h3>
            <p className="feature-card-desc">{f.desc}</p>
            <span className={`feature-tag ${f.tagClass ? `feature-tag--${f.tagClass}` : ''}`}>
              {f.tag}
            </span>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default Features;
