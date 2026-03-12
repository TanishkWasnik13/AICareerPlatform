import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiArrowRight } from 'react-icons/hi';
import { FaPaperPlane } from 'react-icons/fa';
import './CTA.css';

const CTA = () => {
  return (
    <section className="cta-section">
      <div className="cta-container">
        <motion.div
          className="cta-card"
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <div className="cta-glow" />
          <div className="cta-emoji"> <FaPaperPlane /></div>
          <h2 className="cta-title">
            Ready to <span className="gradient-text">Supercharge</span> Your Career?
          </h2>
          <p className="cta-desc">
            Join thousands of students who are using AI to accelerate their career journey.
            Your future self will thank you.
          </p>
          <div className="cta-actions">
            <Link to="/login" className="cta-btn-primary">
              Start Free — No Credit Card
              <HiArrowRight />
            </Link>
          </div>
          <p className="cta-note">✦ Free forever for core features</p>
        </motion.div>
      </div>
    </section>
  );
};

export default CTA;
