const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getJobs, toggleSaveJob } = require('../controllers/jobController');

router.use(protect);

router.get('/', getJobs);
router.post('/:jobId/save', toggleSaveJob);

module.exports = router;
