import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiOutlineSparkles, HiArrowRight } from 'react-icons/hi';
import { BsGoogle, BsGithub } from 'react-icons/bs';
import './LoginPage.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const LoginPage = () => {
  const [isSignup, setIsSignup] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const endpoint = isSignup ? '/auth/register' : '/auth/login';
    const body = isSignup
      ? { name: formData.name, email: formData.email, password: formData.password }
      : { email: formData.email, password: formData.password };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!data.success) {
        setError(data.message || data.errors?.[0]?.msg || 'Something went wrong');
        setLoading(false);
        return;
      }

      if (isSignup) {
        // Registration successful — switch to login form
        setSuccess(data.message || 'Account created successfully. Please sign in.');
        setIsSignup(false);
        setFormData({ name: '', email: '', password: '' });
      } else {
        // Login successful — store token and go to dashboard
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        navigate('/dashboard');
      }
    } catch (err) {
      setError('Unable to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = (provider) => {
    window.location.href = `${API_URL}/auth/${provider}`;
  };

  return (
    <div className="login-page">
      <div className="login-bg">
        <div className="login-bg-orb login-bg-orb--1" />
        <div className="login-bg-orb login-bg-orb--2" />
        <div className="login-grid-overlay" />
      </div>

      <motion.div
        className="login-card"
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }}
      >
        <Link to="/" className="login-logo">
          <div className="login-logo-icon">
            <HiOutlineSparkles />
          </div>
          <span className="login-logo-text">
            Career<span>AI</span>
          </span>
        </Link>

        <h1 className="login-title">
          {isSignup ? 'Create Your Account' : 'Welcome Back'}
        </h1>
        <p className="login-subtitle">
          {isSignup
            ? 'Start your AI-powered career journey today'
            : 'Sign in to continue your career journey'}
        </p>

        <div className="login-socials">
          <button className="login-social-btn" onClick={() => handleOAuth('google')}>
            <BsGoogle /> Google
          </button>
          <button className="login-social-btn" onClick={() => handleOAuth('github')}>
            <BsGithub /> GitHub
          </button>
        </div>

        <div className="login-divider">
          <span>or continue with email</span>
        </div>

        {success && <div className="login-success">{success}</div>}
        {error && <div className="login-error">{error}</div>}

        <form className="login-form" onSubmit={handleSubmit}>
          {isSignup && (
            <div className="login-field">
              <label>Full Name</label>
              <input
                type="text"
                name="name"
                placeholder="Tanishk Wasnik"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </div>
          )}
          <div className="login-field">
            <label>Email</label>
            <input
              type="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>
          <div className="login-field">
            <label>Password</label>
            <input
              type="password"
              name="password"
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          <button type="submit" className="login-submit-btn" disabled={loading}>
            {loading ? 'Please wait...' : isSignup ? 'Create Account' : 'Sign In'}
            {!loading && <HiArrowRight />}
          </button>
        </form>

        <p className="login-switch">
          {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button onClick={() => { setIsSignup(!isSignup); setError(''); setSuccess(''); }}>
            {isSignup ? 'Sign In' : 'Sign Up'}
          </button>
        </p>
      </motion.div>
    </div>
  );
};

export default LoginPage;
