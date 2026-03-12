const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { sendMessage, getChatHistory, getChatSessions, clearChat } = require('../controllers/chatController');

router.use(protect);

router.post('/message', sendMessage);
router.get('/', getChatSessions);
router.get('/:sessionId', getChatHistory);
router.delete('/:sessionId', clearChat);

module.exports = router;
