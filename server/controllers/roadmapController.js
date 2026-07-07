const Roadmap = require('../models/Roadmap');
const User = require('../models/User');
const Resume = require('../models/Resume');
const { awardPointsWithActivity } = require('../utils/engagement');

const defaultPhases = [
  {
    phase: 1, title: 'Foundation', duration: '4 weeks', status: 'completed', color: '#00e09e',
    milestones: [
      { title: 'HTML & CSS Mastery', type: 'course', done: true },
      { title: 'JavaScript Fundamentals', type: 'course', done: true },
      { title: 'Git & GitHub Workflow', type: 'course', done: true },
      { title: 'Build Portfolio Website', type: 'project', done: true },
    ],
  },
  {
    phase: 2, title: 'Frontend Mastery', duration: '6 weeks', status: 'completed', color: '#7c6cf0',
    milestones: [
      { title: 'React.js Deep Dive', type: 'course', done: true },
      { title: 'State Management', type: 'course', done: true },
      { title: 'Build E-Commerce UI', type: 'project', done: true },
      { title: 'Frontend Challenge 1', type: 'challenge', done: true },
    ],
  },
  {
    phase: 3, title: 'Backend Development', duration: '6 weeks', status: 'in-progress', color: '#00d4cf',
    milestones: [
      { title: 'Node.js & Express', type: 'course', done: true },
      { title: 'Database Design', type: 'course', done: false },
      { title: 'Build REST API', type: 'project', done: false },
      { title: 'Backend Challenge', type: 'challenge', done: false },
    ],
  },
  {
    phase: 4, title: 'Full Stack Integration', duration: '4 weeks', status: 'locked', color: '#ff6b9d',
    milestones: [
      { title: 'Full Stack Project', type: 'project', done: false },
      { title: 'Authentication & Security', type: 'course', done: false },
      { title: 'Deployment & DevOps', type: 'course', done: false },
      { title: 'Integration Challenge', type: 'challenge', done: false },
    ],
  },
  {
    phase: 5, title: 'Advanced & Job Ready', duration: '4 weeks', status: 'locked', color: '#ffd166',
    milestones: [
      { title: 'System Design Basics', type: 'course', done: false },
      { title: 'DSA Practice (50 problems)', type: 'challenge', done: false },
      { title: 'Build Capstone Project', type: 'project', done: false },
      { title: 'Mock Interviews (5)', type: 'challenge', done: false },
    ],
  },
];

function calculateProgress(phases) {
  const allMilestones = phases.flatMap((p) => (Array.isArray(p.milestones) ? p.milestones : []));
  if (!allMilestones.length) return 0;
  const done = allMilestones.filter((m) => m.done).length;
  return Math.round((done / allMilestones.length) * 100);
}

const VALID_PHASE_STATUS = new Set(['completed', 'in-progress', 'locked']);
const VALID_MILESTONE_TYPES = new Set(['course', 'project', 'challenge']);
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function sanitizeMilestones(milestones, fallbackMilestones) {
  const safeMilestones = (Array.isArray(milestones) ? milestones : [])
    .slice(0, 4)
    .map((milestone, idx) => {
      const fallback = fallbackMilestones[idx] || { title: `Milestone ${idx + 1}`, type: 'course', done: false };
      const type = VALID_MILESTONE_TYPES.has(milestone?.type) ? milestone.type : fallback.type;
      return {
        title: String(milestone?.title || fallback.title),
        type,
        done: typeof milestone?.done === 'boolean' ? milestone.done : Boolean(fallback.done),
      };
    });

  while (safeMilestones.length < 4) {
    const fallback = fallbackMilestones[safeMilestones.length] || { title: `Milestone ${safeMilestones.length + 1}`, type: 'course', done: false };
    safeMilestones.push({ ...fallback });
  }

  return safeMilestones;
}

function sanitizePhases(phases, fallbackTemplate) {
  return fallbackTemplate.map((fallbackPhase, idx) => {
    const phase = Array.isArray(phases) ? phases[idx] || {} : {};
    return {
      phase: idx + 1,
      title: String(phase?.title || fallbackPhase.title),
      duration: String(phase?.duration || fallbackPhase.duration),
      status: VALID_PHASE_STATUS.has(phase?.status) ? phase.status : fallbackPhase.status,
      color: HEX_COLOR_RE.test(phase?.color || '') ? phase.color : fallbackPhase.color,
      milestones: sanitizeMilestones(phase?.milestones, fallbackPhase.milestones || []),
    };
  });
}

function hasEnoughRoadmapData(phases) {
  return Array.isArray(phases)
    && phases.length === 5
    && phases.every((phase) => Array.isArray(phase?.milestones) && phase.milestones.length > 0);
}

const { generateCareerRoadmap } = require('../utils/geminiEvaluator');

// ── Role-Specific Static Fallback Templates ──
const roleTemplates = {
  'AI Engineer': [
    { phase: 1, title: 'Math & Python Foundations', duration: '4 weeks', status: 'completed', color: '#00e09e', milestones: [{ title: 'Python Mastery', type: 'course', done: true }, { title: 'Linear Algebra & Calculus', type: 'course', done: true }, { title: 'Statistics & Probability', type: 'course', done: true }, { title: 'Data Manipulation (Pandas)', type: 'project', done: true }] },
    { phase: 2, title: 'Machine Learning Basics', duration: '6 weeks', status: 'in-progress', color: '#7c6cf0', milestones: [{ title: 'Scikit-Learn', type: 'course', done: false }, { title: 'Supervised Learning', type: 'course', done: false }, { title: 'Unsupervised Learning', type: 'course', done: false }, { title: 'Predictive Model', type: 'project', done: false }] },
    { phase: 3, title: 'Deep Learning', duration: '8 weeks', status: 'locked', color: '#00d4cf', milestones: [{ title: 'Neural Networks', type: 'course', done: false }, { title: 'PyTorch / TensorFlow', type: 'course', done: false }, { title: 'Computer Vision (CNNs)', type: 'course', done: false }, { title: 'Image Classifier', type: 'project', done: false }] },
    { phase: 4, title: 'NLP & Advanced AI', duration: '6 weeks', status: 'locked', color: '#ff6b9d', milestones: [{ title: 'Transformers & LLMs', type: 'course', done: false }, { title: 'LangChain & RAG', type: 'course', done: false }, { title: 'Chatbot Deployment', type: 'project', done: false }, { title: 'Vector Databases', type: 'course', done: false }] },
    { phase: 5, title: 'MLOps & Production', duration: '4 weeks', status: 'locked', color: '#ffd166', milestones: [{ title: 'Model Deployment', type: 'course', done: false }, { title: 'Docker & Kubernetes', type: 'course', done: false }, { title: 'End-to-End ML Pipeline', type: 'project', done: false }, { title: 'System Design Interview', type: 'challenge', done: false }] }
  ],
  'Data Scientist': [
    { phase: 1, title: 'Data Foundations', duration: '4 weeks', status: 'completed', color: '#00e09e', milestones: [{ title: 'Python & SQL', type: 'course', done: true }, { title: 'Statistics', type: 'course', done: true }, { title: 'Data Wrangling', type: 'project', done: true }, { title: 'Math Fundamentals', type: 'course', done: true }] },
    { phase: 2, title: 'Exploratory Analysis', duration: '6 weeks', status: 'in-progress', color: '#7c6cf0', milestones: [{ title: 'Data Viz (Tableau/Matplotlib)', type: 'course', done: false }, { title: 'A/B Testing', type: 'course', done: false }, { title: 'Advanced SQL', type: 'course', done: false }, { title: 'EDA Dashboard', type: 'project', done: false }] },
    { phase: 3, title: 'Machine Learning', duration: '6 weeks', status: 'locked', color: '#00d4cf', milestones: [{ title: 'Regression & Classification', type: 'course', done: false }, { title: 'Tree-based Models', type: 'course', done: false }, { title: 'Clustering', type: 'course', done: false }, { title: 'Kaggle Competition', type: 'challenge', done: false }] },
    { phase: 4, title: 'Advanced Topics', duration: '4 weeks', status: 'locked', color: '#ff6b9d', milestones: [{ title: 'Time Series Analysis', type: 'course', done: false }, { title: 'NLP Basics', type: 'course', done: false }, { title: 'Recommendation Engine', type: 'project', done: false }, { title: 'Feature Engineering', type: 'course', done: false }] },
    { phase: 5, title: 'Job Realities', duration: '4 weeks', status: 'locked', color: '#ffd166', milestones: [{ title: 'Storytelling with Data', type: 'course', done: false }, { title: 'Cloud Data Platforms (AWS/GCP)', type: 'course', done: false }, { title: 'Capstone Analysis', type: 'project', done: false }, { title: 'Mock Interviews', type: 'challenge', done: false }] }
  ]
};

const getFallbackTemplate = (role) => {
  const normalizedRole = String(role || 'Full Stack Developer').toLowerCase();
  for (const key of Object.keys(roleTemplates)) {
    if (normalizedRole.includes(key.toLowerCase())) return roleTemplates[key];
  }
  return defaultPhases; // Full Stack fallback
};

exports.getRoadmap = async (req, res) => {
  try {
    console.log(`[Roadmap] Request: method=${req.method} origin=${req.headers.origin} auth=${req.headers.authorization ? 'present' : 'missing'}`);
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const targetRole = String(user.careerGoal || 'Full Stack Developer');
    const userSkills = (user.skills || []).map((skill) => String(skill).trim()).filter(Boolean);
    const latestResume = await Resume.findOne({ user: req.user.id }).sort({ createdAt: -1 }).select('_id');
    const hasAnalyzedResume = Boolean(latestResume);
    const hasProfileSkills = userSkills.length > 0;
    const canUseAiRoadmap = Boolean(process.env.GEMINI_API_KEY) && hasAnalyzedResume && hasProfileSkills;
    const desiredSource = canUseAiRoadmap ? 'ai' : 'default';

    let roadmap = await Roadmap.findOne({ user: req.user.id });

    const shouldRegenerate = !roadmap
      || roadmap.targetRole !== targetRole
      || roadmap.generationSource !== desiredSource
      || !hasEnoughRoadmapData(roadmap.phases);

    // Generates when source/role changes or if stored roadmap is malformed.
    if (shouldRegenerate) {
      let phasesToUse = getFallbackTemplate(targetRole);
      let generationSource = 'default';

      if (canUseAiRoadmap) {
        try {
          console.log(`[Roadmap] Generating dynamic roadmap for: ${targetRole}`);
          const aiRoadmap = await generateCareerRoadmap(targetRole, userSkills);
          if (hasEnoughRoadmapData(aiRoadmap?.phases)) {
            phasesToUse = aiRoadmap.phases;
            generationSource = 'ai';
            console.log('[Roadmap] Dynamic AI roadmap generated successfully.');
          } else {
            console.log(`[Roadmap] AI response unavailable/invalid. Using static template for ${targetRole}.`);
          }
        } catch (aiError) {
          console.error('[Roadmap] AI roadmap generation failed, using static template:', aiError?.message || aiError);
        }
      }

      const sanitizedPhases = sanitizePhases(phasesToUse, getFallbackTemplate(targetRole));

      roadmap = await Roadmap.findOneAndUpdate(
        { user: req.user.id },
        { 
          targetRole: targetRole, // Saves EXACTLY so it doesn't infinite loop
          phases: sanitizedPhases,
          overallProgress: calculateProgress(sanitizedPhases),
          generationSource,
          timeInvested: '0h',
          estimatedCompletion: '6 months'
        },
        { new: true, upsert: true }
      );
    } else {
      const sanitizedExistingPhases = sanitizePhases(roadmap.phases, getFallbackTemplate(targetRole));
      const needsRepair = JSON.stringify(sanitizedExistingPhases) !== JSON.stringify(roadmap.phases || []);
      if (needsRepair) {
        roadmap.phases = sanitizedExistingPhases;
        roadmap.overallProgress = calculateProgress(sanitizedExistingPhases);
        await roadmap.save();
      }
    }

    res.json({
      success: true,
      roadmap,
      source: roadmap.generationSource || 'default',
      eligibility: {
        hasAnalyzedResume,
        hasProfileSkills,
      },
    });
  } catch (error) {
    console.error('Get roadmap error:', error);
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : (error?.message || String(error));
    res.status(500).json({ success: false, message: msg });
  }
};

// @desc    Toggle milestone completion
// @route   PUT /api/roadmap/milestone
// @access  Private
exports.toggleMilestone = async (req, res) => {
  try {
    console.log(`[Roadmap] Toggle milestone called by user=${req.user?.id} body=${JSON.stringify(req.body)}`);
    const { phaseIndex, milestoneIndex } = req.body;
    const roadmap = await Roadmap.findOne({ user: req.user.id });
    if (!roadmap) return res.status(404).json({ success: false, message: 'Roadmap not found' });

    if (
      phaseIndex < 0 || phaseIndex >= roadmap.phases.length ||
      milestoneIndex < 0 || milestoneIndex >= roadmap.phases[phaseIndex].milestones.length
    ) {
      return res.status(400).json({ success: false, message: 'Invalid phase or milestone index' });
    }

    const phase = roadmap.phases[phaseIndex];
    if (phase.status === 'locked') {
      return res.status(400).json({ success: false, message: 'Phase is locked' });
    }

    const milestone = phase.milestones[milestoneIndex];
    milestone.done = !milestone.done;

    // Update phase status
    const allDone = phase.milestones.every((m) => m.done);
    const anyDone = phase.milestones.some((m) => m.done);
    phase.status = allDone ? 'completed' : anyDone ? 'in-progress' : 'locked';

    // Auto-unlock next phase if current is completed
    if (allDone && phaseIndex + 1 < roadmap.phases.length) {
      const next = roadmap.phases[phaseIndex + 1];
      if (next.status === 'locked') next.status = 'in-progress';
    }

    roadmap.overallProgress = calculateProgress(roadmap.phases);
    await roadmap.save();

    // Award points for completing a milestone
    if (milestone.done) {
      await awardPointsWithActivity({
        userId: req.user.id,
        type: 'roadmap',
        title: 'Milestone Completed',
        detail: `${milestone.title} — ${phase.title}`,
        points: 20,
      });
    }

    res.json({ success: true, roadmap });
  } catch (error) {
    console.error('Toggle milestone error:', error);
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : (error?.message || String(error));
    res.status(500).json({ success: false, message: msg });
  }
};
