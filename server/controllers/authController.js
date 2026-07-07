const User = require('../models/User');
const { generateToken, sendTokenResponse } = require('../utils/generateToken');
const { validationResult } = require('express-validator');
const { awardDailyLoginIfEligible } = require('../utils/engagement');

// @desc    Register user (email/password)
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, email, password } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: 'Email already registered' });
    }

    // Create user — password is auto-hashed by the pre-save hook in User model
    await User.create({
      name,
      email,
      password,
      provider: 'local',
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully. Please sign in.',
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Login user (email/password)
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { email, password } = req.body;

    // .select('+password') overrides select: false from the schema
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid credentials' });
    }

    // If user signed up via OAuth, they don't have a password
    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: `This account uses ${user.provider} sign-in. Please sign in with ${user.provider}.`,
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid credentials' });
    }

    await awardDailyLoginIfEligible(user._id);

    sendTokenResponse(user, 200, res);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Logout user / clear cookie
// @route   GET /api/auth/logout
// @access  Private
exports.logout = (_req, res) => {
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
  });

  res.status(200).json({ success: true, message: 'Logged out successfully' });
};

// @desc    Get current logged-in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('GetMe error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Handle OAuth callback — issue JWT and redirect to frontend
// @access  Called by Passport strategies after successful OAuth
exports.oauthCallback = async (req, res) => {
  try {
    await awardDailyLoginIfEligible(req.user._id);

    const token = generateToken(req.user._id);

    const cookieOptions = {
      expires: new Date(
        Date.now() + parseInt(process.env.JWT_COOKIE_EXPIRE) * 24 * 60 * 60 * 1000
      ),
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
    };

    res.cookie('token', token, cookieOptions);
    // Redirect to frontend dashboard with token in URL
    // DashboardPage.jsx picks this up via useSearchParams
    res.redirect(`${process.env.CLIENT_URL}/dashboard?token=${encodeURIComponent(token)}`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
