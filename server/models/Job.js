const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    sourceId: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    company: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    dedupeKey: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    link: {
      type: String,
      default: '',
      trim: true,
    },
    location: {
      type: String,
      default: 'Remote',
      trim: true,
    },
    type: {
      type: String,
      default: 'Internship',
      trim: true,
    },
    experience: {
      type: String,
      default: '0-2 years',
      trim: true,
    },
    salary: {
      type: String,
      default: 'Not disclosed',
      trim: true,
    },
    postedLabel: {
      type: String,
      default: '',
      trim: true,
    },
    applicantsCount: {
      type: Number,
      default: null,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    skillsRequired: {
      type: [String],
      default: [],
      index: true,
    },
    postedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    refreshToken: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    originalPlatform: {
      type: String,
      default: '',
      trim: true,
    },
    aggregator: {
      type: String,
      default: '',
      trim: true,
    },
    isDemoData: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

jobSchema.index({ source: 1, sourceId: 1 }, { unique: true });
jobSchema.index({ title: 'text', company: 'text', skillsRequired: 'text', tags: 'text' });

module.exports = mongoose.model('Job', jobSchema);
