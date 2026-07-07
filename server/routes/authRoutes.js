const express = require('express');
const { body } = require('express-validator');
const passport = require('passport');
const {
  register,
  login,
  logout,
  getMe,
  oauthCallback,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// ── Email / Password ─────────────────────────────────────
router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
  ],
  register
);

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  login
);

router.get('/logout', logout);
router.get('/me', protect, getMe);

// ── Helper: check if OAuth provider is configured via env vars ──
const oauthEnvKeys = {
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  github: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
  linkedin: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'],
};

const oauthGuard = (provider) => (req, res, next) => {
  const keys = oauthEnvKeys[provider] || [];
  const isConfigured = keys.every((key) => process.env[key]);
  if (!isConfigured) {
    return res.status(501).json({
      success: false,
      message: `${provider.charAt(0).toUpperCase() + provider.slice(1)} OAuth is not configured. Add ${keys.join(' and ')} to your .env file.`,
    });
  }
  next();
};

// ── Google OAuth ──────────────────────────────────────────
router.get(
  '/google',
  oauthGuard('google'),
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

router.get(
  '/google/callback',
  oauthGuard('google'),
  passport.authenticate('google', { session: false, failureRedirect: '/login' }),
  oauthCallback
);

// ── GitHub OAuth ──────────────────────────────────────────
const githubOAuthScopes = (process.env.GITHUB_OAUTH_SCOPES || 'read:user user:email')
  .split(/[\s,]+/)
  .filter(Boolean);

router.get(
  '/github',
  oauthGuard('github'),
  passport.authenticate('github', { scope: githubOAuthScopes })
);

router.get(
  '/github/callback',
  oauthGuard('github'),
  passport.authenticate('github', { session: false, failureRedirect: '/login' }),
  oauthCallback
);

// ── LinkedIn OAuth ────────────────────────────────────────
router.get(
  '/linkedin',
  oauthGuard('linkedin'),
  passport.authenticate('linkedin', { scope: ['openid', 'profile', 'email'] })
);

router.get(
  '/linkedin/callback',
  oauthGuard('linkedin'),
  passport.authenticate('linkedin', { session: false, failureRedirect: '/login' }),
  oauthCallback
);

module.exports = router;
