const mongoose = require('mongoose');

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
      },
    ],
    scores: {
      overall: { type: Number, default: 0 },
      confidence: { type: Number, default: 0 },
      clarity: { type: Number, default: 0 },
      relevance: { type: Number, default: 0 },
      structure: { type: Number, default: 0 },
    },
    feedback: [String],
    duration: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Interview', interviewSchema);
