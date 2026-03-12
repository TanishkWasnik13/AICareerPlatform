const ChatMessage = require('../models/ChatMessage');
const Activity = require('../models/Activity');
const crypto = require('crypto');

// Career coaching knowledge base for generating contextual responses
const responseTemplates = {
  resume: [
    "Here are my top tips for improving your resume:\n\n**1. Use Strong Action Verbs**\nStart bullet points with words like 'Led', 'Developed', 'Architected', 'Optimized'.\n\n**2. Quantify Your Impact**\nInclude metrics: 'Reduced load time by 40%' is better than 'Improved performance'.\n\n**3. Tailor For Each Role**\nCustomize your resume keywords to match each job description.\n\n**4. ATS-Friendly Format**\nUse a clean, single-column layout without tables or images.",
    "Your resume should tell a story of growth and impact. Here's a framework:\n\n**Summary:** 2-3 lines highlighting your strongest skills and years of experience.\n**Experience:** Use the PAR method (Problem-Action-Result) for each bullet point.\n**Skills:** List technical skills relevant to the target role.\n**Projects:** Feature 2-3 projects with links and tech stack.\n\nKeep it to 1 page if you have < 5 years of experience.",
  ],
  interview: [
    "Here are key interview preparation tips:\n\n**Technical Preparation:**\n• Practice 2-3 LeetCode problems daily (focus on Medium)\n• Review system design concepts\n• Know your projects inside-out — be ready to explain architecture decisions\n\n**Behavioral Questions:**\n• Use the STAR method (Situation, Task, Action, Result)\n• Prepare stories about teamwork, conflict resolution, and leadership\n\n**During the Interview:**\n• Think out loud — interviewers want to see your thought process\n• Ask clarifying questions before coding\n• Test your solution with edge cases\n\n**Pro tip:** Research the company's tech stack and recent blog posts.",
    "Ace your technical interview with this approach:\n\n**Before:**\n• Study the company's products and tech blog\n• Review fundamentals: data structures, algorithms, system design\n• Practice on a whiteboard or shared editor\n\n**During:**\n• Repeat the question back to confirm understanding\n• Start with brute force, then optimize\n• Communicate trade-offs\n\n**After:**\n• Send a thank-you email within 24 hours\n• Reflect on areas for improvement",
  ],
  learning: [
    "Here's a comprehensive learning path for full-stack development:\n\n**Phase 1: Foundations (Months 1-2)**\n• HTML5, CSS3 (Flexbox, Grid)\n• JavaScript ES6+ fundamentals\n• Git & GitHub workflow\n\n**Phase 2: Frontend (Months 3-4)**\n• React.js with Hooks\n• State management (Redux/Zustand)\n• Responsive design & accessibility\n\n**Phase 3: Backend (Months 5-6)**\n• Node.js & Express\n• REST API design\n• MongoDB & PostgreSQL\n\n**Phase 4: Advanced (Months 7-8)**\n• Authentication & Security\n• Docker & CI/CD\n• Cloud deployment (AWS/Vercel)",
  ],
  career: [
    "Great question! Here are my top recommendations for your career growth:\n\n**1. Strengthen Your Core Skills**\nFocus on mastering JavaScript/TypeScript deeply. Understanding closures, async patterns, and the event loop will set you apart.\n\n**2. Build Real Projects**\nCreate 2-3 portfolio projects that solve real problems. This demonstrates practical ability far better than tutorials.\n\n**3. Network Strategically**\nJoin developer communities, attend meetups, and engage on platforms like Twitter/X and LinkedIn.\n\n**4. Target Your Job Search**\nCustomize your resume for each application. Use keywords from the job description and quantify your achievements.",
    "Career paths for a developer in 2026:\n\n**Individual Contributor Track:**\nJunior → Mid → Senior → Staff → Principal Engineer\n\n**Management Track:**\nSenior Dev → Tech Lead → Engineering Manager → VP of Engineering\n\n**Specialist Tracks:**\n• Developer Advocate\n• Solutions Architect\n• Security Engineer\n• ML/AI Engineer\n\nFocus on depth in 1-2 areas while maintaining breadth. The most successful engineers have T-shaped skills.",
  ],
  general: [
    "I'd be happy to help! Here's what I suggest:\n\n**Identify Your Strengths**\nTake stock of what you're good at and what you enjoy. The intersection of skill and passion leads to the best career outcomes.\n\n**Set Clear Goals**\nDefine where you want to be in 6 months and 2 years. Break these into weekly actionable steps.\n\n**Stay Consistent**\nCode at least 1 hour every day. Consistency beats intensity.\n\n**Build in Public**\nShare your journey on social media. This builds your brand and attracts opportunities you wouldn't find otherwise.",
  ],
};

function getAIResponse(message) {
  const lower = message.toLowerCase();
  let category = 'general';

  if (lower.includes('resume') || lower.includes('cv')) category = 'resume';
  else if (lower.includes('interview') || lower.includes('mock')) category = 'interview';
  else if (lower.includes('learn') || lower.includes('course') || lower.includes('path') || lower.includes('roadmap')) category = 'learning';
  else if (lower.includes('career') || lower.includes('job') || lower.includes('salary') || lower.includes('growth')) category = 'career';

  const templates = responseTemplates[category];
  return templates[Math.floor(Math.random() * templates.length)];
}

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

    // Save user message
    const userMessage = await ChatMessage.create({
      user: req.user.id,
      role: 'user',
      content: content.trim(),
      sessionId: sid,
    });

    // Generate AI response
    const aiContent = getAIResponse(content);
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
