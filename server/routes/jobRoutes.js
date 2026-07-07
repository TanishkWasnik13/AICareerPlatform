const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getJobs,
  toggleSaveJob,
  refreshJobs,
  applyForJob,
  withdrawJobApplication,
  getApplicationStats,
} = require('../controllers/jobController');

router.use(protect);

router.get('/', getJobs);
router.post('/refresh', refreshJobs);
router.post('/:jobId/save', toggleSaveJob);
router.post('/:jobId/apply', applyForJob);
router.post('/:jobId/withdraw', withdrawJobApplication);
router.get('/stats/applications', getApplicationStats);

module.exports = router;
