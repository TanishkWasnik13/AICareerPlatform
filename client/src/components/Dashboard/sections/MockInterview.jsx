import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BsCameraVideo,
  BsMicFill,
  BsMicMuteFill,
  BsCameraVideoFill,
  BsCameraVideoOffFill,
  BsPlayFill,
  BsStopFill,
  BsArrowRight,
  BsCheckCircleFill,
  BsClockHistory,
  BsStars,
  BsLightningCharge,
  BsChatDots,
  BsTrophy,
  BsArrowCounterclockwise,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './MockInterview.css';

const interviewTypes = [
  { id: 'behavioral', title: 'Behavioral', desc: 'STAR method, leadership, teamwork', icon: <BsChatDots />, color: '#7c6cf0', duration: '30 min', questions: 10 },
  { id: 'technical', title: 'Technical', desc: 'DSA, system design, coding', icon: <BsLightningCharge />, color: '#00d4cf', duration: '45 min', questions: 8 },
  { id: 'system-design', title: 'System Design', desc: 'Architecture, scalability, trade-offs', icon: <BsStars />, color: '#ff6b9d', duration: '60 min', questions: 5 },
  { id: 'hr', title: 'HR Round', desc: 'Culture fit, salary, expectations', icon: <BsTrophy />, color: '#ffd166', duration: '20 min', questions: 12 },
];

const MockInterview = () => {
  const [stage, setStage] = useState('setup');
  const [selectedType, setSelectedType] = useState(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [timer, setTimer] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [interviewId, setInterviewId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [scores, setScores] = useState(null);
  const [feedback, setFeedback] = useState([]);
  const [pastInterviews, setPastInterviews] = useState([]);
  const [error, setError] = useState('');

  const timerRef = useRef(null);
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [isRecording]);

  // Load past interviews on mount
  useEffect(() => {
    api.get('/interview').then(res => {
      setPastInterviews((res.interviews || []).map(i => ({
        type: i.type.charAt(0).toUpperCase() + i.type.slice(1),
        date: new Date(i.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        score: i.scores?.overall || 0,
        duration: `${Math.round((i.duration || 0) / 60)} min`,
        feedback: (i.feedback && i.feedback[0]) || 'Completed',
      })));
    }).catch(() => {});
  }, [stage]);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError('Camera access denied. Please allow camera permissions.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startRecording = useCallback(() => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.start();
    mediaRecorderRef.current = recorder;
  }, []);

  const stopRecording = useCallback(() => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        resolve(null);
        return;
      }
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        chunksRef.current = [];
        resolve(blob);
      };
      mediaRecorderRef.current.stop();
    });
  }, []);

  const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const startInterview = async () => {
    setError('');
    try {
      const res = await api.post('/interview/start', { type: selectedType });
      setInterviewId(res.interview._id);
      setQuestions(res.interview.questions.map(q => q.text));
      await startCamera();
      setStage('interview');
      setIsRecording(true);
      startRecording();
      setTimer(0);
      setCurrentQ(0);
      setAnswers([]);
    } catch (err) {
      setError(err.message || 'Failed to start interview');
    }
  };

  const nextQuestion = async () => {
    // Stop recording this answer, upload it
    const videoBlob = await stopRecording();
    setAnswers([...answers, { question: questions[currentQ], time: timer }]);

    if (videoBlob && interviewId) {
      const formData = new FormData();
      formData.append('video', videoBlob, `answer_${currentQ}.webm`);
      formData.append('duration', String(timer));
      try {
        await api.upload(`/interview/${interviewId}/upload/${currentQ}`, formData);
      } catch (err) {
        console.error('Upload failed:', err);
      }
    }

    if (currentQ < questions.length - 1) {
      setCurrentQ(currentQ + 1);
      setTimer(0);
      startRecording();
    } else {
      await endInterview();
    }
  };

  const endInterview = async () => {
    const videoBlob = await stopRecording();
    clearInterval(timerRef.current);
    setIsRecording(false);
    stopCamera();

    // Upload last answer if not already uploaded
    if (videoBlob && interviewId) {
      const formData = new FormData();
      formData.append('video', videoBlob, `answer_${currentQ}.webm`);
      formData.append('duration', String(timer));
      try {
        await api.upload(`/interview/${interviewId}/upload/${currentQ}`, formData);
      } catch (err) {
        console.error('Upload failed:', err);
      }
    }

    // Finish interview and get scores
    try {
      const res = await api.post(`/interview/${interviewId}/finish`);
      setScores(res.interview.scores);
      setFeedback(res.interview.feedback || []);
    } catch (err) {
      setScores({ overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0 });
      setFeedback(['Interview completed']);
    }
    setStage('results');
  };

  const resetInterview = () => {
    stopCamera();
    setStage('setup');
    setSelectedType(null);
    setCurrentQ(0);
    setTimer(0);
    setIsRecording(false);
    setAnswers([]);
    setInterviewId(null);
    setQuestions([]);
    setScores(null);
    setFeedback([]);
    setError('');
  };

  const displayScores = scores || { overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0 };

  return (
    <div className="mi-section">
      <div className="mi-header">
        <div className="mi-header-left">
          <div className="mi-header-icon"><BsCameraVideo /></div>
          <div>
            <h2>Mock Interview</h2>
            <p>Practice with AI-powered interview simulations</p>
          </div>
        </div>
        {stage !== 'setup' && (
          <button className="mi-back-btn" onClick={resetInterview}>
            <BsArrowCounterclockwise /> Start Over
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {stage === 'setup' && (
          <motion.div key="setup" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {/* Interview Types */}
            <div className="mi-types-grid">
              {interviewTypes.map((type) => (
                <motion.div
                  key={type.id}
                  className={`mi-type-card ${selectedType === type.id ? 'selected' : ''}`}
                  onClick={() => setSelectedType(type.id)}
                  whileHover={{ y: -4 }}
                  style={{ '--type-color': type.color }}
                >
                  <div className="mi-type-icon">{type.icon}</div>
                  <h3>{type.title}</h3>
                  <p>{type.desc}</p>
                  <div className="mi-type-meta">
                    <span><BsClockHistory /> {type.duration}</span>
                    <span>{type.questions} Qs</span>
                  </div>
                  {selectedType === type.id && (
                    <div className="mi-type-check"><BsCheckCircleFill /></div>
                  )}
                </motion.div>
              ))}
            </div>

            {selectedType && (
              <motion.div className="mi-start-area" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <div className="mi-camera-preview">
                  <div className="mi-camera-placeholder">
                    <video ref={videoRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px', display: camOn && streamRef.current ? 'block' : 'none' }} />
                    {(!streamRef.current || !camOn) && (
                      <>
                        {camOn ? <BsCameraVideoFill /> : <BsCameraVideoOffFill />}
                        <span>{camOn ? 'Camera Ready' : 'Camera Off'}</span>
                      </>
                    )}
                  </div>
                  <div className="mi-camera-controls">
                    <button className={`mi-ctrl-btn ${micOn ? 'on' : 'off'}`} onClick={() => setMicOn(!micOn)}>
                      {micOn ? <BsMicFill /> : <BsMicMuteFill />}
                    </button>
                    <button className={`mi-ctrl-btn ${camOn ? 'on' : 'off'}`} onClick={() => { setCamOn(!camOn); if (!camOn) startCamera(); else stopCamera(); }}>
                      {camOn ? <BsCameraVideoFill /> : <BsCameraVideoOffFill />}
                    </button>
                  </div>
                </div>
                {error && <div style={{ color: '#ff5252', textAlign: 'center', marginTop: '0.5rem' }}>{error}</div>}
                <button className="mi-begin-btn" onClick={startInterview}>
                  <BsPlayFill /> Begin Interview
                </button>
              </motion.div>
            )}

            {/* Past Interviews */}
            <div className="mi-history">
              <h3>Recent Interviews</h3>
              <div className="mi-history-list">
                {pastInterviews.map((pi, i) => (
                  <div key={i} className="mi-history-item">
                    <div className="mi-history-type">{pi.type}</div>
                    <div className="mi-history-date">{pi.date}</div>
                    <div className="mi-history-score" style={{ color: pi.score >= 80 ? '#00e09e' : pi.score >= 70 ? '#ffd166' : '#ff5252' }}>
                      {pi.score}/100
                    </div>
                    <div className="mi-history-duration">{pi.duration}</div>
                    <div className="mi-history-feedback">{pi.feedback}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {stage === 'interview' && (
          <motion.div key="interview" className="mi-interview-view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mi-interview-top">
              <div className="mi-q-counter">Question {currentQ + 1} of {questions.length}</div>
              <div className="mi-timer-display">
                <div className={`mi-rec-dot ${isRecording ? 'active' : ''}`} />
                {formatTime(timer)}
              </div>
            </div>

            <div className="mi-question-card">
              <div className="mi-q-number">Q{currentQ + 1}</div>
              <p className="mi-question-text">{questions[currentQ]}</p>
            </div>

            <div className="mi-interview-video">
              <video ref={videoRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px' }} />
            </div>

            <div className="mi-interview-actions">
              <div className="mi-interview-controls">
                <button className={`mi-ctrl-btn ${micOn ? 'on' : 'off'}`} onClick={() => setMicOn(!micOn)}>
                  {micOn ? <BsMicFill /> : <BsMicMuteFill />}
                </button>
                <button className={`mi-ctrl-btn ${camOn ? 'on' : 'off'}`} onClick={() => setCamOn(!camOn)}>
                  {camOn ? <BsCameraVideoFill /> : <BsCameraVideoOffFill />}
                </button>
              </div>
              <div className="mi-interview-nav">
                {currentQ < questions.length - 1 ? (
                  <button className="mi-next-btn" onClick={nextQuestion}>
                    Next Question <BsArrowRight />
                  </button>
                ) : (
                  <button className="mi-finish-btn" onClick={endInterview}>
                    <BsStopFill /> Finish Interview
                  </button>
                )}
              </div>
            </div>

            <div className="mi-progress-bar">
              <div className="mi-progress-fill" style={{ width: `${((currentQ + 1) / questions.length) * 100}%` }} />
            </div>
          </motion.div>
        )}

        {stage === 'results' && (
          <motion.div key="results" className="mi-results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mi-results-header">
              <BsTrophy className="mi-results-trophy" />
              <h3>Interview Complete!</h3>
              <p>Here's your performance breakdown</p>
            </div>

            <div className="mi-results-scores">
              <div className="mi-result-main-score">
                <span className="mi-result-num">{displayScores.overall}</span>
                <span className="mi-result-label">Overall Score</span>
              </div>
              {[
                { name: 'Confidence', score: displayScores.confidence },
                { name: 'Clarity', score: displayScores.clarity },
                { name: 'Relevance', score: displayScores.relevance },
                { name: 'Structure', score: displayScores.structure },
              ].map((s, i) => (
                <div key={i} className="mi-result-metric">
                  <div className="mi-result-metric-top">
                    <span>{s.name}</span>
                    <span style={{ color: s.score >= 80 ? '#00e09e' : '#ffd166' }}>{s.score}%</span>
                  </div>
                  <div className="mi-result-bar">
                    <motion.div
                      className="mi-result-bar-fill"
                      initial={{ width: 0 }}
                      animate={{ width: `${s.score}%` }}
                      transition={{ delay: 0.3 + i * 0.15, duration: 0.8 }}
                      style={{ background: s.score >= 80 ? '#00e09e' : '#ffd166' }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mi-results-tips">
              <h4><BsStars /> AI Feedback</h4>
              <ul>
                {feedback.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>

            <button className="mi-retry-btn" onClick={resetInterview}>
              <BsArrowCounterclockwise /> Practice Again
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MockInterview;
