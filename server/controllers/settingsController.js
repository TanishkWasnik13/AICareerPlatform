const Settings = require('../models/Settings');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

// @desc    Get user settings
// @route   GET /api/settings
// @access  Private
exports.getSettings = async (req, res) => {
  try {
    let settings = await Settings.findOne({ user: req.user.id });
    if (!settings) {
      settings = await Settings.create({ user: req.user.id });
    }
    res.json({ success: true, data: settings });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Update user settings
// @route   PUT /api/settings
// @access  Private
exports.updateSettings = async (req, res) => {
  try {
    const { notifications, appearance, privacy } = req.body;
    let settings = await Settings.findOne({ user: req.user.id });

    if (!settings) {
      settings = await Settings.create({ user: req.user.id });
    }

    if (notifications) {
      Object.keys(notifications).forEach(key => {
        if (settings.notifications[key] !== undefined) {
          settings.notifications[key] = notifications[key];
        }
      });
    }

    if (appearance) {
      Object.keys(appearance).forEach(key => {
        if (settings.appearance[key] !== undefined) {
          settings.appearance[key] = appearance[key];
        }
      });
    }

    if (privacy) {
      Object.keys(privacy).forEach(key => {
        if (settings.privacy[key] !== undefined) {
          settings.privacy[key] = privacy[key];
        }
      });
    }

    await settings.save();
    res.json({ success: true, data: settings });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Change password
// @route   PUT /api/settings/password
// @access  Private
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Both current and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user.password) {
      return res.status(400).json({ success: false, message: 'Password cannot be changed for social login accounts' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Delete user account
// @route   DELETE /api/settings/account
// @access  Private
exports.deleteAccount = async (req, res) => {
  try {
    const { password } = req.body;
    const user = await User.findById(req.user.id).select('+password');

    // Verify password for non-OAuth accounts
    if (user.password) {
      if (!password) {
        return res.status(400).json({ success: false, message: 'Password is required to delete account' });
      }
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Password is incorrect' });
      }
    }

    // Delete all user data
    const mongoose = require('mongoose');
    const userId = req.user.id;

    await Promise.all([
      Settings.deleteMany({ user: userId }),
      require('../models/Resume').deleteMany({ user: userId }),
      require('../models/Interview').deleteMany({ user: userId }),
      require('../models/ChatMessage').deleteMany({ user: userId }),
      require('../models/Roadmap').deleteMany({ user: userId }),
      require('../models/Activity').deleteMany({ user: userId }),
    ]);

    await User.findByIdAndDelete(userId);

    res.clearCookie('token');
    res.json({ success: true, message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
