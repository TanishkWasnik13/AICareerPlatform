const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { analyzeGitHub } = require('../controllers/githubController');

router.use(protect);

router.post('/analyze', analyzeGitHub);

module.exports = router;
