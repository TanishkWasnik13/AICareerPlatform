const Activity = require('../models/Activity');
const Interview = require('../models/Interview');
const Resume = require('../models/Resume');
const Roadmap = require('../models/Roadmap');
const Job = require('../models/Job');
const User = require('../models/User');
const mongoose = require('mongoose');

function getPeriodConfig(period) {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  let stepMs = 24 * 60 * 60 * 1000;
  let bucketCount = 7;

  if (period === 'month') {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    bucketCount = 30;
  } else if (period === 'all') {
    start.setDate(start.getDate() - 181);
    start.setHours(0, 0, 0, 0);
    stepMs = 7 * 24 * 60 * 60 * 1000;
    bucketCount = 26;
  } else {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  }

  return { start, end, stepMs, bucketCount, period: period || 'week' };
}

function buildTimelineBuckets(config) {
  const buckets = [];
  for (let i = 0; i < config.bucketCount; i++) {
    const bucketStart = new Date(config.start.getTime() + i * config.stepMs);
    const bucketEnd = new Date(bucketStart.getTime() + config.stepMs);
    buckets.push({
      key: bucketStart.toISOString().slice(0, 10),
      label:
        config.period === 'week'
          ? bucketStart.toLocaleDateString('en-US', { weekday: 'short' })
          : bucketStart.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
      start: bucketStart,
      end: bucketEnd,
      activities: 0,
      points: 0,
    });
  }
  return buckets;
}

function computeScoreDelta(interviews, key) {
  if (!interviews.length) return 0;
  const midpoint = Math.ceil(interviews.length / 2);
  const earlier = interviews.slice(0, midpoint);
  const later = interviews.slice(midpoint);
  if (!earlier.length || !later.length) return 0;

  const avgEarlier = earlier.reduce((acc, item) => acc + (item.scores?.[key] || 0), 0) / earlier.length;
  const avgLater = later.reduce((acc, item) => acc + (item.scores?.[key] || 0), 0) / later.length;
  return Math.round(avgLater - avgEarlier);
}

// @desc    Get analytics dashboard data
// @route   GET /api/analytics
// @access  Private
exports.getAnalytics = async (req, res) => {
  try {
    const userId = req.user.id;
    const period = ['week', 'month', 'all'].includes(req.query.period) ? req.query.period : 'week';
    const config = getPeriodConfig(period);
    const userObjectId = new mongoose.Types.ObjectId(userId);

    // Get user data
    const user = await User.findById(userId);

    // Quick stats
    const totalInterviews = await Interview.countDocuments({ user: userId });
    const resumesAnalyzed = await Resume.countDocuments({ user: userId });
    const completedInterviews = await Interview.countDocuments({ user: userId, status: 'completed' });

    // Roadmap progress
    const roadmap = await Roadmap.findOne({ user: userId });
    const roadmapProgress = roadmap ? roadmap.overallProgress : 0;

    // Get recent interview scores for performance chart
    const recentInterviews = await Interview.find({ user: userId, status: 'completed' })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('scores createdAt type');

    // Activity timeline for selected period
    const activityTimelineAgg = await Activity.aggregate([
      {
        $match: {
          user: userObjectId,
          createdAt: { $gte: config.start, $lte: config.end },
        },
      },
      {
        $group: {
          _id: {
            day: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
              },
            },
          },
          activities: { $sum: 1 },
          points: { $sum: '$points' },
        },
      },
      { $sort: { '_id.day': 1 } },
    ]);

    const timelineBuckets = buildTimelineBuckets(config);
    activityTimelineAgg.forEach((row) => {
      const activityDate = new Date(`${row._id.day}T00:00:00.000Z`);
      const bucketIndex = Math.floor((activityDate.getTime() - config.start.getTime()) / config.stepMs);
      if (bucketIndex >= 0 && bucketIndex < timelineBuckets.length) {
        timelineBuckets[bucketIndex].activities += row.activities;
        timelineBuckets[bucketIndex].points += row.points;
      }
    });

    // Activity type distribution for the same period
    const typeDistributionAgg = await Activity.aggregate([
      {
        $match: {
          user: userObjectId,
          createdAt: { $gte: config.start, $lte: config.end },
        },
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          points: { $sum: '$points' },
        },
      },
      { $sort: { count: -1 } },
    ]);

    // Average interview scores
    let avgScores = { overall: 0, confidence: 0, clarity: 0, relevance: 0, structure: 0 };
    if (recentInterviews.length > 0) {
      recentInterviews.forEach(interview => {
        avgScores.overall += interview.scores.overall || 0;
        avgScores.confidence += interview.scores.confidence || 0;
        avgScores.clarity += interview.scores.clarity || 0;
        avgScores.relevance += interview.scores.relevance || 0;
        avgScores.structure += interview.scores.structure || 0;
      });
      const count = recentInterviews.length;
      avgScores.overall = Math.round(avgScores.overall / count);
      avgScores.confidence = Math.round(avgScores.confidence / count);
      avgScores.clarity = Math.round(avgScores.clarity / count);
      avgScores.relevance = Math.round(avgScores.relevance / count);
      avgScores.structure = Math.round(avgScores.structure / count);
    }

    const interviewsAscending = [...recentInterviews].reverse();

    const skillProgress = [
      {
        name: 'Confidence',
        level: avgScores.confidence,
        change: computeScoreDelta(interviewsAscending, 'confidence'),
      },
      {
        name: 'Clarity',
        level: avgScores.clarity,
        change: computeScoreDelta(interviewsAscending, 'clarity'),
      },
      {
        name: 'Relevance',
        level: avgScores.relevance,
        change: computeScoreDelta(interviewsAscending, 'relevance'),
      },
      {
        name: 'Structure',
        level: avgScores.structure,
        change: computeScoreDelta(interviewsAscending, 'structure'),
      },
      {
        name: 'Roadmap Progress',
        level: roadmapProgress,
        change: 0,
      },
    ];

    // Achievements / badges
    const achievements = user.badges || [];

    // Get top resume score
    const topResume = await Resume.findOne({ user: userId }).sort({ overallScore: -1 }).select('overallScore');

    // Performance data for chart
    const performanceData = interviewsAscending.map((interview, idx) => ({
      label: `Session ${idx + 1}`,
      score: interview.scores.overall,
      confidence: interview.scores.confidence,
      clarity: interview.scores.clarity,
      type: interview.type,
      date: interview.createdAt,
    }));

    // Recent activity
    const recentActivity = await Activity.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(10);

    const totalActivitiesInPeriod = timelineBuckets.reduce((sum, item) => sum + item.activities, 0);
    const totalPointsInPeriod = timelineBuckets.reduce((sum, item) => sum + item.points, 0);
    const latestActivity = recentActivity.length ? recentActivity[0].createdAt : null;
    const activityMomentum = Math.min(100, Math.round((totalActivitiesInPeriod * 12) + (totalPointsInPeriod * 0.8)));
    const streakMomentum = Math.min(100, (user.streak || 0) * 12);
    const careerHealthScore = Math.max(0, Math.min(100, Math.round(
      ((topResume ? topResume.overallScore : 0) * 0.35) +
      ((avgScores.overall || 0) * 0.25) +
      (roadmapProgress * 0.2) +
      (activityMomentum * 0.1) +
      (streakMomentum * 0.1)
    )));

    res.json({
      success: true,
      data: {
        period,
        generatedAt: new Date(),
        latestActivity,
        stats: {
          totalInterviews,
          resumesAnalyzed,
          completedInterviews,
          roadmapProgress,
          points: user.points || 0,
          streak: user.streak || 0,
          topResumeScore: topResume ? topResume.overallScore : 0,
          careerHealthScore,
          activityMomentum,
          totalActivitiesInPeriod,
          totalPointsInPeriod,
        },
        avgScores,
        performanceData,
        timelineData: timelineBuckets,
        typeDistribution: typeDistributionAgg,
        skillProgress,
        achievements,
        recentActivity,
      },
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get public live platform metrics
// @route   GET /api/analytics/public
// @access  Public
exports.getPublicMetrics = async (_req, res) => {
  try {
    const [totalUsers, activeJobs, resumesAnalyzed, completedInterviews, recentActivities] = await Promise.all([
      User.countDocuments(),
      Job.countDocuments({ isActive: true }),
      Resume.countDocuments(),
      Interview.countDocuments({ status: 'completed' }),
      Activity.countDocuments({ createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }),
    ]);

    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      data: {
        generatedAt: new Date(),
        stats: {
          totalUsers,
          activeJobs,
          resumesAnalyzed,
          completedInterviews,
          recentActivities,
        },
      },
    });
  } catch (error) {
    console.error('Public analytics error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
