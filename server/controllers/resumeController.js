const User = require('../models/User');
const Resume = require('../models/Resume');
const fs = require('fs');
const path = require('path');
const { awardPointsWithActivity } = require('../utils/engagement');
const { buildResumeInsights, mergeSuggestions } = require('../utils/resumeInsights');

const ML_API_URL = process.env.ML_API_URL || 'http://localhost:5001';

function isUsableResumeText(text) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (normalized.length < 180) return false;

  const alphaWords = normalized.match(/[A-Za-z]{2,}/g) || [];
  if (alphaWords.length < 35) return false;

  const printableRatio = Array.from(normalized).filter((ch) => ch.isPrintable?.() || /\s/.test(ch) || ch >= ' ').length / Math.max(normalized.length, 1);
  return printableRatio >= 0.85;
}

// Keywords banks for analysis (fallback)
const domainKeywords = {
  'INFORMATION-TECHNOLOGY': ['python', 'java', 'javascript', 'react', 'node.js', 'sql', 'aws', 'docker', 'machine learning', 'api', 'agile', 'git', 'c++', 'c#', 'cloud computing', 'html', 'css', 'typescript', 'mongodb', 'postgresql', 'kubernetes', 'azure'],
  'ACCOUNTANT': ['accounting', 'tax', 'audit', 'gaap', 'financial reporting', 'balance sheet', 'excel', 'quickbooks', 'reconciliation', 'budgeting', 'cpa', 'forecasting'],
  'FINANCE': ['financial analysis', 'valuation', 'excel', 'bloomberg', 'risk management', 'portfolio', 'investment', 'modeling', 'sql', 'dcf', 'mergers', 'equities'],
  'HEALTHCARE': ['patient care', 'emr', 'epic', 'hipaa', 'nursing', 'clinical', 'triage', 'vital signs', 'cpr', 'bls', 'icd-10', 'treatment'],
  'HR': ['recruitment', 'talent acquisition', 'employee relations', 'onboarding', 'performance management', 'workday', 'payroll', 'benefits', 'compliance', 'sourcing'],
  'SALES': ['b2b', 'crm', 'salesforce', 'pipeline management', 'negotiation', 'lead generation', 'closing', 'cold calling', 'account management', 'quota'],
  'DESIGNER': ['figma', 'ui/ux', 'wireframing', 'prototyping', 'adobe', 'photoshop', 'illustrator', 'user research', 'typography', 'visual design'],
  'TEACHER': ['curriculum development', 'lesson planning', 'classroom management', 'student assessment', 'differentiated instruction', 'special education', 'teaching', 'stem'],
  'CONSTRUCTION': ['project management', 'autocad', 'scheduling', 'osha', 'estimation', 'quality control', 'blueprint reading', 'contract administration', 'safety'],
  'BANKING': ['credit analysis', 'risk management', 'kyc', 'aml', 'loan processing', 'treasury', 'compliance', 'customer relationship', 'branch operations'],
  'BPO': ['customer service', 'quality assurance', 'sla', 'kpi', 'team management', 'training', 'inbound', 'outbound', 'first call resolution'],
  'PUBLIC-RELATIONS': ['media relations', 'press release', 'crisis management', 'social media', 'content creation', 'brand management', 'event planning', 'copywriting'],
  'ENGINEERING': ['autocad', 'solidworks', 'matlab', 'manufacturing', 'quality assurance', 'project management', 'testing', 'six sigma', 'fea', 'robotics'],
  'BUSINESS-DEVELOPMENT': ['business strategy', 'lead generation', 'market research', 'strategic partnership', 'b2b', 'crm', 'negotiation', 'revenue growth'],
  'MARKETING': ['seo', 'social media', 'content marketing', 'google analytics', 'email marketing', 'campaign management', 'brand awareness', 'ppc'],
  'ARTS': ['painting', 'drawing', 'sculpture', 'illustration', 'graphic design', 'exhibition', 'curation', 'art history', 'contemporary art'],
  'AUTOMOBILE': ['automotive engineering', 'vehicle design', 'engine', 'solidworks', 'manufacturing', 'quality control', 'testing', 'electric vehicle'],
  'AVIATION': ['flight operations', 'safety management', 'aircraft maintenance', 'navigation', 'faa', 'meteorology', 'atc'],
  'CHEF': ['culinary arts', 'menu planning', 'kitchen management', 'food safety', 'inventory management', 'recipe development', 'cuisine'],
  'CONSULTANT': ['management consulting', 'business analysis', 'strategy', 'process improvement', 'change management', 'project management', 'data analysis', 'stakeholder management'],
  'FITNESS': ['personal training', 'group fitness', 'nutrition', 'strength training', 'anatomy', 'exercise physiology', 'cpr', 'client assessment'],
  'ADVOCATE': ['legal research', 'litigation', 'contract law', 'corporate law', 'client counseling', 'brief writing', 'mediation', 'compliance'],
  'AGRICULTURE': ['farming', 'crop management', 'agronomy', 'soil science', 'pest management', 'fertilizer', 'agricultural economics', 'supply chain'],
  'APPAREL': ['fashion design', 'garment construction', 'pattern making', 'merchandising', 'textile', 'trend forecasting', 'quality control', 'retail'],
};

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

function analyzeResumeText(text, category = 'INFORMATION-TECHNOLOGY', user = {}) {
  return buildResumeInsights(text, user, category);
}

// @desc    Upload and analyze a resume
// @route   POST /api/resume/analyze
// @access  Private
exports.analyzeResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a resume file' });
    }

    const user = await User.findById(req.user.id).select('skills careerGoal bio');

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
    } else if (req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
               req.file.originalname?.toLowerCase().endsWith('.docx')) {
      // For DOCX — use Mammoth for proper extraction
      const mammoth = require('mammoth');
      const buffer = fs.readFileSync(req.file.path);
      try {
        const result = await mammoth.extractRawText({ buffer });
        rawText = result.value;
      } catch (docxError) {
        console.warn('Mammoth extraction failed, falling back to UTF-8:', docxError.message);
        rawText = buffer.toString('utf-8').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
      }
    } else {
      // For unknown formats — attempt UTF-8 extraction
      const buffer = fs.readFileSync(req.file.path);
      rawText = buffer.toString('utf-8').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    }

    if (!isUsableResumeText(rawText)) {
      return res.status(400).json({
        success: false,
        message: 'Could not extract readable resume text. Please upload a clearer PDF or TXT file.',
      });
    }

    // Try ML model first, fall back to rule-based analysis
    let analysis = await getMLAnalysis(rawText);
    const usedML = !!analysis;
    const heuristicAnalysis = analyzeResumeText(rawText, analysis?.category || 'INFORMATION-TECHNOLOGY', user || {});

    if (!analysis) {
      analysis = heuristicAnalysis;
    } else {
      analysis = {
        ...analysis,
        humanReadableScore: heuristicAnalysis.humanReadableScore,
        projectQuality: heuristicAnalysis.projectQuality,
        roleFit: heuristicAnalysis.roleFit,
        skillDepth: heuristicAnalysis.skillDepth,
        careerDirection: heuristicAnalysis.careerDirection,
        jobReadiness: heuristicAnalysis.jobReadiness,
        distinctiveness: heuristicAnalysis.distinctiveness,
        topCategories: analysis.topCategories && analysis.topCategories.length > 0 ? analysis.topCategories : heuristicAnalysis.topCategories,
        category: analysis.category || heuristicAnalysis.category,
        keywords: analysis.keywords && analysis.keywords.found ? analysis.keywords : heuristicAnalysis.keywords,
        sections: analysis.sections && analysis.sections.length > 0 ? analysis.sections : heuristicAnalysis.sections,
        suggestions: mergeSuggestions(analysis.suggestions || [], heuristicAnalysis.suggestions || []),
      };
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

    await awardPointsWithActivity({
      userId: req.user.id,
      type: 'resume',
      title: 'Resume Analyzed',
      detail: `ATS Score: ${analysis.atsCompatibility}${analysis.jobReadiness?.targetRole ? ` | Job readiness: ${analysis.jobReadiness.targetRole} ${analysis.jobReadiness.score || 0}%` : ''}`,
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
