const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileSize: { type: Number },
    mimeType: { type: String },
    rawText: { type: String, default: '' },
    category: { type: String, default: '' },
    topCategories: [
      {
        category: String,
        confidence: Number,
      },
    ],
    overallScore: { type: Number, default: 0 },
    atsCompatibility: { type: Number, default: 0 },
    formatting: { type: Number, default: 0 },
    impact: { type: Number, default: 0 },
    humanReadableScore: { type: Number, default: 0 },
    sections: [
      {
        name: String,
        score: Number,
        status: { type: String, enum: ['pass', 'warning', 'fail'] },
        feedback: String,
      },
    ],
    keywords: {
      found: [String],
      missing: [String],
    },
    suggestions: [
      {
        type: { type: String, enum: ['critical', 'improvement', 'tip'] },
        text: String,
      },
    ],
    projectQuality: { type: Object, default: {} },
    roleFit: { type: Object, default: {} },
    skillDepth: { type: Array, default: [] },
    careerDirection: { type: Object, default: {} },
    jobReadiness: { type: Object, default: {} },
    distinctiveness: { type: Object, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Resume', resumeSchema);
