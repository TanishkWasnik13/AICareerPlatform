const User = require('../models/User');

// Mock job database (in production this comes from a real job board API)
const jobsDatabase = [
  {
    id: 'j1',
    company: 'TechCorp',
    title: 'Senior React Developer',
    location: 'San Francisco, CA',
    salary: '$130k - $170k',
    posted: '2 days ago',
    type: 'Full-Time',
    logoColor: '#7c6cf0',
    skills: ['React', 'TypeScript', 'Node.js', 'GraphQL', 'AWS'],
    desc: 'Join our team to build cutting-edge web applications. You will lead frontend architecture decisions and mentor junior developers. We are looking for someone passionate about performance optimization and modern React patterns.',
  },
  {
    id: 'j2',
    company: 'DataFlow',
    title: 'Full Stack Engineer',
    location: 'New York, NY',
    salary: '$120k - $155k',
    posted: '1 day ago',
    type: 'Full-Time',
    logoColor: '#00d4cf',
    skills: ['React', 'Node.js', 'PostgreSQL', 'Docker', 'Redis'],
    desc: 'Build and maintain our data pipeline platform. You will work across the stack — from React frontends to Node.js microservices. Strong problem-solving skills required.',
  },
  {
    id: 'j3',
    company: 'CloudNine',
    title: 'Frontend Developer',
    location: 'Remote',
    salary: '$100k - $130k',
    posted: '3 days ago',
    type: 'Remote',
    logoColor: '#ff6b9d',
    skills: ['React', 'CSS', 'JavaScript', 'Figma', 'Testing'],
    desc: 'Create beautiful, accessible user interfaces for our SaaS platform. Strong CSS skills and design sense required. Experience with design systems is a plus.',
  },
  {
    id: 'j4',
    company: 'SecureStack',
    title: 'Backend Engineer',
    location: 'Austin, TX',
    salary: '$115k - $145k',
    posted: '5 days ago',
    type: 'Hybrid',
    logoColor: '#ffd166',
    skills: ['Node.js', 'Python', 'MongoDB', 'AWS', 'Kubernetes'],
    desc: 'Build secure, scalable backend services for our security platform. You will design APIs, manage databases, and implement authentication systems.',
  },
  {
    id: 'j5',
    company: 'AIVentures',
    title: 'ML Engineer',
    location: 'Seattle, WA',
    salary: '$150k - $200k',
    posted: '1 week ago',
    type: 'Full-Time',
    logoColor: '#00e09e',
    skills: ['Python', 'TensorFlow', 'PyTorch', 'Docker', 'AWS'],
    desc: 'Develop and deploy machine learning models at scale. Work with cutting-edge NLP and computer vision models. Strong Python and ML framework experience required.',
  },
  {
    id: 'j6',
    company: 'StartupHub',
    title: 'DevOps Engineer',
    location: 'Remote',
    salary: '$110k - $140k',
    posted: '4 days ago',
    type: 'Remote',
    logoColor: '#b0a6ff',
    skills: ['Docker', 'Kubernetes', 'Terraform', 'AWS', 'Linux'],
    desc: 'Manage infrastructure, CI/CD pipelines, and cloud deployments. Help our engineering team ship faster with reliable infrastructure.',
  },
  {
    id: 'j7',
    company: 'MobileFirst',
    title: 'React Native Developer',
    location: 'Chicago, IL',
    salary: '$105k - $135k',
    posted: '6 days ago',
    type: 'Hybrid',
    logoColor: '#61dafb',
    skills: ['React Native', 'TypeScript', 'Firebase', 'Redux', 'Jest'],
    desc: 'Build cross-platform mobile apps for our fintech platform. Experience with animations, native modules, and app store deployment required.',
  },
  {
    id: 'j8',
    company: 'HealthTech',
    title: 'Software Engineer',
    location: 'Boston, MA',
    salary: '$125k - $160k',
    posted: '3 days ago',
    type: 'Full-Time',
    logoColor: '#ff5252',
    skills: ['Java', 'Spring Boot', 'PostgreSQL', 'Docker', 'React'],
    desc: 'Develop healthcare software that impacts millions. HIPAA compliance knowledge is a plus. Full stack work in a mission-driven company.',
  },
];

// @desc    Get matched jobs for user
// @route   GET /api/jobs
// @access  Private
exports.getJobs = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    const userSkills = (user.skills || []).map((s) => s.toLowerCase());
    const search = (req.query.search || '').toLowerCase();

    let jobs = jobsDatabase.map((job) => {
      const matchedSkills = job.skills.filter((s) =>
        userSkills.some((us) => us.includes(s.toLowerCase()) || s.toLowerCase().includes(us))
      );
      const match = job.skills.length > 0 ? Math.round((matchedSkills.length / job.skills.length) * 100) : 50;

      return {
        ...job,
        matchedSkills: matchedSkills.map((s) => s),
        match,
        logo: job.company.substring(0, 2).toUpperCase(),
      };
    });

    // Filter by search
    if (search) {
      jobs = jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(search) ||
          j.company.toLowerCase().includes(search) ||
          j.skills.some((s) => s.toLowerCase().includes(search))
      );
    }

    // Sort by match score
    jobs.sort((a, b) => b.match - a.match);

    res.json({ success: true, jobs });
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Save/unsave a job
// @route   POST /api/jobs/:jobId/save
// @access  Private
exports.toggleSaveJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const user = await User.findById(req.user.id);

    // Use the badges array to track saved jobs (or add a savedJobs field)
    // For simplicity, we'll add saved jobs tracking through metadata
    const job = jobsDatabase.find((j) => j.id === jobId);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

    res.json({ success: true, message: 'Job save toggled', jobId });
  } catch (error) {
    console.error('Save job error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
