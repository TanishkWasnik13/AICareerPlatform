const Roadmap = require('../models/Roadmap');
const Activity = require('../models/Activity');
const User = require('../models/User');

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
  const allMilestones = phases.flatMap((p) => p.milestones);
  const done = allMilestones.filter((m) => m.done).length;
  return Math.round((done / allMilestones.length) * 100);
}

// @desc    Get or create user roadmap
// @route   GET /api/roadmap
// @access  Private
exports.getRoadmap = async (req, res) => {
  try {
    let roadmap = await Roadmap.findOne({ user: req.user.id });
    if (!roadmap) {
      roadmap = await Roadmap.create({
        user: req.user.id,
        phases: defaultPhases,
        overallProgress: calculateProgress(defaultPhases),
        timeInvested: '48h',
        estimatedCompletion: 'Mar 2026',
      });
    }
    res.json({ success: true, roadmap });
  } catch (error) {
    console.error('Get roadmap error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Toggle milestone completion
// @route   PUT /api/roadmap/milestone
// @access  Private
exports.toggleMilestone = async (req, res) => {
  try {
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
      await User.findByIdAndUpdate(req.user.id, { $inc: { points: 20 } });
      await Activity.create({
        user: req.user.id,
        type: 'roadmap',
        title: 'Milestone Completed',
        detail: `${milestone.title} — ${phase.title}`,
        points: 20,
      });
    }

    res.json({ success: true, roadmap });
  } catch (error) {
    console.error('Toggle milestone error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
