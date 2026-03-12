const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadResume } = require('../config/upload');
const { analyzeResume, getResumes, getResume, deleteResume } = require('../controllers/resumeController');

router.use(protect);

router.post('/analyze', uploadResume.single('resume'), analyzeResume);
router.get('/', getResumes);
router.get('/:id', getResume);
router.delete('/:id', deleteResume);

module.exports = router;
