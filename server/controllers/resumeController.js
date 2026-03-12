const Resume = require('../models/Resume');
const Activity = require('../models/Activity');
const User = require('../models/User');
const fs = require('fs');
const path = require('path');

const ML_API_URL = process.env.ML_API_URL || 'http://localhost:5001';

// Keywords banks for analysis (fallback)
const techKeywords = [
  'React', 'Node.js', 'JavaScript', 'TypeScript', 'Python', 'Java', 'C++',
  'REST API', 'GraphQL', 'MongoDB', 'PostgreSQL', 'MySQL', 'Redis',
  'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD', 'Git',
  'Agile', 'Scrum', 'TDD', 'Microservices', 'HTML', 'CSS', 'SQL',
  'Express', 'Django', 'Flask', 'Spring Boot', 'Next.js', 'Vue.js',
  'Angular', 'Svelte', 'Tailwind', 'Bootstrap', 'Sass', 'Webpack',
  'Linux', 'Terraform', 'Jenkins', 'GitHub Actions', 'Machine Learning',
];

const sectionChecks = [
  'Contact Info', 'Summary', 'Experience', 'Education', 'Skills', 'Projects',
];

const actionVerbs = [
  'led', 'developed', 'built', 'designed', 'implemented', 'architected',
  'optimized', 'created', 'launched', 'managed', 'reduced', 'increased',
  'improved', 'delivered', 'integrated', 'deployed', 'automated', 'analyzed',
];

const weakVerbs = ['helped', 'worked on', 'assisted', 'responsible for', 'participated'];

/**
 * Call the Flask ML API for resume analysis.
 * Returns ML-based analysis or null if the ML service is unavailable.
 */
async function getMLAnalysis(rawText) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(`${ML_API_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: rawText }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) return null;

    const data = await response.json();
    if (!data.success) return null;

    return {
      overallScore: data.overallScore,
      atsCompatibility: data.atsCompatibility,
      formatting: data.formatting,
      impact: data.impact,
      sections: data.sections,
      keywords: data.keywords,
      suggestions: data.suggestions,
      category: data.category,
      topCategories: data.topCategories,
    };
  } catch {
    // ML service unavailable — fall back to rule-based
    return null;
  }
}

/**
 * Fire-and-forget: send resume text to ML service for online learning.
 */
function sendFeedbackToML(rawText, scores) {
  fetch(`${ML_API_URL}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: rawText, scores }),
  }).catch(() => { /* silently ignore */ });
}

function analyzeResumeText(text) {
  const lower = text.toLowerCase();

  // Detect sections
  const sections = sectionChecks.map((name) => {
    const sectionKey = name.toLowerCase().replace(/\s+/g, '');
    const present =
      lower.includes(name.toLowerCase()) ||
      lower.includes(sectionKey) ||
      (name === 'Contact Info' && (/\S+@\S+\.\S+/.test(text) || /\d{3}[\s-]?\d{3}[\s-]?\d{4}/.test(text)));

    let score = present ? 70 + Math.floor(Math.random() * 25) : 20 + Math.floor(Math.random() * 30);

    // Boost for action verbs in experience
    if (name === 'Experience') {
      const verbCount = actionVerbs.filter((v) => lower.includes(v)).length;
      score = Math.min(100, score + verbCount * 3);
    }

    const status = score >= 80 ? 'pass' : score >= 50 ? 'warning' : 'fail';
    const feedbacks = {
      pass: `${name} section is well-structured and comprehensive.`,
      warning: `${name} could be improved — consider adding more detail or using stronger language.`,
      fail: `${name} section appears to be missing or incomplete.`,
    };

    return { name, score, status, feedback: feedbacks[status] };
  });

  // Keywords
  const found = techKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
  const missing = techKeywords
    .filter((kw) => !lower.includes(kw.toLowerCase()))
    .sort(() => 0.5 - Math.random())
    .slice(0, Math.min(8, techKeywords.length - found.length));

  // Suggestions
  const suggestions = [];
  const weakFound = weakVerbs.filter((v) => lower.includes(v));
  if (weakFound.length > 0) {
    suggestions.push({
      type: 'critical',
      text: `Replace weak verbs (${weakFound.join(', ')}) with strong action verbs like "Led", "Architected", "Optimized"`,
    });
  }
  if (!lower.includes('summary') && !lower.includes('objective') && !lower.includes('profile')) {
    suggestions.push({ type: 'improvement', text: 'Add a professional summary tailored to your target position' });
  }
  if (found.length < 5) {
    suggestions.push({ type: 'critical', text: 'Include more relevant technical keywords to improve ATS ranking' });
  }
  const hasMetrics = /\d+%|\$\d+|\d+ (users|customers|clients|projects|team|members)/i.test(text);
  if (!hasMetrics) {
    suggestions.push({ type: 'critical', text: 'Add measurable outcomes and metrics to your bullet points' });
  }
  suggestions.push({ type: 'tip', text: 'Keep resume to 1-2 pages for optimal ATS compatibility' });
  if (!lower.includes('certification') && !lower.includes('certified')) {
    suggestions.push({ type: 'improvement', text: 'Add relevant certifications to strengthen your profile' });
  }

  // Scores
  const sectionAvg = sections.reduce((sum, s) => sum + s.score, 0) / sections.length;
  const keywordScore = Math.min(100, Math.round((found.length / 15) * 100));
  const atsCompatibility = Math.round((sectionAvg * 0.4 + keywordScore * 0.6));
  const formatting = sections.filter((s) => s.status !== 'fail').length >= 4
    ? 75 + Math.floor(Math.random() * 20)
    : 40 + Math.floor(Math.random() * 30);
  const impact = hasMetrics ? 80 + Math.floor(Math.random() * 15) : 50 + Math.floor(Math.random() * 25);
  const overallScore = Math.round(sectionAvg * 0.3 + atsCompatibility * 0.3 + formatting * 0.2 + impact * 0.2);

  return {
    overallScore,
    atsCompatibility,
    formatting,
    impact,
    sections,
    keywords: { found, missing },
    suggestions,
  };
}

// @desc    Upload and analyze a resume
// @route   POST /api/resume/analyze
// @access  Private
exports.analyzeResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a resume file' });
    }

    let rawText = '';

    // Extract text from uploaded file
    if (req.file.mimetype === 'application/pdf') {
      const { PDFParse } = require('pdf-parse');
      const buffer = fs.readFileSync(req.file.path);
      const parser = new PDFParse({ data: buffer });
      const data = await parser.getText();
      rawText = data.text;
      await parser.destroy();
    } else if (req.file.mimetype === 'text/plain') {
      rawText = fs.readFileSync(req.file.path, 'utf-8');
    } else {
      // For DOCX — extract raw text (basic)
      const buffer = fs.readFileSync(req.file.path);
      rawText = buffer.toString('utf-8').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    }

    // Try ML model first, fall back to rule-based analysis
    let analysis = await getMLAnalysis(rawText);
    const usedML = !!analysis;
    if (!analysis) {
      analysis = analyzeResumeText(rawText);
    }

    const resume = await Resume.create({
      user: req.user.id,
      fileName: req.file.originalname,
      filePath: req.file.path,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      rawText: rawText.substring(0, 10000), // store first 10k chars
      ...analysis,
    });

    // If ML was used, also send feedback for online learning
    if (usedML) {
      sendFeedbackToML(rawText, {
        overall_score: analysis.overallScore,
        ats_score: analysis.atsCompatibility,
        formatting_score: analysis.formatting,
        impact_score: analysis.impact,
      });
    }

    // Award points
    await User.findByIdAndUpdate(req.user.id, { $inc: { points: 30 } });
    await Activity.create({
      user: req.user.id,
      type: 'resume',
      title: 'Resume Analyzed',
      detail: `ATS Score: ${analysis.atsCompatibility}`,
      points: 30,
    });

    res.status(201).json({ success: true, resume, mlPowered: usedML });
  } catch (error) {
    console.error('Resume analysis error:', error);
    res.status(500).json({ success: false, message: 'Error analyzing resume' });
  }
};

// @desc    Get user's resume analyses
// @route   GET /api/resume
// @access  Private
exports.getResumes = async (req, res) => {
  try {
    const resumes = await Resume.find({ user: req.user.id }).sort({ createdAt: -1 }).select('-rawText');
    res.json({ success: true, resumes });
  } catch (error) {
    console.error('Get resumes error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get single resume analysis
// @route   GET /api/resume/:id
// @access  Private
exports.getResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user.id });
    if (!resume) return res.status(404).json({ success: false, message: 'Resume not found' });
    res.json({ success: true, resume });
  } catch (error) {
    console.error('Get resume error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Delete a resume analysis
// @route   DELETE /api/resume/:id
// @access  Private
exports.deleteResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user.id });
    if (!resume) return res.status(404).json({ success: false, message: 'Resume not found' });

    // Delete the uploaded file
    if (fs.existsSync(resume.filePath)) {
      fs.unlinkSync(resume.filePath);
    }

    await Resume.deleteOne({ _id: resume._id });
    res.json({ success: true, message: 'Resume deleted' });
  } catch (error) {
    console.error('Delete resume error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
