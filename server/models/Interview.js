const mongoose = require('mongoose');

const nonVerbalSchema = new mongoose.Schema({
  eyeContact: { type: Number, default: 0 },
  posture: { type: Number, default: 0 },
  facialExpression: { type: Number, default: 0 },
  gestures: { type: Number, default: 0 },
  overallPresence: { type: Number, default: 0 },
  observations: [String],
}, { _id: false });

const answerSchema = new mongoose.Schema({
  transcription: { type: String, default: '' },
  scores: {
    confidence: { type: Number, default: 0 },
    clarity: { type: Number, default: 0 },
    relevance: { type: Number, default: 0 },
    structure: { type: Number, default: 0 },
    technicalDepth: { type: Number, default: 0 },
    communication: { type: Number, default: 0 },
  },
  feedback: [String],
  overallImpression: { type: String, default: '' },
  nonVerbal: { type: nonVerbalSchema, default: () => ({}) },
});

const proctorViolationSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    reasons: { type: [String], default: [] },
    signals: {
      faceCount: { type: Number, default: 0 },
      facePresence: { type: Boolean, default: false },
      rawFaceCount: { type: Number, default: 0 },
      trackingState: { type: String, default: "searching" },
      eyeContactScore: { type: Number, default: 0 },
      movementScore: { type: Number, default: 0 },
      postureScore: { type: Number, default: 0 },
      emotion: { type: String, default: "unknown" },
      frameQuality: {
        brightness: { type: Number, default: 0 },
        contrast: { type: Number, default: 0 },
        sharpness: { type: Number, default: 0 },
        overall: { type: Number, default: 0 },
      },
    },
  },
  { _id: false }
);

const proctoringSchema = new mongoose.Schema(
  {
    warnings: { type: Number, default: 0 },
    suspicionScore: { type: Number, default: 0 },
    integrityScore: { type: Number, default: 100 },
    status: { type: String, default: "normal" },
    lastSeenAt: { type: Date, default: null },
    lastWarningAt: { type: Date, default: null },
    lastSignals: {
      faceCount: { type: Number, default: 0 },
      facePresence: { type: Boolean, default: false },
      rawFaceCount: { type: Number, default: 0 },
      trackingState: { type: String, default: "searching" },
      eyeContactScore: { type: Number, default: 0 },
      movementScore: { type: Number, default: 0 },
      postureScore: { type: Number, default: 0 },
      emotion: { type: String, default: "unknown" },
      frameQuality: {
        brightness: { type: Number, default: 0 },
        contrast: { type: Number, default: 0 },
        sharpness: { type: Number, default: 0 },
        overall: { type: Number, default: 0 },
      },
    },
    terminated: { type: Boolean, default: false },
    terminatedAt: { type: Date, default: null },
    terminateReason: { type: String, default: "" },
    violations: { type: [proctorViolationSchema], default: [] },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['behavioral', 'technical', 'system-design', 'hr'], required: true },
    status: { type: String, enum: ['in-progress', 'completed'], default: 'in-progress' },
    questions: [
      {
        text: String,
        videoPath: { type: String, default: '' },
        duration: { type: Number, default: 0 },
        answer: answerSchema,
      },
    ],
    scores: {
      overall: { type: Number, default: 0 },
      confidence: { type: Number, default: 0 },
      clarity: { type: Number, default: 0 },
      relevance: { type: Number, default: 0 },
      structure: { type: Number, default: 0 },
      technicalDepth: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      performanceOverall: { type: Number, default: 0 },
      integrityScore: { type: Number, default: 100 },
    },
    feedback: [String],
    strengths: { type: [String], default: [] },
    workOn: { type: [String], default: [] },
    overallSummary: { type: String, default: '' },
    /** 'local' | 'gemini' | 'none' - local is primary; Gemini is optional enhancement */
    assessmentSource: { type: String, default: 'none' },
    aiEnhancementStatus: { type: String, default: 'not_configured' },
    aiEnhancedAt: { type: Date, default: null },
    aiEnhancementError: { type: String, default: '' },
    proctoring: { type: proctoringSchema, default: () => ({}) },
    duration: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Interview', interviewSchema);
