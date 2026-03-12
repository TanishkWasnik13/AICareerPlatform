import React from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { BsStarFill } from 'react-icons/bs';
import './Testimonials.css';

const testimonials = [
  {
    name: 'Arjun Mehta',
    initials: 'AM',
    role: 'SDE @ Google · Class of 2025',
    text: 'CareerAI completely transformed how I prepared. The mock interview with emotion detection caught habits I never noticed. Landed my dream role in 3 months!',
    stars: 5,
  },
  {
    name: 'Priya Sharma',
    initials: 'PS',
    role: 'ML Engineer @ Flipkart',
    text: 'The Career Digital Twin showed me exactly what skills I needed for my target role. The adaptive roadmap adjusted perfectly as I learned new technologies.',
    stars: 5,
  },
  {
    name: 'Rahul Kapoor',
    initials: 'RK',
    role: 'Full Stack Dev @ Razorpay',
    text: 'GitHub DNA Analyzer exposed gaps in my portfolio that my resume was overselling. Fixed those gaps and went from 0 to 5 interview calls in a month.',
    stars: 5,
  },
];

const Testimonials = () => {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.15 });

  return (
    <section className="testimonials section" id="testimonials">
      <div className="testimonials-header">
        <motion.span
          className="section-label"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          Testimonials
        </motion.span>
        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
        >
          Loved by <span className="gradient-text">Ambitious Students</span>
        </motion.h2>
        <motion.p
          className="section-subtitle"
          style={{ textAlign: 'center' }}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
        >
          See how CareerAI helped students accelerate their career journey.
        </motion.p>
      </div>

      <div className="testimonials-grid" ref={ref}>
        {testimonials.map((t, i) => (
          <motion.div
            key={i}
            className="testimonial-card"
            initial={{ opacity: 0, y: 30 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: i * 0.15, duration: 0.5 }}
          >
            <div className="testimonial-stars">
              {Array.from({ length: t.stars }).map((_, j) => (
                <BsStarFill key={j} />
              ))}
            </div>
            <p className="testimonial-text">{t.text}</p>
            <div className="testimonial-author">
              <div className="testimonial-avatar">{t.initials}</div>
              <div className="testimonial-author-info">
                <h4>{t.name}</h4>
                <p>{t.role}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default Testimonials;
