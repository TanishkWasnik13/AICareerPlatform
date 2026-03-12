import React from 'react';
import { HiOutlineSparkles } from 'react-icons/hi';
import { BsGithub, BsLinkedin, BsTwitter, BsYoutube} from 'react-icons/bs';
import { BsHeartFill } from 'react-icons/bs';
import { BsCopyright } from 'react-icons/bs';
import './Footer.css';

const Footer = () => {
  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="footer-top">
          <div className="footer-brand">
            <div className="footer-logo">
              <div className="footer-logo-icon">
                <HiOutlineSparkles />
              </div>
              <div className="footer-logo-text">
                Career<span>AI</span>
              </div>
            </div>
            <p>
              The AI-powered career operating system. From first resume to dream job —
              predicted, optimized, and accelerated.
            </p>
            <div className="footer-socials">
              <a href="https://github.com" className="footer-social-link" target="_blank" rel="noreferrer">
                <BsGithub />
              </a>
              <a href="https://linkedin.com" className="footer-social-link" target="_blank" rel="noreferrer">
                <BsLinkedin />
              </a>
              <a href="https://twitter.com" className="footer-social-link" target="_blank" rel="noreferrer">
                <BsTwitter />
              </a>
              <a href="https://youtube.com" className="footer-social-link" target="_blank" rel="noreferrer">
                <BsYoutube />
              </a>
            </div>
          </div>

          <div className="footer-column">
            <h4>Platform</h4>
            <ul>
              <li><a href="#features">Features</a></li>
              <li><a href="#career-twin">Career Twin</a></li>
              <li><a href="#how-it-works">How It Works</a></li>
              <li><a href="#testimonials">Testimonials</a></li>
            </ul>
          </div>

          <div className="footer-column">
            <h4>AI Modules</h4>
            <ul>
              <li><a href="#features">Resume Analyzer</a></li>
              <li><a href="#features">Mock Interview</a></li>
              <li><a href="#features">GitHub DNA</a></li>
              <li><a href="#features">Skill Gap Finder</a></li>
            </ul>
          </div>

          <div className="footer-column">
            <h4>Resources</h4>
            <ul>
              <li><a href="#features">Documentation</a></li>
              <li><a href="#features">API Reference</a></li>
              <li><a href="#features">Career Blog</a></li>
              <li><a href="#features">Support</a></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copyright">
            © 2026 CareerAI. Built with <BsHeartFill color="red" /> Passion.
          </p>
          {/* <div className="footer-badges">
            <span className="footer-badge">React</span>
            <span className="footer-badge">Node.js</span>
            <span className="footer-badge">OpenAI</span>
            <span className="footer-badge">MongoDB</span>
          </div> */}
        </div>
      </div>
    </footer>
  );
};

export default Footer;
