const User = require('../models/User');
const Activity = require('../models/Activity');
const { inferUserSector } = require('../utils/userSector');

// @desc    Get leaderboard
// @route   GET /api/leaderboard
// @access  Private
exports.getLeaderboard = async (req, res) => {
  try {
    const userId = req.user.id;

    const currentUser = await User.findById(userId).select('name avatar points streak badges careerGoal bio skills');
    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentSector = inferUserSector(currentUser);

    const candidateUsers = await User.find({ points: { $gt: 0 } })
      .sort({ points: -1 })
      .select('name avatar points streak badges careerGoal bio skills');

    const sectorUsers = candidateUsers.filter((u) => inferUserSector(u) === currentSector);

    const leaderboard = sectorUsers.slice(0, 50).map((u, idx) => ({
      _id: u._id,
      name: u.name,
      avatar: u.avatar,
      points: u.points,
      streak: u.streak,
      rank: idx + 1,
      badges: (u.badges || []).length,
      isCurrentUser: u._id.toString() === userId,
    }));

    const currentUserIndex = sectorUsers.findIndex((u) => u._id.toString() === userId);
    const currentRank = currentUserIndex >= 0 ? currentUserIndex + 1 : 1;
    const totalUsers = sectorUsers.length;

    // Weekly leaders — users with most activity points in current week
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const weeklyLeadersRaw = await Activity.aggregate([
      { $match: { createdAt: { $gte: weekStart } } },
      { $group: { _id: '$user', weeklyPoints: { $sum: '$points' }, activities: { $sum: 1 } } },
      { $sort: { weeklyPoints: -1 } },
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
          careerGoal: '$userInfo.careerGoal',
          bio: '$userInfo.bio',
          skills: '$userInfo.skills',
          weeklyPoints: 1,
          activities: 1,
          isCurrentUser: { $eq: ['$_id', currentUser._id] },
        },
      },
    ]);

    const weeklyLeaders = weeklyLeadersRaw
      .filter((entry) => inferUserSector(entry) === currentSector)
      .slice(0, 10)
      .map((entry, idx) => ({
        _id: entry._id,
        name: entry.name,
        avatar: entry.avatar,
        weeklyPoints: entry.weeklyPoints,
        activities: entry.activities,
        isCurrentUser: entry.isCurrentUser,
        rank: idx + 1,
      }));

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
          sector: currentSector,
          percentile: totalUsers > 0 ? Math.round(((totalUsers - currentRank + 1) / totalUsers) * 100) : 100,
        },
        weeklyLeaders,
      },
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
