const express = require('express');
const { body } = require('express-validator');
const {
  getProfile,
  updateProfile,
} = require('../controllers/profileController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// All profile routes require authentication
router.use(protect);

// GET  /api/profile       → get current user's profile
router.get('/', getProfile);

// PUT  /api/profile       → update profile
router.put(
  '/',
  [
    body('name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Name cannot be empty')
      .isLength({ max: 50 })
      .withMessage('Name cannot exceed 50 characters'),
    body('bio')
      .optional()
      .isLength({ max: 300 })
      .withMessage('Bio cannot exceed 300 characters'),
    body('skills')
      .optional()
      .isArray({ max: 20 })
      .withMessage('Skills must be an array (max 20)'),
    body('careerGoal')
      .optional()
      .isLength({ max: 200 })
      .withMessage('Career goal cannot exceed 200 characters'),
    body('avatar')
      .optional()
      .isLength({ max: 500 })
      .withMessage('Avatar URL too long'),
  ],
  updateProfile
);

module.exports = router;
