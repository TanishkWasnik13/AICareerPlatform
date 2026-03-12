const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    notifications: {
      emailUpdates: { type: Boolean, default: true },
      jobAlerts: { type: Boolean, default: true },
      weeklyDigest: { type: Boolean, default: false },
      interviewReminders: { type: Boolean, default: true },
      communityMessages: { type: Boolean, default: true },
      marketingEmails: { type: Boolean, default: false },
    },
    appearance: {
      theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
      fontSize: { type: String, enum: ['small', 'medium', 'large'], default: 'medium' },
      animations: { type: Boolean, default: true },
      compactMode: { type: Boolean, default: false },
    },
    privacy: {
      profileVisibility: { type: String, enum: ['public', 'friends', 'private'], default: 'public' },
      showEmail: { type: Boolean, default: false },
      showActivity: { type: Boolean, default: true },
      showLeaderboard: { type: Boolean, default: true },
      dataSharingAnalytics: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
