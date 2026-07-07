const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

// Auto-create upload directories
const resumeDir = path.join(__dirname, '..', 'uploads', 'resumes');
const videoDir = path.join(__dirname, '..', 'uploads', 'videos');
fs.mkdirSync(resumeDir, { recursive: true });
fs.mkdirSync(videoDir, { recursive: true });

// Resume upload config
const resumeStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(__dirname, '..', 'uploads', 'resumes')),
  filename: (_req, file, cb) => {
    const uniqueName = `${crypto.randomBytes(12).toString('hex')}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const resumeFilter = (_req, file, cb) => {
  const allowed = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, DOCX, DOC, and TXT files are allowed'), false);
  }
};

const uploadResume = multer({
  storage: resumeStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: resumeFilter,
});

// Video upload config
const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(__dirname, '..', 'uploads', 'videos')),
  filename: (_req, file, cb) => {
    const uniqueName = `${crypto.randomBytes(12).toString('hex')}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const videoFilter = (_req, file, cb) => {
  const allowed = ['video/webm', 'video/mp4', 'video/ogg', 'video/x-matroska'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only video files (webm, mp4, ogg, mkv) are allowed'), false);
  }
};

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB per video
  fileFilter: videoFilter,
});

module.exports = { uploadResume, uploadVideo };
