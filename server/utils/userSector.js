const SECTOR_PROFILES = [
  {
    sector: 'Engineering',
    terms: [
      'engineering',
      'software engineer',
      'developer',
      'computer science',
      'information technology',
      'it',
      'mechanical',
      'civil',
      'electrical',
      'electronics',
      'full stack',
      'backend',
      'frontend',
      'devops',
    ],
  },
  {
    sector: 'Aviation',
    terms: ['aviation', 'pilot', 'aircraft', 'aerospace', 'flight', 'atc', 'airline', 'airport'],
  },
  {
    sector: 'Medical',
    terms: [
      'medical',
      'medicine',
      'doctor',
      'healthcare',
      'nursing',
      'nurse',
      'mbbs',
      'pharmacy',
      'clinical',
      'hospital',
      'dentist',
    ],
  },
  {
    sector: 'Finance',
    terms: ['finance', 'accounting', 'accountant', 'banking', 'tax', 'audit', 'investment', 'ca'],
  },
  {
    sector: 'Business',
    terms: ['marketing', 'sales', 'business development', 'mba', 'operations', 'consulting', 'management'],
  },
  {
    sector: 'Education',
    terms: ['education', 'teaching', 'teacher', 'tutor', 'faculty', 'professor', 'trainer'],
  },
  {
    sector: 'Creative',
    terms: ['design', 'ui', 'ux', 'graphic', 'animation', 'video editing', 'content creator', 'fashion'],
  },
  {
    sector: 'Law',
    terms: ['law', 'legal', 'advocate', 'lawyer', 'litigation', 'corporate law'],
  },
  {
    sector: 'Agriculture',
    terms: ['agriculture', 'agronomy', 'farming', 'crop', 'soil science'],
  },
];

function normalize(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferUserSector(user) {
  if (!user) return 'General';

  const signalText = normalize([
    user.careerGoal || '',
    user.bio || '',
    ...(Array.isArray(user.skills) ? user.skills : []),
  ].join(' '));

  if (!signalText) return 'General';

  let winner = { sector: 'General', score: 0 };
  for (const profile of SECTOR_PROFILES) {
    const score = profile.terms.reduce((acc, term) => {
      const token = normalize(term);
      return signalText.includes(token) ? acc + 1 : acc;
    }, 0);

    if (score > winner.score) {
      winner = { sector: profile.sector, score };
    }
  }

  return winner.score > 0 ? winner.sector : 'General';
}

module.exports = {
  inferUserSector,
};