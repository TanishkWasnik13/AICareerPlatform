const User = require('../models/User');
const Activity = require('../models/Activity');

const DAILY_LOGIN_POINTS = 10;

function getStartOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getNextStreak(lastActive, currentStreak, now = new Date()) {
  if (!lastActive) return 1;

  const todayStart = getStartOfDay(now);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  const last = new Date(lastActive);
  if (last >= todayStart) return currentStreak || 0;
  if (last >= yesterdayStart) return (currentStreak || 0) + 1;
  return 1;
}

function isSameDay(dateA, dateB = new Date()) {
  if (!dateA) return false;
  const a = new Date(dateA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

async function awardPointsWithActivity({ userId, type, title, detail, points }) {
  const user = await User.findById(userId);
  if (!user) return null;

  user.streak = getNextStreak(user.lastActive, user.streak, new Date());
  user.lastActive = new Date();
  user.points = (user.points || 0) + (points || 0);
  await user.save();

  await Activity.create({
    user: userId,
    type,
    title,
    detail,
    points: points || 0,
  });

  return user;
}

async function awardDailyLoginIfEligible(userId) {
  const user = await User.findById(userId);
  if (!user) return { awarded: false };

  if (isSameDay(user.lastActive, new Date())) {
    return { awarded: false, streak: user.streak || 0, points: user.points || 0 };
  }

  user.streak = getNextStreak(user.lastActive, user.streak, new Date());
  user.lastActive = new Date();
  user.points = (user.points || 0) + DAILY_LOGIN_POINTS;
  await user.save();

  await Activity.create({
    user: userId,
    type: 'login',
    title: 'Daily Login Streak',
    detail: `Daily streak continued: ${user.streak} day(s)`,
    points: DAILY_LOGIN_POINTS,
  });

  return { awarded: true, streak: user.streak, points: user.points };
}

module.exports = {
  awardPointsWithActivity,
  awardDailyLoginIfEligible,
};