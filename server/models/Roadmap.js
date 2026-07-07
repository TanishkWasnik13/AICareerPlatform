const mongoose = require('mongoose');

const roadmapSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    targetRole: { type: String, default: 'Full Stack Developer' },
    phases: [
      {
        phase: Number,
        title: String,
        duration: String,
        status: { type: String, enum: ['completed', 'in-progress', 'locked'], default: 'locked' },
        color: { type: String, default: '#7c6cf0' },
        milestones: [
          {
            title: String,
            type: { type: String, enum: ['course', 'project', 'challenge'], default: 'course' },
            done: { type: Boolean, default: false },
          },
        ],
      },
    ],
    overallProgress: { type: Number, default: 0 },
    generationSource: { type: String, enum: ['ai', 'default'], default: 'default' },
    timeInvested: { type: String, default: '0h' },
    estimatedCompletion: { type: String, default: 'TBD' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Roadmap', roadmapSchema);
