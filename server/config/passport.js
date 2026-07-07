const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
const LinkedInStrategy = require('passport-linkedin-oauth2').Strategy;
const User = require('../models/User');

// ── Helper: find existing user or create new one ──────────
const findOrCreateUser = async (provider, profile) => {
  const email =
    profile.emails && profile.emails.length > 0
      ? profile.emails[0].value
      : null;

  // 1. Try to find by provider + providerId
  let user = await User.findOne({ provider, providerId: profile.id });
  if (user) return user;

  // 2. Try to find by email (link accounts)
  if (email) {
    user = await User.findOne({ email });
    if (user) {
      user.provider = provider;
      user.providerId = profile.id;
      if (!user.avatar && profile.photos && profile.photos[0]) {
        user.avatar = profile.photos[0].value;
      }
      if (provider === 'github' && profile.username) {
        user.githubUsername = profile.username;
      }
      await user.save();
      return user;
    }
  }

  // 3. Create new user
  user = await User.create({
    name:
      profile.displayName ||
      `${profile.name?.givenName || ''} ${profile.name?.familyName || ''}`.trim() ||
      'User',
    email: email || `${provider}_${profile.id}@placeholder.local`,
    avatar:
      profile.photos && profile.photos[0] ? profile.photos[0].value : '',
    provider,
    providerId: profile.id,
    isVerified: true,
    githubUsername: provider === 'github' && profile.username ? profile.username : '',
  });

  return user;
};

// ── Google Strategy ───────────────────────────────────────
const configureGoogle = () => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    console.log('⚠  Google OAuth not configured — skipping');
    return;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: '/api/auth/google/callback',
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const user = await findOrCreateUser('google', profile);
          done(null, user);
        } catch (err) {
          done(err, null);
        }
      }
    )
  );
};

// ── GitHub Strategy ───────────────────────────────────────
const configureGitHub = () => {
  if (!process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    console.log('⚠  GitHub OAuth not configured — skipping');
    return;
  }

  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: '/api/auth/github/callback',
      },
      async (accessToken, _refreshToken, profile, done) => {
        try {
          const user = await findOrCreateUser('github', profile);
          if (accessToken) {
            user.githubAccessToken = accessToken;
            if (profile.username) user.githubUsername = profile.username;
            await user.save({ validateModifiedOnly: true });
          }
          done(null, user);
        } catch (err) {
          done(err, null);
        }
      }
    )
  );
};

// ── LinkedIn Strategy ─────────────────────────────────────
const configureLinkedIn = () => {
  if (!process.env.LINKEDIN_CLIENT_ID || !process.env.LINKEDIN_CLIENT_SECRET) {
    console.log('⚠  LinkedIn OAuth not configured — skipping');
    return;
  }

  passport.use(
    new LinkedInStrategy(
      {
        clientID: process.env.LINKEDIN_CLIENT_ID,
        clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
        callbackURL: '/api/auth/linkedin/callback',
        scope: ['openid', 'profile', 'email'],
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const user = await findOrCreateUser('linkedin', profile);
          done(null, user);
        } catch (err) {
          done(err, null);
        }
      }
    )
  );
};

// ── Initialize all strategies ─────────────────────────────
const configurePassport = () => {
  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (err) {
      done(err, null);
    }
  });

  configureGoogle();
  configureGitHub();
  configureLinkedIn();
};

module.exports = configurePassport;
