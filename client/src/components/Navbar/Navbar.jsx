import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HiOutlineSparkles } from 'react-icons/hi';
import { motion } from 'framer-motion';
import './Navbar.css';

const Navbar = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location]);

  const navItems = [
    { label: 'Features', path: '/#features' },
    { label: 'How It Works', path: '/#how-it-works' },
    { label: 'Career Twin', path: '/#career-twin' },
    { label: 'Testimonials', path: '/#testimonials' },
  ];

  return (
    <motion.nav
      className={`navbar ${scrolled ? 'scrolled' : ''}`}
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <div className="navbar-inner">
        <Link to="/" className="navbar-logo">
          <div className="logo-icon">
            <HiOutlineSparkles />
          </div>
          <div className="logo-text">
            Career<span>AI</span>
          </div>
        </Link>

        <div className={`navbar-links ${menuOpen ? 'open' : ''}`}>
          {navItems.map((item, i) => (
            <a
              key={i}
              href={item.path}
              className={`nav-link ${location.hash === item.path.split('#')[1] ? 'active' : ''}`}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}

          <div className="mobile-actions">
            <Link to="/login" className="nav-btn-login" onClick={() => setMenuOpen(false)}>
              Log In
            </Link>
            <Link to="/dashboard" className="nav-btn-signup" onClick={() => setMenuOpen(false)}>
              Get Started Free
            </Link>
          </div>
        </div>

        <div className="navbar-actions">
          <Link to="/login" className="nav-btn-login nav-btn-signup">Log In</Link>
          {/* <Link to="/login" className="nav-btn-signup">
            Get Started Free
          </Link> */}
        </div>

        <div
          className={`navbar-toggle ${menuOpen ? 'open' : ''}`}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
          <span />
        </div>
      </div>
    </motion.nav>
  );
};

export default Navbar;
