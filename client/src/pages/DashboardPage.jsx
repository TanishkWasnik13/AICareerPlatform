import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import Dashboard from '../components/Dashboard/Dashboard';

const DashboardPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Handle OAuth redirect token
  useEffect(() => {
    const token = searchParams.get('token');
    if (token) {
      localStorage.setItem('token', token);
      setSearchParams({}, { replace: true }); // clean URL
    }
  }, [searchParams, setSearchParams]);

  return <Dashboard />;
};

export default DashboardPage;
