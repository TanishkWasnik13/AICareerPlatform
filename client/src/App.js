import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import api from './utils/api';
import { applyTheme, initTheme, persistTheme } from './utils/theme';
import './styles/global.css';

function App() {
  useEffect(() => {
    initTheme();

    const token = localStorage.getItem('token');
    if (token) {
      api.get('/settings')
        .then((res) => {
          persistTheme('dark');
          applyTheme('dark');
        })
        .catch(() => {
          persistTheme('dark');
          applyTheme('dark');
        });
    }
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </Router>
  );
}

export default App;
