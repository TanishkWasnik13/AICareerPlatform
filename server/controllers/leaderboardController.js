const User = require('../models/User');
const Activity = require('../models/Activity');

// @desc    Get leaderboard
// @route   GET /api/leaderboard
// @access  Private
exports.getLeaderboard = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get the top 50 users by points
    const topUsers = await User.find({ points: { $gt: 0 } })
      .sort({ points: -1 })
      .limit(50)
      .select('name avatar points streak badges');

    const leaderboard = topUsers.map((u, idx) => ({
      _id: u._id,
      name: u.name,
      avatar: u.avatar,
      points: u.points,
      streak: u.streak,
      rank: idx + 1,
      badges: (u.badges || []).length,
      isCurrentUser: u._id.toString() === userId,
    }));

    // Find current user's rank
    const currentUser = await User.findById(userId).select('name avatar points streak badges');
    const usersAbove = await User.countDocuments({ points: { $gt: currentUser.points || 0 } });
    const currentRank = usersAbove + 1;
    const totalUsers = await User.countDocuments({ points: { $gt: 0 } });

    // Weekly leaders — users with most activity points in current week
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const weeklyLeaders = await Activity.aggregate([
      { $match: { createdAt: { $gte: weekStart } } },
      { $group: { _id: '$user', weeklyPoints: { $sum: '$points' }, activities: { $sum: 1 } } },
      { $sort: { weeklyPoints: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userInfo',
        },
      },
      { $unwind: '$userInfo' },
      {
        $project: {
          name: '$userInfo.name',
          avatar: '$userInfo.avatar',
          weeklyPoints: 1,
          activities: 1,
          isCurrentUser: { $eq: ['$_id', currentUser._id] },
        },
      },
    ]);

    res.json({
      success: true,
      data: {
        leaderboard,
        currentUser: {
          rank: currentRank,
          totalUsers: Math.max(totalUsers, 1),
          points: currentUser.points || 0,
          streak: currentUser.streak || 0,
          badges: (currentUser.badges || []).length,
          percentile: totalUsers > 0 ? Math.round(((totalUsers - currentRank + 1) / totalUsers) * 100) : 100,
        },
        weeklyLeaders: weeklyLeaders.map((w, idx) => ({ ...w, rank: idx + 1 })),
      },
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
