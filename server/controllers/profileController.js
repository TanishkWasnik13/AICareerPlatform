const User = require('../models/User');
const { validationResult } = require('express-validator');

// @desc    Get current user profile
// @route   GET /api/profile
// @access  Private
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Calculate profile completion
    const completion = calcCompletion(user);

    res.json({ success: true, user, completion });
  } catch (error) {
    console.error('GetProfile error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Update user profile
// @route   PUT /api/profile
// @access  Private
exports.updateProfile = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const allowedFields = ['name', 'bio', 'skills', 'careerGoal', 'avatar', 'phone', 'location', 'website'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const user = await User.findByIdAndUpdate(req.user.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const completion = calcCompletion(user);

    res.json({ success: true, user, completion });
  } catch (error) {
    console.error('UpdateProfile error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ── Calculate profile completion percentage ───────────────
function calcCompletion(user) {
  const fields = [
    { name: 'Name', done: !!user.name },
    { name: 'Email', done: !!user.email },
    { name: 'Avatar', done: !!user.avatar },
    { name: 'Bio', done: !!user.bio },
    { name: 'Skills', done: user.skills && user.skills.length > 0 },
    { name: 'Career Goal', done: !!user.careerGoal },
  ];

  const completed = fields.filter((f) => f.done).length;
  const percentage = Math.round((completed / fields.length) * 100);

  return { percentage, fields };
}
