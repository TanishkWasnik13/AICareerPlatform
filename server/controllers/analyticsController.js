const Activity = require('../models/Activity');
const Interview = require('../models/Interview');
const Resume = require('../models/Resume');
const Roadmap = require('../models/Roadmap');
const User = require('../models/User');

// @desc    Get analytics dashboard data
// @route   GET /api/analytics
// @access  Private
exports.getAnalytics = async (req, res) => {
  try {
    const userId = req.user.id;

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

    // Weekly activity data (last 7 weeks)
    const weeklyData = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - (i * 7) - weekStart.getDay());
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);

      const weekActivities = await Activity.countDocuments({
        user: userId,
        createdAt: { $gte: weekStart, $lt: weekEnd },
      });

      const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      weeklyData.push({
        week: `Week ${7 - i}`,
        label: weekLabels[new Date(weekStart).getDay()] || `W${7 - i}`,
        activities: weekActivities,
      });
    }

    // Skill progress from user profile
    const skillProgress = (user.skills || []).slice(0, 6).map((skill, idx) => ({
      name: skill,
      level: Math.min(100, 40 + (idx * 10) + Math.floor(Math.random() * 20)),
      change: Math.floor(Math.random() * 15) - 3,
    }));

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

    // Achievements / badges
    const achievements = user.badges || [];

    // Get top resume score
    const topResume = await Resume.findOne({ user: userId }).sort({ overallScore: -1 }).select('overallScore');

    // Performance data for chart
    const performanceData = recentInterviews.reverse().map((interview, idx) => ({
      label: `Session ${idx + 1}`,
      score: interview.scores.overall,
      type: interview.type,
      date: interview.createdAt,
    }));

    // Recent activity
    const recentActivity = await Activity.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      success: true,
      data: {
        stats: {
          totalInterviews,
          resumesAnalyzed,
          completedInterviews,
          roadmapProgress,
          points: user.points || 0,
          streak: user.streak || 0,
          topResumeScore: topResume ? topResume.overallScore : 0,
        },
        avgScores,
        performanceData,
        weeklyData,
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
