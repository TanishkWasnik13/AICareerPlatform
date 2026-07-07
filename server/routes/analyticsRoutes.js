const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getAnalytics, getPublicMetrics } = require('../controllers/analyticsController');

router.get('/public', getPublicMetrics);

router.use(protect);

router.get('/', getAnalytics);

module.exports = router;
