const ChatMessage = require('../models/ChatMessage');
const Activity = require('../models/Activity');
const crypto = require('crypto');

const { GoogleGenerativeAI } = require('@google/generative-ai');

// @desc    Send a message and get AI response
// @route   POST /api/chat/message
// @access  Private
exports.sendMessage = async (req, res) => {
  try {
    const { content, sessionId } = req.body;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Message content is required' });
    }

    const sid = sessionId || crypto.randomBytes(8).toString('hex');

    // Fetch up to 15 prior messages for chat context
    const previousMessages = await ChatMessage.find({ sessionId: sid, user: req.user.id })
      .sort({ createdAt: 1 })
      .limit(15);

    const systemPrompt = "You are an AI Career Coach. You help users with resume reviews, interview preparation, career advice, and learning paths. Provide helpful, structured, and concise career guidance. Always use markdown formatting for readability.";

    // Initialize Gemini model
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      systemInstruction: systemPrompt,
    });

    // Map DB messages to Gemini's history structure
    const history = previousMessages.map(msg => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    }));

    // Save user message
    const userMessage = await ChatMessage.create({
      user: req.user.id,
      role: 'user',
      content: content.trim(),
      sessionId: sid,
    });

    // Generate AI response from Gemini ensuring only a single hit
    let aiContent = '';
    try {
      const chat = model.startChat({ history: history });
      const result = await chat.sendMessage(content.trim());
      
      try {
        aiContent = result.response.text();
      } catch (textErr) {
        // Fallback for empty responses due to safety or generic blocking
        aiContent = result.response.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "Could not generate text.";
      }
    } catch (apiError) {
      console.error('Gemini LLM API error:', apiError?.message || apiError);
      aiContent = "I'm having trouble connecting to my Gemini AI brain right now. Please try again soon.";
    }

    const aiMessage = await ChatMessage.create({
      user: req.user.id,
      role: 'assistant',
      content: aiContent,
      sessionId: sid,
    });

    res.json({
      success: true,
      sessionId: sid,
      userMessage: { _id: userMessage._id, role: 'user', content: userMessage.content, time: userMessage.createdAt },
      aiMessage: { _id: aiMessage._id, role: 'assistant', content: aiMessage.content, time: aiMessage.createdAt },
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get chat history for a session
// @route   GET /api/chat/:sessionId
// @access  Private
exports.getChatHistory = async (req, res) => {
  try {
    const messages = await ChatMessage.find({
      user: req.user.id,
      sessionId: req.params.sessionId,
    }).sort({ createdAt: 1 });

    res.json({ success: true, messages });
  } catch (error) {
    console.error('Get chat history error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get all chat sessions
// @route   GET /api/chat
// @access  Private
exports.getChatSessions = async (req, res) => {
  try {
    const sessions = await ChatMessage.aggregate([
      { $match: { user: req.user._id } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$sessionId',
          lastMessage: { $first: '$content' },
          lastTime: { $first: '$createdAt' },
          messageCount: { $sum: 1 },
        },
      },
      { $sort: { lastTime: -1 } },
      { $limit: 20 },
    ]);

    res.json({ success: true, sessions });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Clear chat session
// @route   DELETE /api/chat/:sessionId
// @access  Private
exports.clearChat = async (req, res) => {
  try {
    await ChatMessage.deleteMany({ user: req.user.id, sessionId: req.params.sessionId });
    res.json({ success: true, message: 'Chat cleared' });
  } catch (error) {
    console.error('Clear chat error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
