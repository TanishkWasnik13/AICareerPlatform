import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BsFileEarmarkText,
  BsCloudUpload,
  BsCheckCircleFill,
  BsExclamationTriangleFill,
  BsInfoCircleFill,
  BsStars,
  BsArrowRepeat,
  BsDownload,
  BsLightningCharge,
  BsShieldCheck,
  BsFileEarmarkPdf,
  BsTrash,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './ResumeAnalyzer.css';

const ResumeAnalyzer = () => {
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('resume', file);
      const res = await api.upload('/resume/analyze', formData);
      setAnalysis(res.resume);
      setAnalyzed(true);
    } catch (err) {
      setError(err.message || 'Failed to analyze resume');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setAnalyzed(false);
    setAnalyzing(false);
    setActiveTab('overview');
    setAnalysis(null);
    setError('');
  };

  const getScoreColor = (score) => {
    if (score >= 90) return '#00e09e';
    if (score >= 70) return '#ffd166';
    return '#ff5252';
  };

  const roleFitScores = analysis?.roleFit?.topRoles || [];
  const skillDepth = analysis?.skillDepth || [];
  const readiness = analysis?.jobReadiness || {};
  const projectQuality = analysis?.projectQuality || {};
  const careerDirection = analysis?.careerDirection || {};
  const distinctiveness = analysis?.distinctiveness || {};

  const circumference = 2 * Math.PI * 58;

  return (
    <div className="ra-section">
      <div className="ra-header">
        <div className="ra-header-left">
          <div className="ra-header-icon"><BsFileEarmarkText /></div>
          <div>
            <h2>Resume Analyzer</h2>
            <p>AI-powered resume analysis with ATS optimization</p>
          </div>
        </div>
        {analyzed && (
          <button className="ra-reset-btn" onClick={handleReset}>
            <BsArrowRepeat /> New Analysis
          </button>
        )}
      </div>

      {!analyzed ? (
        <motion.div
          className="ra-upload-area"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div
            className={`ra-dropzone ${dragActive ? 'active' : ''} ${file ? 'has-file' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            {!file ? (
              <>
                <div className="ra-dropzone-icon"><BsCloudUpload /></div>
                <h3>Drop your resume here</h3>
                <p>or click to browse files</p>
                <span className="ra-dropzone-formats">PDF, DOCX, or TXT (max 5MB)</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.txt"
                  onChange={handleFileChange}
                  className="ra-file-input"
                />
              </>
            ) : (
              <div className="ra-file-preview">
                <BsFileEarmarkPdf className="ra-file-icon" />
                <div className="ra-file-info">
                  <span className="ra-file-name">{file.name}</span>
                  <span className="ra-file-size">{(file.size / 1024).toFixed(1)} KB</span>
                </div>
                <button className="ra-file-remove" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                  <BsTrash />
                </button>
              </div>
            )}
          </div>

          {file && (
            <motion.button
              className="ra-analyze-btn"
              onClick={handleAnalyze}
              disabled={analyzing}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              {analyzing ? (
                <>
                  <div className="ra-spinner" />
                  Analyzing with AI...
                </>
              ) : (
                <>
                  <BsStars /> Analyze Resume
                </>
              )}
            </motion.button>
          )}

          {error && <div className="ra-error" style={{ color: '#ff5252', textAlign: 'center', marginTop: '1rem' }}>{error}</div>}

          <div className="ra-features-grid">
            <div className="ra-feature">
              <BsShieldCheck />
              <span>ATS Compatibility Check</span>
            </div>
            <div className="ra-feature">
              <BsLightningCharge />
              <span>Keyword Optimization</span>
            </div>
            <div className="ra-feature">
              <BsStars />
              <span>AI Suggestions</span>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.div
          className="ra-results"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          {/* Score Cards Row */}
          <div className="ra-scores-row">
            <div className="ra-score-main">
              <svg viewBox="0 0 128 128" className="ra-score-ring">
                <circle className="ra-ring-bg" cx="64" cy="64" r="58" />
                <motion.circle
                  className="ra-ring-fill"
                  cx="64" cy="64" r="58"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: circumference - (analysis.overallScore / 100) * circumference }}
                  transition={{ duration: 1.5, ease: 'easeOut' }}
                  style={{ stroke: getScoreColor(analysis.overallScore) }}
                />
              </svg>
              <div className="ra-score-center">
                <span className="ra-score-num" style={{ color: getScoreColor(analysis.overallScore) }}>{analysis.overallScore}</span>
                <span className="ra-score-label">Overall Score</span>
              </div>
            </div>

            {[
              { label: 'ATS Compatibility', value: analysis.atsCompatibility, icon: <BsShieldCheck /> },
              { label: 'Human Readability', value: analysis.humanReadableScore ?? analysis.impact, icon: <BsInfoCircleFill /> },
              { label: 'Project Quality', value: projectQuality.score ?? analysis.impact, icon: <BsLightningCharge /> },
              { label: 'Job Readiness', value: readiness.score ?? analysis.overallScore, icon: <BsStars /> },
            ].map((item, i) => (
              <motion.div
                key={i}
                className="ra-score-mini"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
              >
                <div className="ra-score-mini-icon" style={{ color: getScoreColor(item.value) }}>{item.icon}</div>
                <div className="ra-score-mini-value" style={{ color: getScoreColor(item.value) }}>{item.value}%</div>
                <div className="ra-score-mini-label">{item.label}</div>
              </motion.div>
            ))}
          </div>

          {/* Category Classification */}
          {analysis.topCategories && analysis.topCategories.length > 0 && (
            <motion.div
              className="ra-category-section"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <h4 className="ra-category-title">
                <BsStars /> Resume Category Match
              </h4>
              <div className="ra-category-tags">
                {analysis.topCategories.map((cat, i) => (
                  <div key={i} className={`ra-category-tag ${i === 0 ? 'primary' : ''}`}>
                    <span className="ra-cat-name">{cat.category}</span>
                    <span className="ra-cat-conf">{cat.confidence}%</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Tabs */}
          <div className="ra-tabs">
            {['overview', 'insights', 'keywords', 'suggestions'].map((tab) => (
              <button
                key={tab}
                className={`ra-tab ${activeTab === tab ? 'active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="ra-tab-content">
            {activeTab === 'overview' && (
              <div className="ra-sections-grid">
                {analysis.sections.map((section, i) => (
                  <motion.div
                    key={i}
                    className="ra-section-card"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                  >
                    <div className="ra-section-card-top">
                      <div className={`ra-section-status ra-section-status--${section.status}`}>
                        {section.status === 'pass' ? <BsCheckCircleFill /> : <BsExclamationTriangleFill />}
                      </div>
                      <span className="ra-section-name">{section.name}</span>
                      <span className="ra-section-score" style={{ color: getScoreColor(section.score) }}>{section.score}%</span>
                    </div>
                    <div className="ra-section-bar">
                      <motion.div
                        className="ra-section-bar-fill"
                        style={{ background: getScoreColor(section.score) }}
                        initial={{ width: 0 }}
                        animate={{ width: `${section.score}%` }}
                        transition={{ delay: 0.3 + i * 0.1, duration: 0.6 }}
                      />
                    </div>
                    <p className="ra-section-feedback">{section.feedback}</p>
                  </motion.div>
                ))}
              </div>
            )}

            {activeTab === 'insights' && (
              <div className="ra-insights">
                <div className="ra-insight-hero">
                  <div>
                    <h4>{readiness.targetRole || analysis.category || 'Role readiness'}</h4>
                    <p>
                      {careerDirection.primary?.role
                        ? `Current direction: ${careerDirection.primary.role}`
                        : 'The analyzer now measures fit, project quality, and resume distinctiveness beyond keywords.'}
                    </p>
                  </div>
                  <div className="ra-insight-score">
                    <strong>{readiness.score ?? analysis.overallScore}%</strong>
                    <span>Readiness</span>
                  </div>
                </div>

                <div className="ra-insight-grid">
                  <div className="ra-insight-card">
                    <h4>Role Fit</h4>
                    <div className="ra-role-fit-list">
                      {roleFitScores.map((role, index) => (
                        <div key={role.key || index} className="ra-role-fit-row">
                          <div className="ra-role-fit-copy">
                            <span>{role.role}</span>
                            <strong>{role.score}%</strong>
                          </div>
                          <div className="ra-role-fit-bar">
                            <motion.div
                              className="ra-role-fit-fill"
                              initial={{ width: 0 }}
                              animate={{ width: `${role.score}%` }}
                              transition={{ duration: 0.6, delay: index * 0.08 }}
                              style={{ background: getScoreColor(role.score) }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="ra-insight-card">
                    <h4>Project Quality</h4>
                    <p>{projectQuality.projectCount || 0} project signals detected</p>
                    <div className="ra-insight-pill-row">
                      {(projectQuality.signals || []).length > 0 ? projectQuality.signals.map((signal) => (
                        <span key={signal} className="ra-insight-pill good">{signal}</span>
                      )) : <span className="ra-insight-pill neutral">No strong project evidence found</span>}
                    </div>
                    {(projectQuality.issues || []).length > 0 && (
                      <div className="ra-insight-notes">
                        {projectQuality.issues.map((issue) => (
                          <div key={issue} className="ra-insight-note">{issue}</div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="ra-insight-card">
                    <h4>Career Direction</h4>
                    <div className="ra-direction-row">
                      <strong>{careerDirection.primary?.role || 'Undetermined'}</strong>
                      <span>{careerDirection.primary?.score ?? 0}%</span>
                    </div>
                    <div className="ra-direction-row muted">
                      <strong>{careerDirection.secondary?.role || 'Secondary path'}</strong>
                      <span>{careerDirection.secondary?.score ?? 0}%</span>
                    </div>
                    {(careerDirection.mix || []).length > 0 && (
                      <div className="ra-insight-pill-row">
                        {careerDirection.mix.map((item) => (
                          <span key={item.role} className="ra-insight-pill neutral">{item.role}: {item.share}%</span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="ra-insight-card">
                    <h4>Skill Depth</h4>
                    <div className="ra-skill-depth-list">
                      {skillDepth.length > 0 ? skillDepth.map((skill) => (
                        <div key={skill.skill} className="ra-skill-depth-row">
                          <div className="ra-skill-depth-copy">
                            <span>{skill.skill}</span>
                            <strong>{skill.level}</strong>
                          </div>
                          <div className="ra-skill-depth-bar">
                            <motion.div
                              className="ra-skill-depth-fill"
                              initial={{ width: 0 }}
                              animate={{ width: `${skill.score}%` }}
                              transition={{ duration: 0.6 }}
                              style={{ background: getScoreColor(skill.score) }}
                            />
                          </div>
                        </div>
                      )) : <p className="ra-insight-empty">No clear skill depth signals found.</p>}
                    </div>
                  </div>

                  <div className="ra-insight-card">
                    <h4>Distinctiveness</h4>
                    <div className="ra-insight-score-block">
                      <strong>{distinctiveness.score ?? 0}%</strong>
                      <span>Unique evidence score</span>
                    </div>
                    <div className="ra-insight-pill-row">
                      {(distinctiveness.signals || []).length > 0 ? distinctiveness.signals.map((signal) => (
                        <span key={signal} className="ra-insight-pill good">{signal}</span>
                      )) : <span className="ra-insight-pill neutral">No uniqueness signals detected</span>}
                    </div>
                  </div>

                  <div className="ra-insight-card ra-insight-card--full">
                    <h4>Top Readiness Gaps</h4>
                    <div className="ra-gap-list">
                      {(readiness.missingSkills || []).length > 0 ? readiness.missingSkills.map((gap) => (
                        <span key={gap} className="ra-gap-tag">{gap}</span>
                      )) : <p className="ra-insight-empty">No major readiness gaps were detected.</p>}
                    </div>
                    {(readiness.nextSteps || []).length > 0 && (
                      <div className="ra-insight-notes">
                        {readiness.nextSteps.map((step) => (
                          <div key={step} className="ra-insight-note">{step}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'keywords' && (
              <div className="ra-keywords">
                <div className="ra-kw-group">
                  <h4><BsCheckCircleFill className="ra-kw-icon found" /> Keywords Found</h4>
                  <div className="ra-kw-tags">
                    {analysis.keywords.found.map((kw, i) => (
                      <span key={i} className="ra-kw-tag found">{kw}</span>
                    ))}
                  </div>
                </div>
                <div className="ra-kw-group">
                  <h4><BsExclamationTriangleFill className="ra-kw-icon missing" /> Missing Keywords</h4>
                  <div className="ra-kw-tags">
                    {analysis.keywords.missing.map((kw, i) => (
                      <span key={i} className="ra-kw-tag missing">{kw}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'suggestions' && (
              <div className="ra-suggestions">
                {analysis.suggestions.map((s, i) => (
                  <motion.div
                    key={i}
                    className={`ra-suggestion ra-suggestion--${s.type}`}
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                  >
                    <div className="ra-suggestion-icon">
                      {s.type === 'critical' ? <BsExclamationTriangleFill /> : s.type === 'improvement' ? <BsInfoCircleFill /> : <BsStars />}
                    </div>
                    <p>{s.text}</p>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          <div className="ra-actions">
            <button className="ra-download-btn">
              <BsDownload /> Download Report
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default ResumeAnalyzer;
