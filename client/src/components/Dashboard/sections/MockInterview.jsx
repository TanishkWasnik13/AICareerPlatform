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
  BsArrowLeft,
  BsCheckCircleFill,
  BsClockHistory,
  BsStars,
  BsLightningCharge,
  BsChatDots,
  BsTrophy,
  BsArrowCounterclockwise,
  BsTrash,
} from 'react-icons/bs';
import api from '../../../utils/api';
import './MockInterview.css';

const interviewTypes = [
  { id: 'behavioral', title: 'Behavioral', desc: 'STAR method, leadership, teamwork', icon: <BsChatDots />, color: '#7c6cf0', duration: '30 min', questions: 10 },
  { id: 'technical', title: 'Technical', desc: 'DSA, system design, coding', icon: <BsLightningCharge />, color: '#00d4cf', duration: '45 min', questions: 8 },
  { id: 'system-design', title: 'System Design', desc: 'Architecture, scalability, trade-offs', icon: <BsStars />, color: '#ff6b9d', duration: '60 min', questions: 5 },
  { id: 'hr', title: 'HR Round', desc: 'Culture fit, salary, expectations', icon: <BsTrophy />, color: '#ffd166', duration: '20 min', questions: 12 },
];

const defaultProctorSignals = {
  faceCount: 0,
  facePresence: false,
  rawFaceCount: 0,
  trackingState: 'searching',
  eyeContactScore: 0,
  movementScore: 0,
  postureScore: 0,
  emotion: 'unknown',
  frameQuality: {
    brightness: 0,
    contrast: 0,
    sharpness: 0,
    overall: 0,
  },
};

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
  const [isFinishing, setIsFinishing] = useState(false);
  const [answeredQs, setAnsweredQs] = useState(new Set());
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [deletingInterviewId, setDeletingInterviewId] = useState(null);
  const [assessment, setAssessment] = useState(null); // full interview object from finishInterview
  const [expandedQ, setExpandedQ] = useState(null); // for per-question accordion
  const [proctoring, setProctoring] = useState({
    warningCount: 0,
    maxWarnings: 3,
    lastMessage: '',
    status: 'normal',
    suspicionScore: 0,
    integrityScore: 100,
    engineStatus: 'waiting',
    signals: defaultProctorSignals,
  });

  const timerRef = useRef(null);
  const videoRef = useRef(null);
  const selfPreviewRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const pendingUploadsRef = useRef([]);
  const proctorIntervalRef = useRef(null);
  const proctorCanvasRef = useRef(null);
  const endingRef = useRef(false);
  const endInterviewRef = useRef(null);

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
        id: i._id,
        type: i.type.charAt(0).toUpperCase() + i.type.slice(1),
        date: new Date(i.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        score: i.scores?.overall || 0,
        duration: `${Math.round((i.duration || 0) / 60)} min`,
        feedback: (i.feedback && i.feedback[0]) || 'Completed',
      })));
    }).catch(() => {});
  }, [stage]);

  const openInterviewDetails = async (id) => {
    if (!id) return;
    setError('');
    setHistoryLoadingId(id);
    try {
      const res = await api.get(`/interview/${id}`);
      setScores(res.interview?.scores || null);
      setFeedback(res.interview?.feedback || []);
      setAssessment(res.interview || null);
      setExpandedQ(null);
      setStage('results');
    } catch (err) {
      setError(err.message || 'Failed to load interview details');
    } finally {
      setHistoryLoadingId(null);
    }
  };

  const deleteInterviewFromHistory = async (id) => {
    if (!id) return;
    const shouldDelete = window.confirm('Delete this interview from history?');
    if (!shouldDelete) return;

    setError('');
    setDeletingInterviewId(id);
    try {
      await api.delete(`/interview/${id}`);
      setPastInterviews((prev) => prev.filter((pi) => pi.id !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete interview');
    } finally {
      setDeletingInterviewId(null);
    }
  };

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      if (proctorIntervalRef.current) {
        clearInterval(proctorIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!streamRef.current) return;

    if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }

    if (selfPreviewRef.current && selfPreviewRef.current.srcObject !== streamRef.current) {
      selfPreviewRef.current.srcObject = streamRef.current;
    }
  }, [stage]);

  const syncCameraFeeds = useCallback((stream) => {
    if (!stream) return;

    [videoRef.current, selfPreviewRef.current].forEach((el) => {
      if (!el) return;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      const playPromise = el.play?.();
      if (playPromise?.catch) {
        playPromise.catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    if (stage !== 'interview' || !streamRef.current) return;

    // Wait one frame so both video elements are mounted before syncing streams.
    const rafId = window.requestAnimationFrame(() => {
      syncCameraFeeds(streamRef.current);
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [stage, syncCameraFeeds]);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      syncCameraFeeds(stream);
      // Ensure the video element has started producing frames before returning.
      const waitForVideoReady = (video, timeout = 3000) => new Promise((resolve) => {
        if (!video) return resolve(false);
        const hasSize = () => video.readyState >= 2 && video.videoWidth && video.videoHeight;
        if (hasSize()) return resolve(true);

        let settled = false;
        const cleanup = () => {
          settled = true;
          video.removeEventListener('loadedmetadata', onReady);
          video.removeEventListener('playing', onReady);
        };
        const onReady = () => {
          if (hasSize() && !settled) {
            cleanup();
            resolve(true);
          }
        };

        video.addEventListener('loadedmetadata', onReady);
        video.addEventListener('playing', onReady);

        // Try to play to kickstart some browsers
        try { video.play?.(); } catch (_) {}

        const start = Date.now();
        (function poll() {
          if (hasSize() && !settled) {
            cleanup();
            return resolve(true);
          }
          if (Date.now() - start > timeout) {
            cleanup();
            return resolve(false);
          }
          requestAnimationFrame(poll);
        }());
      });

      if (videoRef.current) {
        // wait up to 3s for the camera frames to appear
        await waitForVideoReady(videoRef.current, 3000);
      }
    } catch (err) {
      setError('Camera access denied. Please allow camera permissions.');
    }
  }, [syncCameraFeeds]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (selfPreviewRef.current) {
      selfPreviewRef.current.srcObject = null;
    }
  }, []);

  const stopProctoring = useCallback(() => {
    if (proctorIntervalRef.current) {
      clearInterval(proctorIntervalRef.current);
      proctorIntervalRef.current = null;
    }
  }, []);

  const pollInterviewResult = useCallback(async (id, maxMs = 180000) => {
    const started = Date.now();
    while (Date.now() - started < maxMs) {
      try {
        const latest = await api.get(`/interview/${id}`);
        if (latest?.interview?.status === 'completed') {
          return latest.interview;
        }
      } catch (_) {
        // Keep polling through transient errors.
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    return null;
  }, []);

  const startProctoring = useCallback((id) => {
    stopProctoring();
    const captureOnce = async () => {
      if (!videoRef.current || !id || endingRef.current) return;

      const video = videoRef.current;
      const ensureFrame = async (waitMs = 1500) => {
        const hasFrame = () => video && video.readyState >= 2 && video.videoWidth && video.videoHeight;
        if (hasFrame()) return true;
        // Prefer requestVideoFrameCallback when available
        if (typeof video.requestVideoFrameCallback === 'function') {
          return new Promise((resolve) => {
            let done = false;
            try {
              video.requestVideoFrameCallback(() => { done = true; resolve(true); });
            } catch (_) {
              // fallback to polling
            }
            setTimeout(() => { if (!done) resolve(hasFrame()); }, waitMs);
          });
        }
        // Poll until timeout
        const start = Date.now();
        return new Promise((resolve) => {
          (function poll() {
            if (hasFrame()) return resolve(true);
            if (Date.now() - start > waitMs) return resolve(false);
            requestAnimationFrame(poll);
          }());
        });
      };

      const gotFrame = await ensureFrame(1500);
      if (!gotFrame) {
        setProctoring((prev) => ({
          ...prev,
          engineStatus: 'waiting',
          lastMessage: prev.lastMessage || 'Waiting for camera frames before OpenCV analysis starts.',
        }));
        return;
      }

      if (!proctorCanvasRef.current) {
        proctorCanvasRef.current = document.createElement('canvas');
      }

      const canvas = proctorCanvasRef.current;
      const targetWidth = Math.min(640, Math.max(480, video.videoWidth || 640));
      const aspectRatio = (video.videoHeight || 480) / Math.max(video.videoWidth || 640, 1);
      canvas.width = targetWidth;
      canvas.height = Math.max(360, Math.round(targetWidth * aspectRatio));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frameData = canvas.toDataURL('image/jpeg', 0.75);

      try {
        setProctoring((prev) => ({ ...prev, engineStatus: 'analyzing' }));
        const res = await api.post(`/interview/${id}/proctor`, { frameData });
        const analysis = res.analysis || {};
        const engineAvailable = analysis.engineAvailable !== false;

        setProctoring((prev) => ({
          ...prev,
          warningCount: res.warningCount ?? prev.warningCount,
          maxWarnings: res.maxWarnings ?? prev.maxWarnings,
          engineStatus: engineAvailable ? 'active' : 'unavailable',
          status: analysis.proctoring?.status || prev.status,
          suspicionScore: analysis.proctoring?.suspicionScore ?? prev.suspicionScore,
          integrityScore: analysis.proctoring?.integrityScore ?? prev.integrityScore,
          lastMessage: res.warningIssued
            ? res.message || 'Please stay visible and maintain a stable posture.'
            : engineAvailable
              ? 'OpenCV video analysis active.'
              : 'OpenCV service is unavailable. Check the ML server.',
          signals: analysis.signals || prev.signals || defaultProctorSignals,
        }));

        if (res.action === 'terminate') {
          setError(res.message || 'Interview ended under proctoring policy.');
          endInterviewRef.current?.(true);
        }
      } catch (err) {
        setProctoring((prev) => ({
          ...prev,
          engineStatus: 'unavailable',
          status: 'unavailable',
          lastMessage: err.message || 'OpenCV proctoring endpoint is unavailable.',
          signals: prev.signals || defaultProctorSignals,
        }));
      }
    };

    window.setTimeout(captureOnce, 900);
    window.setTimeout(captureOnce, 2200);
    proctorIntervalRef.current = setInterval(captureOnce, 3000);
  }, [stopProctoring]);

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
      pendingUploadsRef.current = [];
      setInterviewId(res.interview._id);
      setQuestions(res.interview.questions.map(q => q.text));
      await startCamera();
      setStage('interview');
      setIsRecording(true);
      startRecording();
      startProctoring(res.interview._id);
      setTimer(0);
      setCurrentQ(0);
      setAnswers([]);
      setProctoring({
        warningCount: 0,
        maxWarnings: 3,
        lastMessage: '',
        status: 'normal',
        suspicionScore: 0,
        integrityScore: 100,
        engineStatus: 'waiting',
        signals: defaultProctorSignals,
      });
    } catch (err) {
      setError(err.message || 'Failed to start interview');
    }
  };

  const queueAnswerUpload = (qIndex, videoBlob, duration) => {
    if (!videoBlob || !interviewId) return Promise.resolve();
    const formData = new FormData();
    formData.append('video', videoBlob, `answer_${qIndex}.webm`);
    formData.append('duration', String(duration));
    const p = api
      .upload(`/interview/${interviewId}/upload/${qIndex}`, formData)
      .then(() => console.log(`Q${qIndex + 1} uploaded successfully`))
      .catch((err) => {
        console.error(`Q${qIndex + 1} upload failed:`, err);
        throw err;
      });
    pendingUploadsRef.current.push(p);
    return p;
  };

  const nextQuestion = async () => {
    // Stop recording this answer, upload it in background
    const videoBlob = await stopRecording();
    setAnswers(prev => [...prev, { question: questions[currentQ], time: timer }]);
    setAnsweredQs(prev => new Set([...prev, currentQ]));
    queueAnswerUpload(currentQ, videoBlob, timer);

    if (currentQ < questions.length - 1) {
      setCurrentQ(currentQ + 1);
      setTimer(0);
      startRecording();
    } else {
      await endInterview();
    }
  };

  const previousQuestion = async () => {
    // Stop recording current answer, save it in background
    const videoBlob = await stopRecording();
    if (videoBlob) {
      setAnsweredQs(prev => new Set([...prev, currentQ]));
      queueAnswerUpload(currentQ, videoBlob, timer);
    }

    if (currentQ > 0) {
      setCurrentQ(currentQ - 1);
      setTimer(0);
      startRecording();
    }
  };

  const endInterview = async (wasPolicyTerminated = false) => {
    if (endingRef.current) return;
    endingRef.current = true;
    const videoBlob = await stopRecording();
    clearInterval(timerRef.current);
    setIsRecording(false);
    stopProctoring();
    stopCamera();
    setIsFinishing(true);
    setStage('finishing');

    // Upload last answer in background
    if (videoBlob && interviewId) {
      setAnsweredQs(prev => new Set([...prev, currentQ]));
      queueAnswerUpload(currentQ, videoBlob, timer);
    }

    // Wait until every clip is transcribed server-side before running local assessment.
    try {
      await Promise.all(pendingUploadsRef.current);
    } catch {
      /* individual errors logged in queueAnswerUpload; still attempt finish */
    }
    pendingUploadsRef.current = [];

    try {
      try {
        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 180000)
        );
        const res = await Promise.race([
          api.post(`/interview/${interviewId}/finish`),
          timeout,
        ]);
        setScores(res.interview.scores);
        setFeedback(res.interview.feedback || []);
        setAssessment(res.interview); // store full assessment
      } catch (err) {
        // On timeout, fetch latest stored interview result (finish usually continues server-side).
        const latest = await pollInterviewResult(interviewId);
        if (latest) {
          setScores(latest.scores || { overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0 });
          setFeedback(latest.feedback || []);
          setAssessment(latest);
        } else {
          setScores({ overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0 });
          setFeedback([
            wasPolicyTerminated
              ? 'Interview was terminated due to proctoring policy violations.'
              : 'Interview completed. Assessment is still processing; please reopen this interview from history shortly.',
          ]);
        }
      }
      setIsFinishing(false);
      setStage('results');
    } finally {
      endingRef.current = false;
    }
  };

  useEffect(() => {
    endInterviewRef.current = endInterview;
  }, [endInterview]);

  useEffect(() => {
    if (
      stage !== 'results' ||
      !assessment?._id ||
      assessment?.aiEnhancementStatus !== 'pending'
    ) {
      return undefined;
    }

    let cancelled = false;
    let attempts = 0;
    let timeoutId = null;

    const pollEnhancement = async () => {
      if (cancelled) return;
      attempts += 1;
      try {
        const latest = await api.get(`/interview/${assessment._id}`);
        const next = latest?.interview;
        if (!cancelled && next) {
          if (next.assessmentSource === 'gemini' || next.aiEnhancementStatus !== 'pending') {
            setScores(next.scores || null);
            setFeedback(next.feedback || []);
            setAssessment(next);
            return;
          }
        }
      } catch (_) {
        // Keep the local report visible through transient polling failures.
      }

      if (!cancelled && attempts < 12) {
        timeoutId = window.setTimeout(pollEnhancement, 6000);
      }
    };

    timeoutId = window.setTimeout(pollEnhancement, 6000);

    return () => {
      cancelled = true;
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, [stage, assessment?._id, assessment?.aiEnhancementStatus]);

  const resetInterview = () => {
    stopProctoring();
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
    setAssessment(null);
    setExpandedQ(null);
    setAnsweredQs(new Set());
    setIsFinishing(false);
    setFeedback([]);
    setProctoring({
      warningCount: 0,
      maxWarnings: 3,
      lastMessage: '',
      status: 'normal',
      suspicionScore: 0,
      integrityScore: 100,
      engineStatus: 'waiting',
      signals: defaultProctorSignals,
    });
    setError('');
    pendingUploadsRef.current = [];
    endingRef.current = false;
  };

  const displayScores = scores || { overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0, technicalDepth: 0, communication: 0 };
  const proctorSignals = proctoring.signals || defaultProctorSignals;
  const faceLabel = proctorSignals.trackingState === 'recent'
    ? 'Detected recently'
    : proctorSignals.facePresence
      ? 'Detected'
      : 'Not detected';
  const rawFaceCount = proctorSignals.rawFaceCount ?? proctorSignals.faceCount ?? 0;
  const qualityScore = proctorSignals.frameQuality?.overall ?? 0;
  const proctorWarn =
    proctoring.warningCount > 0 ||
    ['warning', 'strong_warning', 'review_flag'].includes(proctoring.status);

  return (
    <div className="mi-section">
      <div className="mi-header">
        <div className="mi-header-left">
          <div className="mi-header-icon"><BsCameraVideo /></div>
          <div>
            <h2>Mock Interview</h2>
            <p>Practice with proctored interviews and internal evaluation</p>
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
                    <button
                      className={`mi-ctrl-btn ${micOn ? 'on' : 'off'}`}
                      onClick={() => {
                        const nextMicOn = !micOn;
                        setMicOn(nextMicOn);
                        if (streamRef.current) {
                          streamRef.current.getAudioTracks().forEach((track) => {
                            track.enabled = nextMicOn;
                          });
                        }
                      }}
                    >
                      {micOn ? <BsMicFill /> : <BsMicMuteFill />}
                    </button>
                    <button className={`mi-ctrl-btn ${camOn ? 'on' : 'off'}`} onClick={() => { const nextCamOn = !camOn; setCamOn(nextCamOn); if (nextCamOn) startCamera(); else stopCamera(); }}>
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
                {pastInterviews.length === 0 && (
                  <div className="mi-history-empty">No interviews yet. Complete one mock interview to see history.</div>
                )}
                {pastInterviews.map((pi, i) => (
                  <div
                    key={pi.id || i}
                    className="mi-history-item"
                    onClick={() => openInterviewDetails(pi.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openInterviewDetails(pi.id);
                      }
                    }}
                    aria-label={`View details for ${pi.type} interview`}
                  >
                    <div className="mi-history-type">{pi.type}</div>
                    <div className="mi-history-date">{pi.date}</div>
                    <div className="mi-history-score" style={{ color: pi.score >= 80 ? '#00e09e' : pi.score >= 70 ? '#ffd166' : '#ff5252' }}>
                      {pi.score}/100
                    </div>
                    <div className="mi-history-duration">{pi.duration}</div>
                    <div className="mi-history-feedback">{pi.feedback}</div>
                    <div className="mi-history-actions">
                      {historyLoadingId === pi.id && <span className="mi-history-loading">Loading...</span>}
                      <button
                        className="mi-history-delete-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          deleteInterviewFromHistory(pi.id);
                        }}
                        aria-label={`Delete ${pi.type} interview`}
                        title="Delete interview"
                        disabled={deletingInterviewId === pi.id}
                      >
                        {deletingInterviewId === pi.id ? '...' : <BsTrash />}
                      </button>
                    </div>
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

            <div className={`mi-proctor-banner ${proctorWarn ? 'warn' : ''}`}>
              <span>
                OpenCV: {proctoring.engineStatus || 'waiting'} | Proctoring: {proctoring.status || 'normal'} | Suspicion {typeof proctoring.suspicionScore === 'number' ? proctoring.suspicionScore.toFixed(2) : '0.00'} | Integrity {typeof proctoring.integrityScore === 'number' ? `${proctoring.integrityScore}%` : '100%'}
              </span>
              <span>
                Face: {faceLabel} ({proctorSignals.faceCount || 0})
                {' | '}Multiple Faces: {rawFaceCount > 1 ? 'Yes' : 'No'}
                {' | '}Eye Contact: {Math.round(proctorSignals.eyeContactScore || 0)}%
                {' | '}Movement: {Math.round(proctorSignals.movementScore || 0)}%
                {' | '}Posture: {Math.round(proctorSignals.postureScore || 0)}%
                {' | '}Quality: {Math.round(qualityScore)}%
              </span>
            </div>

            {proctoring.lastMessage && (
              <div className="mi-proctor-note">{proctoring.lastMessage}</div>
            )}

            <div className="mi-question-card">
              <div className="mi-q-number">Q{currentQ + 1}</div>
              <p className="mi-question-text">{questions[currentQ]}</p>
            </div>

            <div className="mi-interview-video">
              <video ref={videoRef} autoPlay muted playsInline className="mi-interview-main-video" />
              <div className="mi-self-preview-corner" aria-label="Your live camera preview">
                <video ref={selfPreviewRef} autoPlay muted playsInline className="mi-self-preview-video" />
                <span className="mi-self-preview-label">You</span>
              </div>
            </div>

            <div className="mi-interview-actions">
              <div className="mi-interview-controls">
                <button
                  className={`mi-ctrl-btn ${micOn ? 'on' : 'off'}`}
                  onClick={() => {
                    const nextMicOn = !micOn;
                    setMicOn(nextMicOn);
                    if (streamRef.current) {
                      streamRef.current.getAudioTracks().forEach((track) => {
                        track.enabled = nextMicOn;
                      });
                    }
                  }}
                >
                  {micOn ? <BsMicFill /> : <BsMicMuteFill />}
                </button>
                <button
                  className={`mi-ctrl-btn ${camOn ? 'on' : 'off'}`}
                  onClick={() => {
                    const nextCamOn = !camOn;
                    setCamOn(nextCamOn);
                    if (streamRef.current) {
                      streamRef.current.getVideoTracks().forEach((track) => {
                        track.enabled = nextCamOn;
                      });
                    }
                  }}
                >
                  {camOn ? <BsCameraVideoFill /> : <BsCameraVideoOffFill />}
                </button>
              </div>
              <div className="mi-interview-nav">
                {currentQ > 0 && (
                  <button className="mi-next-btn" onClick={previousQuestion} style={{ marginRight: '0.5rem', background: 'rgba(124,108,240,0.15)', color: '#7c6cf0' }}>
                    <BsArrowLeft /> Previous
                  </button>
                )}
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

        {stage === 'finishing' && (
          <motion.div key="finishing" className="mi-results" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mi-results-header" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
              <div className="mi-rec-dot active" style={{ width: '20px', height: '20px', margin: '0 auto 1.5rem' }} />
              <h3>Generating Your Assessment...</h3>
              <p style={{ color: '#888', marginTop: '0.5rem' }}>The internal evaluation engine is scoring your answers.</p>
            </div>
          </motion.div>
        )}

        {stage === 'results' && (
          <motion.div key="results" className="mi-results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            {/* Header */}
            <div className="mi-results-header">
              <BsTrophy className="mi-results-trophy" />
              <h3>Interview Assessment Report</h3>
              <p>Internal assessment of your {assessment?.type || selectedType?.id} interview</p>
                {typeof assessment?.scores?.integrityScore === 'number' && (
                  <p style={{ color: '#ffd166', marginTop: '0.35rem' }}>
                    Final score includes a proctoring integrity adjustment.
                  </p>
                )}
            </div>

            {assessment?.assessmentSource === 'local' && (
              <div
                className="mi-results-tips"
                style={{
                  background: 'rgba(0,224,158,0.07)',
                  borderLeft: '3px solid #00e09e',
                  marginBottom: '1rem',
                }}
              >
                <h4 style={{ color: '#00e09e', margin: '0 0 0.5rem' }}>Internal evaluation system</h4>
                <p style={{ color: '#c8c8c8', margin: 0, lineHeight: 1.6, fontSize: '0.9rem' }}>
                  Assessment generated using the primary local scoring engine. Gemini enhancement is optional and may update this report when available.
                </p>
              </div>
            )}

            {assessment?.assessmentSource === 'gemini' && (
              <div className="mi-results-tips" style={{ background: 'rgba(124,108,240,0.08)', borderLeft: '3px solid #7c6cf0', marginBottom: '1rem' }}>
                <h4 style={{ color: '#b0a6ff', margin: '0 0 0.5rem' }}>Enhanced assessment</h4>
                <p style={{ color: '#c8c8e8', margin: 0, lineHeight: 1.6, fontSize: '0.9rem' }}>
                  This report includes the internal evaluation plus optional Gemini feedback.
                </p>
              </div>
            )}

            {/* Overall + dimension scores */}
            <div className="mi-results-scores">
              <div className="mi-result-main-score">
                <span className="mi-result-num" style={{ color: displayScores.overall >= 75 ? '#00e09e' : displayScores.overall >= 50 ? '#ffd166' : '#ff6b9d' }}>
                  {displayScores.overall}
                </span>
                <span className="mi-result-label">Overall Score</span>
                <span style={{ fontSize: '0.75rem', color: '#888', marginTop: '0.25rem' }}>
                  {displayScores.overall >= 80 ? '🌟 Excellent' : displayScores.overall >= 65 ? '👍 Good' : displayScores.overall >= 50 ? '📈 Developing' : '💪 Needs Work'}
                </span>
              </div>
              {[
                { name: 'Confidence', score: displayScores.confidence, key: 'confidence' },
                { name: 'Clarity', score: displayScores.clarity, key: 'clarity' },
                { name: 'Relevance', score: displayScores.relevance, key: 'relevance' },
                { name: 'Structure', score: displayScores.structure, key: 'structure' },
                { name: 'Technical Depth', score: displayScores.technicalDepth || 0, key: 'technicalDepth' },
                { name: 'Communication', score: displayScores.communication || 0, key: 'communication' },
              ].map((s, i) => (
                <div key={i} className="mi-result-metric">
                  <div className="mi-result-metric-top">
                    <span>{s.name}</span>
                    <span style={{ color: s.score >= 80 ? '#00e09e' : s.score >= 55 ? '#ffd166' : '#ff6b9d' }}>{s.score}%</span>
                  </div>
                  <div className="mi-result-bar">
                    <motion.div
                      className="mi-result-bar-fill"
                      initial={{ width: 0 }}
                      animate={{ width: `${s.score}%` }}
                      transition={{ delay: 0.2 + i * 0.1, duration: 0.7 }}
                      style={{ background: s.score >= 80 ? '#00e09e' : s.score >= 55 ? '#ffd166' : '#ff6b9d' }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Assessment Summary */}
            {assessment?.overallSummary && (
              <div className="mi-results-tips" style={{ background: 'rgba(124,108,240,0.08)', borderLeft: '3px solid #7c6cf0' }}>
                <h4><BsStars /> Assessment Summary</h4>
                <p style={{ color: '#c8c8e8', lineHeight: 1.7 }}>{assessment.overallSummary}</p>
              </div>
            )}

            {/* Strengths & Areas to Improve */}
            {(() => {
              const strengths =
                (assessment?.strengths && assessment.strengths.length > 0
                  ? assessment.strengths
                  : null) ||
                (feedback.length > 0
                  ? feedback.filter((_, i) => i < Math.ceil(feedback.length / 2))
                  : []);
              const improvements =
                (assessment?.workOn && assessment.workOn.length > 0
                  ? assessment.workOn
                  : null) ||
                (feedback.length > 0
                  ? feedback.filter((_, i) => i >= Math.ceil(feedback.length / 2))
                  : []);
              if (!strengths.length && !improvements.length) return null;
              return (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', margin: '1rem 0' }}>
                  <div className="mi-results-tips" style={{ background: 'rgba(0,224,158,0.06)', borderLeft: '3px solid #00e09e' }}>
                    <h4 style={{ color: '#00e09e' }}>✅ Strengths</h4>
                    <ul>{strengths.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                  <div className="mi-results-tips" style={{ background: 'rgba(255,107,157,0.06)', borderLeft: '3px solid #ff6b9d' }}>
                    <h4 style={{ color: '#ff6b9d' }}>🎯 Work On</h4>
                    <ul>{improvements.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                </div>
              );
            })()}

            {/* Per-question breakdown */}
            {assessment?.questions?.length > 0 && (
              <div className="mi-results-tips">
                <h4><BsClockHistory /> Per-Question Breakdown</h4>
                {assessment.questions.map((q, i) => (
                  <div key={i} style={{ marginBottom: '0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: '10px', overflow: 'hidden' }}>
                    <button
                      onClick={() => setExpandedQ(expandedQ === i ? null : i)}
                      style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#e0e0f0' }}
                    >
                      <span style={{ fontWeight: 500 }}>Q{i + 1}: {q.text.length > 70 ? q.text.slice(0, 70) + '…' : q.text}</span>
                      <span style={{ fontSize: '0.8rem', color: q.answer?.scores?.relevance >= 70 ? '#00e09e' : '#ffd166', whiteSpace: 'nowrap', marginLeft: '1rem' }}>
                        {q.answer?.scores && typeof q.answer.scores.relevance === 'number'
                          ? `${Math.round((Object.values(q.answer.scores).reduce((a, b) => a + b, 0) / 6))}%`
                          : 'Pending'}
                        {expandedQ === i ? ' ▲' : ' ▼'}
                      </span>
                    </button>
                    {expandedQ === i && (
                      <div style={{ padding: '0 1rem 1rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        {q.answer?.transcription && (
                          <p style={{ color: '#94a3b8', fontSize: '0.85rem', margin: '0.75rem 0', fontStyle: 'italic' }}>
                            "{q.answer.transcription.slice(0, 200)}{q.answer.transcription.length > 200 ? '…' : ''}"
                          </p>
                        )}
                        {q.answer?.scores && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                            {Object.entries(q.answer.scores).map(([key, val]) => (
                              <span key={key} style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '20px', background: val >= 75 ? 'rgba(0,224,158,0.15)' : 'rgba(255,209,102,0.15)', color: val >= 75 ? '#00e09e' : '#ffd166' }}>
                                {key}: {val}
                              </span>
                            ))}
                          </div>
                        )}
                        {q.answer?.nonVerbal && (
                          <div style={{ marginBottom: '0.6rem' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.45rem' }}>
                              {[
                                ['Eye Contact', q.answer.nonVerbal.eyeContact],
                                ['Posture', q.answer.nonVerbal.posture],
                                ['Expression', q.answer.nonVerbal.facialExpression],
                                ['Movement Stability', q.answer.nonVerbal.gestures],
                                ['Presence', q.answer.nonVerbal.overallPresence],
                              ].map(([label, val]) => (
                                <span key={label} style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '20px', background: (val || 0) >= 70 ? 'rgba(0,224,158,0.15)' : 'rgba(255,209,102,0.15)', color: (val || 0) >= 70 ? '#00e09e' : '#ffd166' }}>
                                  {label}: {Math.round(val || 0)}
                                </span>
                              ))}
                            </div>
                            {q.answer.nonVerbal.observations?.length > 0 && (
                              <ul style={{ margin: 0, paddingLeft: '1.2rem', color: '#94a3b8', fontSize: '0.83rem', lineHeight: 1.6 }}>
                                {q.answer.nonVerbal.observations.map((item, ni) => <li key={ni}>{item}</li>)}
                              </ul>
                            )}
                          </div>
                        )}
                        {q.answer?.feedback?.length > 0 && (
                          <ul style={{ margin: 0, paddingLeft: '1.2rem', color: '#94a3b8', fontSize: '0.83rem', lineHeight: 1.6 }}>
                            {q.answer.feedback.map((f, fi) => <li key={fi}>{f}</li>)}
                          </ul>
                        )}
                        {!q.answer && <p style={{ color: '#666', fontSize: '0.85rem' }}>This question was not answered.</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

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
