import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BsArrowUpRight,
  BsBookmark,
  BsBookmarkFill,
  BsBriefcase,
  BsBuilding,
  BsCheckCircleFill,
  BsClock,
  BsCurrencyDollar,
  BsFileEarmarkText,
  BsFilter,
  BsGeoAlt,
  BsSearch,
  BsStars,
  BsXLg,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './JobMatcher.css';

const SAVED_JOBS_KEY = 'careerai_saved_jobs';

const formatResumeDate = (value) => {
  if (!value) return 'Unavailable';

  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(value));
  } catch {
    return 'Unavailable';
  }
};

const formatApplicants = (value) => {
  if (!Number.isFinite(value) || value <= 0) return 'Applicants: Not disclosed';
  if (value < 1000) return `Applicants: ${value}`;
  return `Applicants: ${(value / 1000).toFixed(1)}k`;
};

const buildJobSearchUrl = (job) =>
  `https://www.google.com/search?q=${encodeURIComponent(
    `${job.company} ${job.title} ${job.location} jobs`
  )}`;

const resolvePlatformSource = (job) => {
  const source = String(job?.source || '').toLowerCase();
  if (source === 'internshala' || source === 'unstop') return source;

  if (source === 'fallback') {
    const type = String(job?.type || '').toLowerCase();
    return type.includes('intern') ? 'internshala' : 'unstop';
  }

  return source;
};

const buildSourceSearchUrl = (job) => {
  const source = resolvePlatformSource(job);
  const query = encodeURIComponent(`${job.title || ''} ${job.company || ''}`.trim());

  if (source === 'internshala') {
    return `https://internshala.com/internships/keywords-${query}`;
  }

  if (source === 'unstop') {
    return `https://unstop.com/jobs?search=${query}`;
  }

  return buildJobSearchUrl(job);
};

const hasLiveJobLink = (job) => {
  if (!job?.link || typeof job.link !== 'string') return false;

  const link = job.link.trim();
  if (!/^https?:\/\//i.test(link)) return false;

  try {
    const url = new URL(link);
    const blockedHosts = new Set(['example.com', 'www.example.com']);
    return !blockedHosts.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
};

const isSourcePlatformLink = (job) => {
  if (!hasLiveJobLink(job)) return false;

  const source = resolvePlatformSource(job);

  try {
    const hostname = new URL(job.link.trim()).hostname.toLowerCase();

    if (source === 'internshala') {
      return hostname.includes('internshala.com');
    }

    if (source === 'unstop') {
      return hostname.includes('unstop.com');
    }

    return true;
  } catch {
    return false;
  }
};

const buildJobActionUrl = (job) => {
  const source = resolvePlatformSource(job);

  // For platform-scraped jobs, open the exact posting URL when valid.
  if (source === 'internshala' || source === 'unstop') {
    if (isSourcePlatformLink(job)) {
      return job.link.trim();
    }
    return buildSourceSearchUrl(job);
  }

  return isSourcePlatformLink(job) ? job.link.trim() : buildSourceSearchUrl(job);
};
const buildApplyLabel = (job) => {
  const source = resolvePlatformSource(job);
  if (source === 'internshala') return isSourcePlatformLink(job) ? 'Apply on Internshala' : 'Find on Internshala';
  if (source === 'unstop') return isSourcePlatformLink(job) ? 'Apply on Unstop' : 'Find on Unstop';
  if (isSourcePlatformLink(job)) return `Apply on ${job.source}`;
  if (job?.source) return `Find on ${job.source}`;
  return 'Search Live Listing';
};

const JobMatcher = () => {
  const [savedJobs, setSavedJobs] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVED_JOBS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [selectedJob, setSelectedJob] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [jobs, setJobs] = useState([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [matchProfile, setMatchProfile] = useState(null);
  const [applicationsCount, setApplicationsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(savedJobs));
  }, [savedJobs]);

  const loadJobs = async (query = '') => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();
      params.set('limit', '120');
      if (query) {
        params.set('search', query);
      }

      const res = await api.get(`/jobs?${params.toString()}`);
      const incomingJobs = res.jobs || [];

      setJobs(incomingJobs);
      setTotalMatches(Number(res.totalMatches ?? incomingJobs.length ?? 0));
      setApplicationsCount(Number(res.applicationsCount ?? 0));
      setMatchProfile(res.matchProfile || null);
      setSelectedJob((current) =>
        incomingJobs.find((job) => job.id === current?.id) || incomingJobs[0] || null
      );
    } catch (err) {
      setError(err.message || 'Failed to load jobs');
      setJobs([]);
      setTotalMatches(0);
      setSelectedJob(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadJobs(searchTerm);
    }, searchTerm ? 300 : 0);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const toggleSave = async (id) => {
    try {
      await api.post(`/jobs/${id}/save`);
      setSavedJobs((previous) =>
        previous.includes(id) ? previous.filter((jobId) => jobId !== id) : [...previous, id]
      );
    } catch (err) {
      console.error('Failed to save job:', err);
    }
  };

  const filteredJobs = jobs.filter((job) => {
    if (filterType === 'saved') return savedJobs.includes(job.id);
    if (filterType === 'strong') return job.match >= 70;
    return true;
  });

  useEffect(() => {
    if (!filteredJobs.length) {
      setSelectedJob(null);
      return;
    }

    if (selectedJob && !filteredJobs.some((job) => job.id === selectedJob.id)) {
      setSelectedJob(filteredJobs[0]);
    }
  }, [filteredJobs, selectedJob]);

  const getMatchColor = (match) => {
    if (match >= 85) return '#00e09e';
    if (match >= 70) return '#ffd166';
    return '#ff6b9d';
  };

  const topMatches = jobs.filter((job) => job.match >= 70).length;
  const signalChips = [
    ...(matchProfile?.profileSkills || []).slice(0, 4).map((skill) => ({
      label: skill,
      type: 'profile',
    })),
    ...(matchProfile?.resumeKeywords || []).slice(0, 4).map((skill) => ({
      label: skill,
      type: 'resume',
    })),
  ];

  return (
    <div className="jm-section">
      <div className="jm-header">
        <div className="jm-header-left">
          <div className="jm-header-icon"><BsBriefcase /></div>
          <div>
            <h2>Job Matcher</h2>
            <p>Specific role matches based on your field, resume evidence, profile skills, and career goal</p>
          </div>
        </div>
        <div className="jm-header-stats">
          <div className="jm-stat"><strong>{totalMatches}</strong><span>Matched Roles</span></div>
          <div className="jm-stat"><strong>{topMatches}</strong><span>Strong Fits</span></div>
          <div className="jm-stat"><strong>{applicationsCount}</strong><span>Jobs Applied</span></div>
          <div className="jm-stat"><strong>{savedJobs.length}</strong><span>Saved</span></div>
        </div>
      </div>

      {matchProfile && (
        <div className="jm-context-card">
          <div className="jm-context-copy">
            <span className="jm-context-kicker">Matching context</span>
            <h3>{matchProfile.targetField || matchProfile.careerGoal || 'Add a career goal to sharpen role targeting'}</h3>
            <p>
              {matchProfile.hasResume
                ? `Using your latest resume and profile signals to rank only the most relevant roles for your likely field. Resume updated ${formatResumeDate(matchProfile.latestResume?.createdAt)}.`
                : 'Using your profile skills only. Upload a resume in Resume Analyzer to improve targeting and match explanations.'}
            </p>
          </div>
          <div className="jm-context-grid">
            <div className="jm-context-metric">
              <span>Target field</span>
              <strong>{matchProfile.targetField || 'Discovering'}</strong>
            </div>
            <div className="jm-context-metric">
              <span>Target sector</span>
              <strong>{matchProfile.targetSector || 'General'}</strong>
            </div>
            <div className="jm-context-metric">
              <span>Profile skills</span>
              <strong>{matchProfile.profileSkillsCount}</strong>
            </div>
            <div className="jm-context-metric">
              <span>Resume keywords</span>
              <strong>{matchProfile.resumeKeywordsCount}</strong>
            </div>
            <div className="jm-context-metric">
              <span>Signals used</span>
              <strong>{matchProfile.totalSignals}</strong>
            </div>
          </div>
        </div>
      )}

      {!matchProfile?.hasResume && !loading && (
        <div className="jm-hint-card">
          <BsFileEarmarkText />
          <p>Upload a recent resume to improve role targeting and skill-match accuracy.</p>
        </div>
      )}

      {signalChips.length > 0 && (
        <div className="jm-signal-strip">
          {signalChips.map((chip, index) => (
            <span key={`${chip.type}-${chip.label}-${index}`} className={`jm-signal-chip ${chip.type}`}>
              {chip.type === 'profile' ? 'Profile' : 'Resume'}: {chip.label}
            </span>
          ))}
        </div>
      )}

      <div className="jm-controls">
        <div className="jm-search-wrap">
          <BsSearch className="jm-search-icon" />
          <input
            type="text"
            placeholder="Search titles, companies, skills..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
        <div className="jm-filters">
          {[
            { id: 'all', label: 'All', icon: <BsFilter /> },
            { id: 'strong', label: 'Strong', icon: <BsStars /> },
            { id: 'saved', label: 'Saved', icon: <BsBookmarkFill /> },
          ].map((filter) => (
            <button
              key={filter.id}
              className={`jm-filter-btn ${filterType === filter.id ? 'active' : ''}`}
              onClick={() => setFilterType(filter.id)}
            >
              {filter.icon}
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="jm-loading-card">
          <div className="jm-spinner" />
          <p>Ranking jobs against your profile and resume...</p>
        </div>
      ) : error ? (
        <div className="jm-empty">{error}</div>
      ) : (
        <div className="jm-layout">
          <div className="jm-list">
            {filteredJobs.map((job, index) => (
              <motion.div
                key={job.id}
                className={`jm-card ${selectedJob?.id === job.id ? 'selected' : ''}`}
                onClick={() => setSelectedJob(job)}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                whileHover={{ x: 4 }}
              >
                <div className="jm-card-top">
                  <div
                    className="jm-company-logo"
                    style={{ background: `${job.logoColor}20`, color: job.logoColor }}
                  >
                    {job.logo}
                  </div>
                  <div className="jm-card-info">
                    <h4>{job.title}</h4>
                    <span className="jm-company-name"><BsBuilding /> {job.company}</span>
                  </div>
                  <div
                    className="jm-match-badge"
                    style={{
                      color: getMatchColor(job.match),
                      borderColor: `${getMatchColor(job.match)}40`,
                      background: `${getMatchColor(job.match)}10`,
                    }}
                  >
                    {job.match}%
                  </div>
                </div>

                <div className="jm-card-meta">
                  <span><BsGeoAlt /> {job.location}</span>
                  <span><BsCurrencyDollar /> {job.salary}</span>
                  <span><BsClock /> {job.postedRelative || job.posted}</span>
                </div>

                <div className="jm-card-source-row">
                  <span className="jm-source-chip sector">{job.isFresh24h ? 'Posted <24h' : 'Recent role'}</span>
                  {Number.isFinite(job.applicantsCount) && job.applicantsCount > 0 && (
                    <span className="jm-source-chip profile">{formatApplicants(job.applicantsCount)}</span>
                  )}
                </div>

                <p className="jm-card-reason">{job.whyMatched[0]}</p>

                <div className="jm-card-source-row">
                  <span className="jm-source-chip sector">{job.field} | {job.sector}</span>
                  {job.platformName && (
                    <span className="jm-source-chip platform">{job.platformName}</span>
                  )}
                  {job.profileMatchedSkills.length > 0 && (
                    <span className="jm-source-chip profile">Profile {job.profileMatchedSkills.length}</span>
                  )}
                  {job.resumeMatchedSkills.length > 0 && (
                    <span className="jm-source-chip resume">Resume {job.resumeMatchedSkills.length}</span>
                  )}
                </div>

                <div className="jm-card-skills">
                  {job.skills.slice(0, 4).map((skill) => (
                    <span
                      key={skill}
                      className={`jm-skill-tag ${job.matchedSkills.includes(skill) ? 'matched' : ''}`}
                    >
                      {skill}
                    </span>
                  ))}
                  {job.skills.length > 4 && <span className="jm-skill-more">+{job.skills.length - 4}</span>}
                </div>

                <div className="jm-card-actions">
                  <button
                    className="jm-save-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleSave(job.id);
                    }}
                  >
                    {savedJobs.includes(job.id) ? <BsBookmarkFill className="saved" /> : <BsBookmark />}
                  </button>
                  <a
                    className="jm-type-badge"
                    href={buildJobActionUrl(job)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => event.stopPropagation()}
                  >
                    Apply
                  </a>
                  <span className="jm-type-badge">{job.type}</span>
                </div>
              </motion.div>
            ))}

            {filteredJobs.length === 0 && (
              <div className="jm-empty">
                {filterType === 'saved'
                  ? 'No saved jobs yet.'
                  : 'No jobs found for the current search and filter.'}
              </div>
            )}
          </div>

          <AnimatePresence mode="wait">
            {selectedJob && (
              <motion.div
                className="jm-detail"
                key={selectedJob.id}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
              >
                <div className="jm-detail-header">
                  <div
                    className="jm-detail-logo"
                    style={{ background: `${selectedJob.logoColor}20`, color: selectedJob.logoColor }}
                  >
                    {selectedJob.logo}
                  </div>
                  <div>
                    <h3>{selectedJob.title}</h3>
                    <p>{selectedJob.company} | {selectedJob.location}</p>
                  </div>
                  <button className="jm-detail-close" onClick={() => setSelectedJob(null)}>
                    <BsXLg />
                  </button>
                </div>

                <div className="jm-detail-match">
                  <div
                    className="jm-detail-match-score"
                    style={{ color: getMatchColor(selectedJob.match) }}
                  >
                    <BsStars /> {selectedJob.match}% Match
                  </div>
                  <div className="jm-detail-match-bar">
                    <motion.div
                      className="jm-detail-match-fill"
                      initial={{ width: 0 }}
                      animate={{ width: `${selectedJob.match}%` }}
                      style={{ background: getMatchColor(selectedJob.match) }}
                    />
                  </div>
                </div>

                <div className="jm-detail-info-grid">
                  <div className="jm-detail-info-item">
                    <BsCurrencyDollar />
                    <div><span>Salary</span><strong>{selectedJob.salary}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsClock />
                    <div><span>Posted</span><strong>{selectedJob.postedRelative || selectedJob.posted}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsBuilding />
                    <div><span>Applicants</span><strong>{Number.isFinite(selectedJob.applicantsCount) ? selectedJob.applicantsCount : 'N/A'}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsGeoAlt />
                    <div><span>Location</span><strong>{selectedJob.location}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsBriefcase />
                    <div><span>Experience</span><strong>{selectedJob.experience}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsStars />
                    <div><span>Target field</span><strong>{selectedJob.field}</strong></div>
                  </div>
                  <div className="jm-detail-info-item">
                    <BsBuilding />
                    <div><span>Sector</span><strong>{selectedJob.sector}</strong></div>
                  </div>
                  {selectedJob.platformName && (
                    <div className="jm-detail-info-item">
                      <BsBriefcase />
                      <div><span>Posted on</span><strong>{selectedJob.platformName}</strong></div>
                    </div>
                  )}
                </div>

                <div className="jm-detail-section">
                  <h4>Description</h4>
                  <p>{selectedJob.desc}</p>
                </div>

                <div className="jm-detail-section">
                  <h4>Why this role matches</h4>
                  <div className="jm-detail-reasons">
                    {selectedJob.whyMatched.map((reason, index) => (
                      <div key={`${selectedJob.id}-reason-${index}`} className="jm-detail-reason">
                        <BsCheckCircleFill />
                        <span>{reason}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="jm-detail-section">
                  <h4>Matched skills</h4>
                  <div className="jm-detail-skills">
                    {selectedJob.skills.map((skill) => (
                      <span
                        key={skill}
                        className={`jm-detail-skill ${
                          selectedJob.matchedSkills.includes(skill) ? 'matched' : 'missing'
                        }`}
                      >
                        {selectedJob.matchedSkills.includes(skill) ? <BsCheckCircleFill /> : null}
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {selectedJob.missingSkills.length > 0 && (
                  <div className="jm-detail-section">
                    <h4>Missing skills to work on</h4>
                    <div className="jm-detail-skills">
                      {selectedJob.missingSkills.map((skill) => (
                        <span key={`${selectedJob.id}-missing-${skill}`} className="jm-detail-skill missing">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedJob.resumeKeywordMatches.length > 0 && (
                  <div className="jm-detail-section">
                    <h4>Resume evidence used</h4>
                    <div className="jm-detail-skills">
                      {selectedJob.resumeKeywordMatches.map((skill) => (
                        <span key={`${selectedJob.id}-resume-${skill}`} className="jm-detail-skill matched resume">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {hasLiveJobLink(selectedJob) && (
                  <div className="jm-detail-section">
                    <h4>Job posting URL</h4>
                    <a href={selectedJob.link} target="_blank" rel="noreferrer">
                      {selectedJob.link}
                    </a>
                  </div>
                )}

                <div className="jm-detail-actions">
                  <a
                    className="jm-apply-btn"
                    href={buildJobActionUrl(selectedJob)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BsArrowUpRight /> {buildApplyLabel(selectedJob)}
                  </a>
                  <button
                    className="jm-save-detail-btn"
                    onClick={() => toggleSave(selectedJob.id)}
                  >
                    {savedJobs.includes(selectedJob.id) ? (
                      <><BsBookmarkFill /> Saved</>
                    ) : (
                      <><BsBookmark /> Save Job</>
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default JobMatcher;
