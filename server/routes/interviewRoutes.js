const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadVideo } = require('../config/upload');
const { startInterview, uploadAnswer, finishInterview, getInterviews, getInterview, proctorFrame, deleteInterview } = require('../controllers/interviewController');



router.use(protect);

router.post('/start', startInterview);
router.post('/:id/proctor', proctorFrame);
router.post('/:id/upload/:questionIndex', uploadVideo.single('video'), uploadAnswer);
router.post('/:id/finish', finishInterview);
router.get('/', getInterviews);
router.delete('/:id', deleteInterview);
router.get('/:id', getInterview);



module.exports = router;
