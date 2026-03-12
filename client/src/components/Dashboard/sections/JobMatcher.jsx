import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BsBriefcase,
  BsBookmark,
  BsBookmarkFill,
  BsGeoAlt,
  BsClock,
  BsCurrencyDollar,
  BsBuilding,
  BsArrowUpRight,
  BsFilter,
  BsCheckCircleFill,
  BsStars,
  BsSearch,
  BsXLg,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './JobMatcher.css';

const JobMatcher = () => {
  const [savedJobs, setSavedJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async (query = '') => {
    try {
      const res = await api.get(`/jobs${query ? `?search=${encodeURIComponent(query)}` : ''}`);
      setJobs(res.jobs || []);
    } catch (err) {
      console.error('Failed to load jobs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const debounce = setTimeout(() => {
      loadJobs(searchTerm);
    }, 300);
    return () => clearTimeout(debounce);
  }, [searchTerm]);

  const toggleSave = async (id) => {
    try {
      await api.post(`/jobs/${id}/save`);
      setSavedJobs(prev => prev.includes(id) ? prev.filter(j => j !== id) : [...prev, id]);
    } catch (err) {
      console.error('Failed to save job:', err);
    }
  };

  const filteredJobs = jobs.filter(job => {
    const matchFilter = filterType === 'all' || (filterType === 'saved' && savedJobs.includes(job.id));
    return matchFilter;
  });

  const getMatchColor = (match) => {
    if (match >= 90) return '#00e09e';
    if (match >= 80) return '#ffd166';
    return '#ff6b9d';
  };

  return (
    <div className="jm-section">
      <div className="jm-header">
        <div className="jm-header-left">
          <div className="jm-header-icon"><BsBriefcase /></div>
          <div>
            <h2>Job Matcher</h2>
            <p>AI-matched positions based on your skills and goals</p>
          </div>
        </div>
        <div className="jm-header-stats">
          <div className="jm-stat"><strong>{jobs.length}</strong><span>Matches</span></div>
          <div className="jm-stat"><strong>{savedJobs.length}</strong><span>Saved</span></div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="jm-controls">
        <div className="jm-search-wrap">
          <BsSearch className="jm-search-icon" />
          <input type="text" placeholder="Search jobs, companies..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        </div>
        <div className="jm-filters">
          {['all', 'saved'].map((f) => (
            <button key={f} className={`jm-filter-btn ${filterType === f ? 'active' : ''}`} onClick={() => setFilterType(f)}>
              {f === 'all' ? <BsFilter /> : <BsBookmarkFill />}
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="jm-layout">
        {/* Job List */}
        <div className="jm-list">
          {filteredJobs.map((job, i) => (
            <motion.div
              key={job.id}
              className={`jm-card ${selectedJob?.id === job.id ? 'selected' : ''}`}
              onClick={() => setSelectedJob(job)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              whileHover={{ x: 4 }}
            >
              <div className="jm-card-top">
                <div className="jm-company-logo" style={{ background: `${job.logoColor}20`, color: job.logoColor }}>{job.logo}</div>
                <div className="jm-card-info">
                  <h4>{job.title}</h4>
                  <span className="jm-company-name"><BsBuilding /> {job.company}</span>
                </div>
                <div className="jm-match-badge" style={{ color: getMatchColor(job.match), borderColor: `${getMatchColor(job.match)}40`, background: `${getMatchColor(job.match)}10` }}>
                  {job.match}%
                </div>
              </div>
              <div className="jm-card-meta">
                <span><BsGeoAlt /> {job.location}</span>
                <span><BsCurrencyDollar /> {job.salary}</span>
                <span><BsClock /> {job.posted}</span>
              </div>
              <div className="jm-card-skills">
                {job.skills.slice(0, 4).map((s, si) => (
                  <span key={si} className={`jm-skill-tag ${job.matchedSkills.includes(s) ? 'matched' : ''}`}>{s}</span>
                ))}
                {job.skills.length > 4 && <span className="jm-skill-more">+{job.skills.length - 4}</span>}
              </div>
              <div className="jm-card-actions">
                <button className="jm-save-btn" onClick={(e) => { e.stopPropagation(); toggleSave(job.id); }}>
                  {savedJobs.includes(job.id) ? <BsBookmarkFill className="saved" /> : <BsBookmark />}
                </button>
                <span className="jm-type-badge">{job.type}</span>
              </div>
            </motion.div>
          ))}
          {filteredJobs.length === 0 && (
            <div className="jm-empty">No jobs found matching your criteria</div>
          )}
        </div>

        {/* Job Detail */}
        <AnimatePresence mode="wait">
          {selectedJob && (
            <motion.div
              className="jm-detail"
              key={selectedJob.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              <div className="jm-detail-header">
                <div className="jm-detail-logo" style={{ background: `${selectedJob.logoColor}20`, color: selectedJob.logoColor }}>{selectedJob.logo}</div>
                <div>
                  <h3>{selectedJob.title}</h3>
                  <p>{selectedJob.company} · {selectedJob.location}</p>
                </div>
                <button className="jm-detail-close" onClick={() => setSelectedJob(null)}><BsXLg /></button>
              </div>

              <div className="jm-detail-match">
                <div className="jm-detail-match-score" style={{ color: getMatchColor(selectedJob.match) }}>
                  <BsStars /> {selectedJob.match}% Match
                </div>
                <div className="jm-detail-match-bar">
                  <motion.div className="jm-detail-match-fill" initial={{ width: 0 }} animate={{ width: `${selectedJob.match}%` }} style={{ background: getMatchColor(selectedJob.match) }} />
                </div>
              </div>

              <div className="jm-detail-info-grid">
                <div className="jm-detail-info-item"><BsCurrencyDollar /><div><span>Salary</span><strong>{selectedJob.salary}</strong></div></div>
                <div className="jm-detail-info-item"><BsClock /><div><span>Posted</span><strong>{selectedJob.posted}</strong></div></div>
                <div className="jm-detail-info-item"><BsGeoAlt /><div><span>Location</span><strong>{selectedJob.location.split(' (')[0]}</strong></div></div>
                <div className="jm-detail-info-item"><BsBriefcase /><div><span>Type</span><strong>{selectedJob.type}</strong></div></div>
              </div>

              <div className="jm-detail-section">
                <h4>Description</h4>
                <p>{selectedJob.desc}</p>
              </div>

              <div className="jm-detail-section">
                <h4>Required Skills</h4>
                <div className="jm-detail-skills">
                  {selectedJob.skills.map((s, i) => (
                    <span key={i} className={`jm-detail-skill ${selectedJob.matchedSkills.includes(s) ? 'matched' : 'missing'}`}>
                      {selectedJob.matchedSkills.includes(s) ? <BsCheckCircleFill /> : null}
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="jm-detail-actions">
                <button className="jm-apply-btn"><BsArrowUpRight /> Apply Now</button>
                <button className="jm-save-detail-btn" onClick={() => toggleSave(selectedJob.id)}>
                  {savedJobs.includes(selectedJob.id) ? <><BsBookmarkFill /> Saved</> : <><BsBookmark /> Save Job</>}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default JobMatcher;
