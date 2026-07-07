const Interview = require("../models/Interview");
const path = require("path");
const fs = require("fs");

const extractAudio = require("../utils/audioExtractor");
const whisperTranscribe = require("../utils/whisperTranscribe");
const {
  generateBatchInterviewAssessment,
  generateLocalInterviewAssessment,
} = require("../utils/geminiEvaluator");
const { awardPointsWithActivity } = require("../utils/engagement");
const {
  analyzeProctorFrame,
  analyzeRecordedVideoWithOpenCV,
} = require("../utils/proctorAnalyzer");

// Question banks per type imported from local generation array
const questionBanks = require("../utils/questionBanks");

const TRANSCRIPTION_UNAVAILABLE =
  "[Transcription unavailable — speech could not be processed]";
const PROCTOR_WARNING_LIMIT = 3;
const PROCTOR_WARNING_COOLDOWN_MS = 15000;

function transcriptionIsUsable(t) {
  if (!t || typeof t !== "string") return false;
  const s = t.trim();
  if (s.length < 2) return false;
  if (s.startsWith("[Transcription unavailable")) return false;
  return true;
}

function normalizeQuestionText(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.?!]+$/, "")
    .toLowerCase();
}

function pickUniqueQuestions(bank, count) {
  const seen = new Set();
  const unique = [];

  for (const question of bank) {
    const normalized = normalizeQuestionText(question);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    unique.push(question.trim());
  }

  for (let i = unique.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }

  return unique.slice(0, Math.min(count, unique.length));
}

// @desc    Start a new interview session
// @route   POST /api/interview/start
// @access  Private
exports.startInterview = async (req, res) => {
  try {
    const { type, role } = req.body;
    const validTypes = Object.keys(questionBanks);
    if (!type || !validTypes.includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid interview type" });
    }

    const count = type === "system-design" ? 5 : type === "technical" ? 8 : type === "hr" ? 12 : 10;

    // Use a unique randomized subset from the generated question bank.
    const bank = questionBanks[type] || [];
    const questionTexts = pickUniqueQuestions(bank, count);

    const interview = await Interview.create({
      user: req.user.id,
      type,
      questions: questionTexts.map((text) => ({ text, videoPath: "", duration: 0 })),
      proctoring: {
        warnings: 0,
        terminated: false,
        violations: [],
      },
    });

    res.status(201).json({
      success: true,
      interview: {
        _id: interview._id,
        type: interview.type,
        questions: interview.questions.map((q) => ({
          _id: q._id,
          text: q.text,
        })),
      },
    });
  } catch (error) {
    console.error("Start interview error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// @desc    Analyze proctoring frame during interview
// @route   POST /api/interview/:id/proctor
// @access  Private
exports.proctorFrame = async (req, res) => {
  try {
    const { frameData } = req.body;
    if (!frameData || typeof frameData !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "Missing frame data" });
    }

    const interview = await Interview.findOne({
      _id: req.params.id,
      user: req.user.id,
    });
    if (!interview) {
      return res
        .status(404)
        .json({ success: false, message: "Interview not found" });
    }

    if (interview.status !== "in-progress") {
      return res.json({
        success: true,
        action: "continue",
        warningIssued: false,
        warningCount: interview.proctoring?.warnings || 0,
        maxWarnings: PROCTOR_WARNING_LIMIT,
        message: "Interview already completed",
        analysis: null,
      });
    }

    const analysis = await analyzeProctorFrame({
      frameData,
      sessionKey: `${interview._id}:${req.user.id}`,
    });

    if (!interview.proctoring) {
      interview.proctoring = {
        warnings: 0,
        terminated: false,
        violations: [],
      };
    }

    const reasons = analysis?.suspiciousReasons || [];
    const proctoring = analysis?.proctoring || {};
    const status = proctoring.status || (reasons.length > 0 ? "warning" : "normal");
    const warningStatus = ["warning", "strong_warning", "review_flag"].includes(status);
    const now = new Date();
    const lastWarningAt = interview.proctoring.lastWarningAt
      ? new Date(interview.proctoring.lastWarningAt)
      : null;
    const warningIssued =
      warningStatus &&
      (!lastWarningAt || now.getTime() - lastWarningAt.getTime() >= PROCTOR_WARNING_COOLDOWN_MS);

    interview.proctoring.warnings = warningIssued
      ? (interview.proctoring.warnings || 0) + 1
      : interview.proctoring.warnings || 0;
    if (warningIssued) {
      interview.proctoring.lastWarningAt = now;
    }
    interview.proctoring.suspicionScore = proctoring.suspicionScore ?? interview.proctoring.suspicionScore ?? 0;
    interview.proctoring.integrityScore = proctoring.integrityScore ?? interview.proctoring.integrityScore ?? 100;
    interview.proctoring.status = status;
    interview.proctoring.lastSeenAt = now;
    interview.proctoring.lastSignals = analysis.signals || interview.proctoring.lastSignals || {};

    if (reasons.length > 0) {
      interview.proctoring.violations.push({
        at: now,
        reasons,
        signals: analysis.signals || {},
      });
    }

    const shouldTerminate =
      warningIssued && (interview.proctoring.warnings || 0) >= PROCTOR_WARNING_LIMIT;
    if (shouldTerminate) {
      interview.proctoring.terminated = true;
      interview.proctoring.terminatedAt = now;
      interview.proctoring.terminateReason =
        reasons.length > 0
          ? `Proctoring policy limit reached: ${reasons.join(", ")}`
          : "Proctoring policy limit reached";
    }

    await interview.save();

    return res.json({
      success: true,
      action: shouldTerminate ? "terminate" : "continue",
      warningIssued,
      warningCount: interview.proctoring.warnings || 0,
      maxWarnings: PROCTOR_WARNING_LIMIT,
      message:
        shouldTerminate
          ? "Interview ended under proctoring policy. Please contact support if this was a setup issue."
          : status === "strong_warning"
          ? "Please stay in frame and reduce movement."
          : status === "review_flag"
            ? "Proctoring signals are being flagged for review."
            : status === "unavailable"
              ? "OpenCV proctoring service is unavailable. Check the ML server."
              : warningIssued
              ? "Please stay in frame and maintain a stable posture."
              : "Proctoring active",
      analysis,
    });
  } catch (error) {
    console.error("Proctor frame error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Proctoring analysis failed" });
  }
};


// @desc    Upload video answer for a question
// @route   POST /api/interview/:id/upload/:questionIndex
// @access  Private
exports.uploadAnswer = async (req, res) => {
  let videoPath = null;
  let audioPath = null;

  try {
    if (!req.file) {
      return res
        .status(400)
        .json({ success: false, message: "No video file uploaded" });
    }

    // Use the path provided by multer for the uploaded file
    videoPath = req.file.path || (req.file.destination ? require('path').join(req.file.destination, req.file.filename) : null);
    if (!videoPath) {
      return res.status(500).json({ success: false, message: 'Uploaded file path not available' });
    }

    const interview = await Interview.findOne({
      _id: req.params.id,
      user: req.user.id,
    });
    if (!interview)
      return res
        .status(404)
        .json({ success: false, message: "Interview not found" });

    if (interview.status !== "in-progress") {
      return res.status(409).json({
        success: false,
        message: "Interview session is no longer active",
      });
    }

    if (interview.proctoring?.terminated) {
      return res.status(409).json({
        success: false,
        message: "Interview ended under proctoring policy",
      });
    }

    const qIndex = parseInt(req.params.questionIndex);
    const question = interview.questions[qIndex];
    if (!question)
      return res
        .status(404)
        .json({ success: false, message: "Question not found" });

    // Build audioPath next to video file with .wav extension
    const path = require('path');
    audioPath = path.join(path.dirname(videoPath), path.basename(videoPath, path.extname(videoPath)) + '.wav');

    // Save video path and duration
    question.videoPath = videoPath;
    question.duration = parseInt(req.body.duration) || 0;

    console.log(`[Interview ${interview._id}] Processing Q${qIndex + 1}: "${question.text.substring(0, 50)}..."`);

    let transcription = "";
    let recordedVideoAnalysis = null;

    try {
      recordedVideoAnalysis = await analyzeRecordedVideoWithOpenCV({
        videoPath,
        sessionKey: `${interview._id}:${req.user.id}:q${qIndex}`,
        frameCount: 5,
      });
    } catch (videoErr) {
      console.warn(
        `[Interview ${interview._id}] OpenCV recorded video analysis failed:`,
        videoErr.message || videoErr,
      );
      recordedVideoAnalysis = {
        available: false,
        nonVerbal: {
          eyeContact: 0,
          posture: 0,
          facialExpression: 0,
          gestures: 0,
          overallPresence: 0,
          observations: ["OpenCV video analysis was unavailable for this answer."],
        },
      };
    }

    try {
      console.log(`[Interview ${interview._id}] Extracting audio...`);
      await extractAudio(videoPath, audioPath);
    } catch (audioErr) {
      console.error(`[Interview ${interview._id}] ffmpeg audio extract failed:`, audioErr.message);
      transcription =
        "[Transcription unavailable — could not extract audio from the recording. Check microphone + that ffmpeg can read WebM.]";
    }

    if (!transcription) {
      try {
        console.log(`[Interview ${interview._id}] Transcribing with Whisper...`);
        const whisperResult = await whisperTranscribe(audioPath);
        transcription = (whisperResult.transcription || "").trim();
        if (!transcription) {
          transcription = TRANSCRIPTION_UNAVAILABLE;
        } else {
          console.log(
            `[Interview ${interview._id}] Transcription: "${transcription.substring(0, 100)}..."`,
          );
        }
      } catch (transcribeErr) {
        console.error(
          `[Interview ${interview._id}] Whisper transcription failed:`,
          transcribeErr.message,
        );
        transcription =
          transcribeErr.message && transcribeErr.message.includes("Whisper service unreachable")
            ? `${TRANSCRIPTION_UNAVAILABLE} ${transcribeErr.message}`
            : TRANSCRIPTION_UNAVAILABLE;
      }
    }

    // Save transcription now. The local assessment engine runs at finish; Gemini
    // can optionally enhance the saved report in the background.

    // ── STEP 3: Save transcription (evaluation at /finish) ─────────
    question.answer = {
      transcription,
      scores: {
        confidence: 0,
        clarity: 0,
        relevance: 0,
        structure: 0,
        technicalDepth: 0,
        communication: 0,
      },
      feedback: [],
      overallImpression: "",
      nonVerbal: recordedVideoAnalysis?.nonVerbal || {},
    };

    if (recordedVideoAnalysis?.signals) {
      if (!interview.proctoring) {
        interview.proctoring = {
          warnings: 0,
          terminated: false,
          violations: [],
        };
      }
      interview.proctoring.lastSignals = recordedVideoAnalysis.signals;
      interview.proctoring.lastSeenAt = new Date();
      if (recordedVideoAnalysis.available && recordedVideoAnalysis.nonVerbal) {
        const recordedIntegrity = Math.max(
          0,
          Math.min(100, Math.round(recordedVideoAnalysis.nonVerbal.overallPresence ?? 100)),
        );
        interview.proctoring.integrityScore = Math.min(
          Math.round(interview.proctoring.integrityScore ?? 100),
          recordedIntegrity,
        );
        if (recordedIntegrity < 55) {
          interview.proctoring.status = "warning";
        }
      }

      if (recordedVideoAnalysis.suspiciousReasons?.length) {
        interview.proctoring.violations.push({
          at: new Date(),
          reasons: recordedVideoAnalysis.suspiciousReasons,
          signals: recordedVideoAnalysis.signals,
        });
      }
    }

    await interview.save();

    // ── Cleanup files ──────────────────────────────────────────────
    safeDelete(videoPath);
    safeDelete(audioPath);
    question.videoPath = "";

    res.json({
      success: true,
      transcription,
      scores: question.answer.scores,
      feedback: [],
      nonVerbal: question.answer.nonVerbal || null,
      videoAnalysis: recordedVideoAnalysis,
    });
  } catch (error) {
    console.error("Upload answer error:", error);

    // Cleanup on error
    safeDelete(videoPath);
    safeDelete(audioPath);

    res.status(500).json({
      success: false,
      message: "Processing failed",
    });
  }
};

// @desc    Finish interview and get aggregated scores
// @route   POST /api/interview/:id/finish
// @access  Private
exports.finishInterview = async (req, res) => {
  try {
    let interview = await Interview.findOne({
      _id: req.params.id,
      user: req.user.id,
    });
    if (!interview)
      return res
        .status(404)
        .json({ success: false, message: "Interview not found" });

    if (interview.status === "completed") {
      return res.json({ success: true, interview });
    }

    // If uploads are still being processed, poll briefly (client normally awaits uploads first)
    const expectAnswers = interview.questions.length;
    if (expectAnswers > 0) {
      for (let attempt = 0; attempt < 60; attempt++) {
        const withAnswer = interview.questions.filter((q) => q.answer).length;
        if (withAnswer >= expectAnswers) break;
        await new Promise((r) => setTimeout(r, 2000));
        interview = await Interview.findOne({
          _id: req.params.id,
          user: req.user.id,
        });
        if (!interview) {
          return res
            .status(404)
            .json({ success: false, message: "Interview not found" });
        }
      }
    }

    const totalDuration = interview.questions.reduce(
      (sum, q) => sum + q.duration,
      0,
    );

    const answeredQuestions = interview.questions.filter((q) => q.answer);

    let aggregatedScores = {
      overall: 0,
      confidence: 0,
      clarity: 0,
      relevance: 0,
      structure: 0,
      technicalDepth: 0,
      communication: 0,
    };
    let performanceOverall = 0;
    let overallFeedback = [];
    let overallSummary = "";
    let strengths = [];
    let workOn = [];
    let batch = null;
    let qaListForEnhancement = [];
    let shouldAttemptGeminiEnhancement = false;

    if (answeredQuestions.length > 0) {
      const qaList = answeredQuestions.map((q) => ({
        question: q.text,
        transcription: q.answer?.transcription || "",
        duration: q.duration || 0,
      }));
      qaListForEnhancement = qaList;

      const usableCount = qaList.filter((qa) =>
        transcriptionIsUsable(qa.transcription),
      ).length;
      const mlUrl = process.env.ML_SERVER_URL || "http://localhost:5001";
      const localNote =
        usableCount === 0
          ? `No usable speech text was produced. Check that the ML service is running and reachable at ${mlUrl}.`
          : "";
      batch = generateLocalInterviewAssessment(qaList, interview.type, localNote);

      if (usableCount === 0) {
        const transcriptionHint =
          `No usable speech text was produced, so this assessment used recording metadata and answer availability. ` +
          `Check that the ML service is running and reachable at ${mlUrl}.`;

        batch.workOn = [
          transcriptionHint,
          ...(Array.isArray(batch.workOn) ? batch.workOn : []),
        ].slice(0, 5);

        batch.summary = batch.summary
          ? `${transcriptionHint} ${batch.summary}`
          : transcriptionHint;
      }
      shouldAttemptGeminiEnhancement =
        Boolean(process.env.GEMINI_API_KEY) &&
        process.env.DISABLE_GEMINI_INTERVIEW_ENHANCEMENT !== "true" &&
        usableCount > 0;

      aggregatedScores = {
        overall: batch.overall,
        confidence: batch.confidence,
        clarity: batch.clarity,
        relevance: batch.relevance,
        structure: batch.structure,
        technicalDepth: batch.technicalDepth,
        communication: batch.communication,
      };
      performanceOverall = batch.overall;

      strengths = batch.strengths || [];
      workOn = batch.workOn || [];
      overallSummary = batch.summary || "";
      overallFeedback = [...strengths, ...workOn];

      let pqIdx = 0;
      for (const q of interview.questions) {
        if (!q.answer) continue;
        const pq = batch.perQuestion[pqIdx++];
        if (!pq) continue;
        q.answer.scores = {
          confidence: pq.confidence,
          clarity: pq.clarity,
          relevance: pq.relevance,
          structure: pq.structure,
          technicalDepth: pq.technicalDepth,
          communication: pq.communication,
        };
        q.answer.feedback = pq.feedback || [];
      }
    } else {
      overallFeedback = ["No answers were recorded for this interview."];
      overallSummary = "Interview ended with no recorded answers.";
    }

    const integrityScore = Math.max(
      0,
      Math.min(100, Math.round(interview.proctoring?.integrityScore ?? 100)),
    );
    const finalOverall = Math.round((0.8 * performanceOverall) + (0.2 * integrityScore));

    // ── Save final interview results ───────────────────────────────
    interview.status = "completed";
    interview.scores = {
      ...aggregatedScores,
      overall: finalOverall,
      performanceOverall,
      integrityScore,
    };
    interview.feedback = overallFeedback;
    interview.strengths = strengths;
    interview.workOn = workOn;
    interview.overallSummary = overallSummary;
    interview.assessmentSource = batch?.assessmentSource || "none";
    interview.aiEnhancementStatus = shouldAttemptGeminiEnhancement
      ? "pending"
      : process.env.GEMINI_API_KEY
        ? "skipped"
        : "not_configured";
    interview.aiEnhancementError = "";
    interview.duration = totalDuration;

    if (interview.proctoring) {
      interview.proctoring.integrityScore = integrityScore;
      interview.proctoring.status = interview.proctoring.status || "normal";
    }

    await interview.save();

    await awardPointsWithActivity({
      userId: req.user.id,
      type: "interview",
      title: "Completed Mock Interview",
      detail: `${interview.type} — Score: ${aggregatedScores.overall}%`,
      points: 50,
    });

    if (shouldAttemptGeminiEnhancement) {
      enhanceInterviewWithGemini({
        interviewId: interview._id,
        userId: req.user.id,
        qaList: qaListForEnhancement,
        interviewType: interview.type,
        integrityScore,
      }).catch((err) => {
        console.warn(
          `[Interview ${interview._id}] Background Gemini enhancement failed:`,
          err.message || err,
        );
      });
    }

    res.json({ success: true, interview });
  } catch (error) {
    console.error("Finish interview error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

async function enhanceInterviewWithGemini({
  interviewId,
  userId,
  qaList,
  interviewType,
  integrityScore,
}) {
  if (!process.env.GEMINI_API_KEY || !Array.isArray(qaList) || qaList.length === 0) {
    return;
  }

  try {
    const batch = await generateBatchInterviewAssessment(qaList, interviewType);
    if (batch?.assessmentSource !== "gemini") {
      await Interview.updateOne(
        { _id: interviewId, user: userId },
        {
          $set: {
            aiEnhancementStatus: "failed",
            aiEnhancementError: "Gemini did not return an enhanced assessment.",
          },
        },
      );
      return;
    }

    const interview = await Interview.findOne({ _id: interviewId, user: userId });
    if (!interview || interview.status !== "completed") return;

    let pqIdx = 0;
    for (const q of interview.questions) {
      if (!q.answer) continue;
      const pq = batch.perQuestion[pqIdx++];
      if (!pq) continue;
      q.answer.scores = {
        confidence: pq.confidence,
        clarity: pq.clarity,
        relevance: pq.relevance,
        structure: pq.structure,
        technicalDepth: pq.technicalDepth,
        communication: pq.communication,
      };
      q.answer.feedback = pq.feedback || [];
    }

    const finalOverall = Math.round(
      (0.8 * (batch.overall || 0)) + (0.2 * (integrityScore ?? 100)),
    );

    interview.scores = {
      overall: finalOverall,
      performanceOverall: batch.overall,
      integrityScore,
      confidence: batch.confidence,
      clarity: batch.clarity,
      relevance: batch.relevance,
      structure: batch.structure,
      technicalDepth: batch.technicalDepth,
      communication: batch.communication,
    };
    interview.feedback = [...(batch.strengths || []), ...(batch.workOn || [])];
    interview.strengths = batch.strengths || [];
    interview.workOn = batch.workOn || [];
    interview.overallSummary = batch.summary || interview.overallSummary;
    interview.assessmentSource = "gemini";
    interview.aiEnhancementStatus = "complete";
    interview.aiEnhancedAt = new Date();
    interview.aiEnhancementError = "";

    await interview.save();
  } catch (err) {
    const message = err.message || String(err);
    await Interview.updateOne(
      { _id: interviewId, user: userId },
      {
        $set: {
          aiEnhancementStatus: "failed",
          aiEnhancementError: message.slice(0, 300),
        },
      },
    );
    throw err;
  }
}

// @desc    Get all interviews for user
// @route   GET /api/interview
// @access  Private
exports.getInterviews = async (req, res) => {
  try {
    const interviews = await Interview.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .select("-questions.videoPath");
    res.json({ success: true, interviews });
  } catch (error) {
    console.error("Get interviews error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// @desc    Get single interview
// @route   GET /api/interview/:id
// @access  Private
exports.getInterview = async (req, res) => {
  try {
    const interview = await Interview.findOne({
      _id: req.params.id,
      user: req.user.id,
    });
    if (!interview)
      return res
        .status(404)
        .json({ success: false, message: "Interview not found" });
    res.json({ success: true, interview });
  } catch (error) {
    console.error("Get interview error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// @desc    Delete single interview
// @route   DELETE /api/interview/:id
// @access  Private
exports.deleteInterview = async (req, res) => {
  try {
    const interview = await Interview.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!interview) {
      return res
        .status(404)
        .json({ success: false, message: "Interview not found" });
    }

    return res.json({ success: true, message: "Interview deleted successfully" });
  } catch (error) {
    console.error("Delete interview error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── Utility ──────────────────────────────────────────────────────────

function safeDelete(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.warn("File delete error:", err.message);
  }
}
