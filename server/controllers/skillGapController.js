const User = require('../models/User');

// Role skill requirements database
const roleSkillMap = {
  fullstack: {
    title: 'Full Stack Developer',
    categories: [
      {
        name: 'Frontend',
        skills: [
          { name: 'React', required: 90 },
          { name: 'TypeScript', required: 80 },
          { name: 'CSS/Sass', required: 75 },
          { name: 'Next.js', required: 70 },
          { name: 'Testing (Jest)', required: 65 },
        ],
      },
      {
        name: 'Backend',
        skills: [
          { name: 'Node.js', required: 85 },
          { name: 'Express', required: 80 },
          { name: 'PostgreSQL', required: 75 },
          { name: 'MongoDB', required: 70 },
          { name: 'REST API Design', required: 85 },
        ],
      },
      {
        name: 'DevOps & Tools',
        skills: [
          { name: 'Git/GitHub', required: 90 },
          { name: 'Docker', required: 70 },
          { name: 'CI/CD', required: 65 },
          { name: 'AWS Basics', required: 60 },
          { name: 'Linux', required: 55 },
        ],
      },
    ],
  },
  frontend: {
    title: 'Frontend Developer',
    categories: [
      {
        name: 'Core',
        skills: [
          { name: 'HTML/CSS', required: 95 },
          { name: 'JavaScript', required: 90 },
          { name: 'TypeScript', required: 80 },
          { name: 'Responsive Design', required: 85 },
          { name: 'Accessibility', required: 70 },
        ],
      },
      {
        name: 'Frameworks',
        skills: [
          { name: 'React', required: 90 },
          { name: 'Next.js', required: 75 },
          { name: 'State Management', required: 80 },
          { name: 'Tailwind CSS', required: 70 },
          { name: 'Testing', required: 65 },
        ],
      },
      {
        name: 'Tools',
        skills: [
          { name: 'Git', required: 85 },
          { name: 'Webpack/Vite', required: 70 },
          { name: 'Figma', required: 60 },
          { name: 'Performance', required: 75 },
          { name: 'DevTools', required: 80 },
        ],
      },
    ],
  },
  backend: {
    title: 'Backend Developer',
    categories: [
      {
        name: 'Languages',
        skills: [
          { name: 'Node.js', required: 90 },
          { name: 'Python', required: 70 },
          { name: 'Java', required: 60 },
          { name: 'Go', required: 50 },
          { name: 'SQL', required: 85 },
        ],
      },
      {
        name: 'Frameworks & DB',
        skills: [
          { name: 'Express', required: 85 },
          { name: 'PostgreSQL', required: 80 },
          { name: 'MongoDB', required: 75 },
          { name: 'Redis', required: 65 },
          { name: 'GraphQL', required: 60 },
        ],
      },
      {
        name: 'Infrastructure',
        skills: [
          { name: 'Docker', required: 80 },
          { name: 'AWS', required: 75 },
          { name: 'CI/CD', required: 70 },
          { name: 'Kubernetes', required: 55 },
          { name: 'Security', required: 80 },
        ],
      },
    ],
  },
  datascience: {
    title: 'Data Scientist',
    categories: [
      {
        name: 'Core',
        skills: [
          { name: 'Python', required: 95 },
          { name: 'Statistics', required: 90 },
          { name: 'SQL', required: 80 },
          { name: 'R', required: 60 },
          { name: 'Data Visualization', required: 80 },
        ],
      },
      {
        name: 'ML/AI',
        skills: [
          { name: 'Scikit-learn', required: 85 },
          { name: 'TensorFlow/PyTorch', required: 75 },
          { name: 'NLP', required: 65 },
          { name: 'Deep Learning', required: 70 },
          { name: 'Feature Engineering', required: 80 },
        ],
      },
      {
        name: 'Tools',
        skills: [
          { name: 'Jupyter', required: 85 },
          { name: 'Pandas/Numpy', required: 90 },
          { name: 'Git', required: 70 },
          { name: 'Cloud ML', required: 55 },
          { name: 'MLOps', required: 50 },
        ],
      },
    ],
  },
  devops: {
    title: 'DevOps Engineer',
    categories: [
      {
        name: 'Core',
        skills: [
          { name: 'Linux', required: 90 },
          { name: 'Bash/Shell', required: 85 },
          { name: 'Python', required: 75 },
          { name: 'Networking', required: 80 },
          { name: 'Security', required: 75 },
        ],
      },
      {
        name: 'Containers & Cloud',
        skills: [
          { name: 'Docker', required: 90 },
          { name: 'Kubernetes', required: 85 },
          { name: 'AWS', required: 85 },
          { name: 'Terraform', required: 80 },
          { name: 'Ansible', required: 65 },
        ],
      },
      {
        name: 'CI/CD & Monitoring',
        skills: [
          { name: 'Jenkins/GHA', required: 85 },
          { name: 'Git', required: 90 },
          { name: 'Prometheus', required: 70 },
          { name: 'ELK Stack', required: 60 },
          { name: 'Grafana', required: 65 },
        ],
      },
    ],
  },
  mobile: {
    title: 'Mobile Developer',
    categories: [
      {
        name: 'Core',
        skills: [
          { name: 'JavaScript', required: 85 },
          { name: 'React Native', required: 90 },
          { name: 'TypeScript', required: 80 },
          { name: 'Swift', required: 60 },
          { name: 'Kotlin', required: 60 },
        ],
      },
      {
        name: 'Mobile',
        skills: [
          { name: 'Navigation', required: 85 },
          { name: 'State Management', required: 80 },
          { name: 'API Integration', required: 85 },
          { name: 'UI/UX', required: 75 },
          { name: 'Push Notifications', required: 65 },
        ],
      },
      {
        name: 'Tools',
        skills: [
          { name: 'Git', required: 85 },
          { name: 'App Store Deploy', required: 70 },
          { name: 'Testing', required: 70 },
          { name: 'Firebase', required: 65 },
          { name: 'Performance', required: 70 },
        ],
      },
    ],
  },
};

const { generateSkillGapAnalysis } = require('../utils/geminiEvaluator');

// @desc    Analyze skill gap for a role
// @route   POST /api/skillgap/analyze
// @access  Private
exports.analyzeSkillGap = async (req, res) => {
  try {
    const { role, customRole } = req.body;

    const roleData = roleSkillMap[role];
    if (!roleData && !customRole) {
      return res.status(400).json({ success: false, message: 'Select a valid role' });
    }

    const user = await User.findById(req.user.id);
    const userSkills = (user.skills || []).map((s) => s.toLowerCase());
    const userBio = user.bio || '';
    const roleName = roleData ? roleData.title : customRole;

    // Try Gemini first
    if (process.env.GEMINI_API_KEY) {
      console.log(`[SkillGap] Trying Gemini for role: ${roleName}`);
      const aiAnalysis = await generateSkillGapAnalysis(roleName, user.skills || [], userBio);
      
      if (aiAnalysis && aiAnalysis.categories && aiAnalysis.categories.length > 0) {
        // Enforce strong/gap/critical formats in case Gemini missed
        let validStrong = 0;
        let validGaps = 0;
        let validCritical = 0;
        const allSkillsForMatch = [];

        aiAnalysis.categories.forEach(cat => {
          if (cat.skills) {
            cat.skills.forEach(skill => {
               const diff = skill.required - skill.level;
               let expectedStatus = diff <= 5 ? 'strong' : diff <= 25 ? 'gap' : 'critical';
               skill.status = expectedStatus; // force proper status calculation
               allSkillsForMatch.push(skill);
               if (expectedStatus === 'strong') validStrong++;
               else if (expectedStatus === 'gap') validGaps++;
               else validCritical++;
            });
          }
        });

        const matchScore = allSkillsForMatch.length > 0 ? Math.round(
          allSkillsForMatch.reduce((sum, s) => sum + Math.min(100, (s.level / s.required) * 100), 0) / allSkillsForMatch.length
        ) : aiAnalysis.matchScore || 0;

        aiAnalysis.strong = validStrong;
        aiAnalysis.gaps = validGaps;
        aiAnalysis.critical = validCritical;
        aiAnalysis.matchScore = matchScore;

        console.log(`[SkillGap] Gemini analysis succeeded.`);
        return res.json({
          success: true,
          analysis: aiAnalysis,
        });
      }
    }

    console.log(`[SkillGap] Falling back to heuristic analysis.`);
    // Fallback: Compute skill levels based on user's listed skills
    const target = roleData || roleSkillMap.fullstack; // fallback

    const categories = target.categories.map((cat) => ({
      name: cat.name,
      skills: cat.skills.map((skill) => {
        const hasSkill = userSkills.some(
          (us) => us.includes(skill.name.toLowerCase()) || skill.name.toLowerCase().includes(us)
        );
        const level = hasSkill
          ? Math.min(skill.required, 40 + Math.floor(Math.random() * 55))
          : 5 + Math.floor(Math.random() * 30);
        const diff = skill.required - level;
        const status = diff <= 5 ? 'strong' : diff <= 25 ? 'gap' : 'critical';
        return { name: skill.name, level, required: skill.required, status };
      }),
    }));

    // Match score
    const allSkills = categories.flatMap((c) => c.skills);
    const matchScore = Math.round(
      allSkills.reduce((sum, s) => sum + Math.min(100, (s.level / s.required) * 100), 0) / allSkills.length
    );

    // Recommendations
    const gaps = allSkills.filter((s) => s.status !== 'strong').sort((a, b) => a.level - b.level);
    const recommendations = gaps.slice(0, 6).map((s) => ({
      skill: s.name,
      priority: s.status === 'critical' ? 'high' : 'medium',
      resource: `Learn ${s.name} — Online Course`,
      time: `${Math.ceil((s.required - s.level) / 10)} weeks`,
    }));

    res.json({
      success: true,
      analysis: {
        role: roleName,
        matchScore,
        strong: allSkills.filter((s) => s.status === 'strong').length,
        gaps: allSkills.filter((s) => s.status === 'gap').length,
        critical: allSkills.filter((s) => s.status === 'critical').length,
        categories,
        recommendations,
      },
    });
  } catch (error) {
    console.error('Skill gap error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
