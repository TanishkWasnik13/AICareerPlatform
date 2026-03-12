const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getRoadmap, toggleMilestone } = require('../controllers/roadmapController');

router.use(protect);

router.get('/', getRoadmap);
router.put('/milestone', toggleMilestone);

module.exports = router;
