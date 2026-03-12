const Interview = require('../models/Interview');
const Activity = require('../models/Activity');
const User = require('../models/User');
const path = require('path');
const fs = require('fs');

// Question banks per type
const questionBanks = {
  behavioral: [
    "Tell me about a challenging project you've worked on and how you overcame obstacles.",
    "Describe a time when you had a conflict with a teammate and how you resolved it.",
    "Give an example of a time you showed leadership.",
    "Tell me about a time you failed and what you learned from it.",
    "Describe a situation where you had to meet a tight deadline.",
    "How do you handle feedback or criticism?",
    "Tell me about a time you went above and beyond your role.",
    "Describe a time you had to adapt to a major change at work.",
  ],
  technical: [
    "How do you approach debugging a complex issue in production?",
    "Explain the difference between SQL and NoSQL databases.",
    "What is the event loop in JavaScript and how does it work?",
    "Describe the concept of closures in JavaScript.",
    "How would you optimize a slow database query?",
    "Explain RESTful API design principles.",
    "What are the SOLID principles in software design?",
    "How does garbage collection work in your preferred language?",
  ],
  'system-design': [
    "How would you design a URL shortener service?",
    "Design a chat application like Slack.",
    "How would you design a video streaming platform?",
    "Design a notification system for a social media app.",
    "How would you design an online marketplace like Amazon?",
  ],
  hr: [
    "Why do you want to work at this company?",
    "Where do you see yourself in 5 years?",
    "What are your salary expectations?",
    "What's your approach to code reviews?",
    "Why are you leaving your current position?",
    "What motivates you in your work?",
    "How do you handle work-life balance?",
    "Describe your ideal work environment.",
    "What are your strengths and weaknesses?",
    "Do you prefer working alone or in a team?",
    "What's the most interesting project you've worked on?",
    "How do you stay updated with new technologies?",
  ],
};

// AI scoring simulation (in production, feed video to an ML model)
function generateScores() {
  const base = 60 + Math.floor(Math.random() * 25);
  return {
    overall: base + Math.floor(Math.random() * 10),
    confidence: base + Math.floor(Math.random() * 15),
    clarity: base - 5 + Math.floor(Math.random() * 20),
    relevance: base + Math.floor(Math.random() * 15),
    structure: base - 5 + Math.floor(Math.random() * 15),
  };
}

function generateFeedback(scores) {
  const tips = [];
  if (scores.confidence >= 80) tips.push('Great confidence throughout the interview — keep it up!');
  else tips.push('Work on projecting more confidence — practice power posing before interviews.');

  if (scores.clarity >= 80) tips.push('Your answers were clear and well-articulated.');
  else tips.push('Consider structuring answers using the STAR method for more clarity.');

  if (scores.relevance >= 80) tips.push('Strong use of specific examples in your responses.');
  else tips.push('Try to include more relevant examples from your direct experience.');

  if (scores.structure >= 80) tips.push('Excellent answer structure — logical flow was consistent.');
  else tips.push('Work on reducing filler words and organizing your thoughts before speaking.');

  tips.push('Maintain good eye contact with the camera to simulate real interview conditions.');
  return tips;
}

// @desc    Start a new interview session
// @route   POST /api/interview/start
// @access  Private
exports.startInterview = async (req, res) => {
  try {
    const { type } = req.body;
    if (!type || !questionBanks[type]) {
      return res.status(400).json({ success: false, message: 'Invalid interview type' });
    }

    const bank = questionBanks[type];
    const count = type === 'system-design' ? 5 : type === 'technical' ? 8 : type === 'hr' ? 12 : 10;
    const shuffled = [...bank].sort(() => 0.5 - Math.random()).slice(0, Math.min(count, bank.length));

    const interview = await Interview.create({
      user: req.user.id,
      type,
      questions: shuffled.map((text) => ({ text, videoPath: '', duration: 0 })),
    });

    res.status(201).json({
      success: true,
      interview: {
        _id: interview._id,
        type: interview.type,
        questions: interview.questions.map((q) => ({ _id: q._id, text: q.text })),
      },
    });
  } catch (error) {
    console.error('Start interview error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Upload video answer for a question
// @route   POST /api/interview/:id/upload/:questionId
// @access  Private
exports.uploadAnswer = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No video file uploaded' });
    }

    const interview = await Interview.findOne({ _id: req.params.id, user: req.user.id });
    if (!interview) return res.status(404).json({ success: false, message: 'Interview not found' });

    const qIndex = parseInt(req.params.questionIndex);
    const question = interview.questions[qIndex];
    if (!question) return res.status(404).json({ success: false, message: 'Question not found' });

    question.videoPath = req.file.path;
    question.duration = parseInt(req.body.duration) || 0;
    await interview.save();

    res.json({ success: true, message: 'Video uploaded', questionId: question._id });
  } catch (error) {
    console.error('Upload answer error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Finish interview and get scores
// @route   POST /api/interview/:id/finish
// @access  Private
exports.finishInterview = async (req, res) => {
  try {
    const interview = await Interview.findOne({ _id: req.params.id, user: req.user.id });
    if (!interview) return res.status(404).json({ success: false, message: 'Interview not found' });

    const totalDuration = interview.questions.reduce((sum, q) => sum + q.duration, 0);
    const scores = generateScores();
    const feedback = generateFeedback(scores);

    interview.status = 'completed';
    interview.scores = scores;
    interview.feedback = feedback;
    interview.duration = totalDuration;
    await interview.save();

    // Award points
    await User.findByIdAndUpdate(req.user.id, { $inc: { points: 50 } });
    await Activity.create({
      user: req.user.id,
      type: 'interview',
      title: 'Completed Mock Interview',
      detail: `${interview.type} — Score: ${scores.overall}%`,
      points: 50,
    });

    res.json({ success: true, interview });
  } catch (error) {
    console.error('Finish interview error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get all interviews for user
// @route   GET /api/interview
// @access  Private
exports.getInterviews = async (req, res) => {
  try {
    const interviews = await Interview.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .select('-questions.videoPath');
    res.json({ success: true, interviews });
  } catch (error) {
    console.error('Get interviews error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get single interview
// @route   GET /api/interview/:id
// @access  Private
exports.getInterview = async (req, res) => {
  try {
    const interview = await Interview.findOne({ _id: req.params.id, user: req.user.id });
    if (!interview) return res.status(404).json({ success: false, message: 'Interview not found' });
    res.json({ success: true, interview });
  } catch (error) {
    console.error('Get interview error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
