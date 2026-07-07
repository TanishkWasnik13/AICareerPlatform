const sectionChecks = ['Contact Info', 'Summary', 'Experience', 'Education', 'Skills', 'Projects'];

const actionVerbs = [
  'led', 'developed', 'built', 'designed', 'implemented', 'architected', 
  'optimized', 'created', 'launched', 'managed', 'reduced', 'increased',
  'improved', 'delivered', 'integrated', 'deployed', 'automated', 'analyzed',
];

const weakVerbs = ['helped', 'worked on', 'assisted', 'responsible for', 'participated'];

const ROLE_PROFILES = [
  {
    key: 'ai-engineer',
    label: 'AI Engineer',
    category: 'Artificial Intelligence',
    skills: ['python', 'machine learning', 'deep learning', 'pytorch', 'tensorflow', 'nlp', 'llm', 'sql', 'data preprocessing', 'model deployment'],
    projectSignals: ['model', 'dataset', 'training', 'inference', 'deployment', 'api', 'experiment'],
  },
  {
    key: 'data-scientist',
    label: 'Data Scientist',
    category: 'Data Science',
    skills: ['python', 'statistics', 'sql', 'pandas', 'numpy', 'scikit-learn', 'data visualization', 'feature engineering', 'experimentation', 'ab testing'],
    projectSignals: ['dataset', 'analysis', 'visualization', 'model', 'dashboard', 'insight'],
  },
  {
    key: 'backend-developer',
    label: 'Backend Developer',
    category: 'Backend',
    skills: ['node.js', 'express', 'rest api', 'sql', 'mongodb', 'authentication', 'docker', 'redis', 'testing', 'system design'],
    projectSignals: ['api', 'server', 'auth', 'database', 'scalability', 'deployment'],
  },
  {
    key: 'fullstack-developer',
    label: 'Full Stack Developer',
    category: 'Full Stack',
    skills: ['react', 'node.js', 'typescript', 'rest api', 'mongodb', 'postgresql', 'testing', 'docker', 'authentication', 'cloud'],
    projectSignals: ['frontend', 'backend', 'api', 'deployment', 'dashboard', 'full stack'],
  },
  {
    key: 'frontend-engineer',
    label: 'Frontend Engineer',
    category: 'Frontend',
    skills: ['react', 'typescript', 'css', 'html', 'next.js', 'accessibility', 'performance', 'state management', 'testing', 'figma'],
    projectSignals: ['ui', 'design', 'dashboard', 'frontend', 'responsive', 'accessibility'],
  },
  {
    key: 'devops-engineer',
    label: 'DevOps Engineer',
    category: 'DevOps',
    skills: ['docker', 'kubernetes', 'aws', 'ci/cd', 'linux', 'terraform', 'monitoring', 'bash', 'security', 'git'],
    projectSignals: ['deployment', 'pipeline', 'infrastructure', 'automation', 'monitoring'],
  },
  {
    key: 'mobile-developer',
    label: 'Mobile Developer',
    category: 'Mobile',
    skills: ['react native', 'swift', 'kotlin', 'api integration', 'navigation', 'state management', 'testing', 'firebase', 'app store'],
    projectSignals: ['mobile', 'ios', 'android', 'app', 'push notifications'],
  },
];

const DOMAIN_KEYWORDS = {
  'INFORMATION-TECHNOLOGY': ['python', 'java', 'javascript', 'react', 'node.js', 'sql', 'aws', 'docker', 'machine learning', 'api', 'git', 'c++', 'typescript', 'mongodb', 'postgresql', 'kubernetes'],
  ENGINEERING: ['autocad', 'solidworks', 'matlab', 'testing', 'project management', 'quality control'],
  DESIGNER: ['figma', 'ui/ux', 'wireframing', 'prototyping', 'adobe', 'typography'],
  MARKETING: ['seo', 'social media', 'content marketing', 'google analytics', 'campaign management'],
};

const SECTION_SYNONYMS = {
  'Contact Info': ['contact', 'contact information', 'contact details'],
  Summary: ['summary', 'professional summary', 'about me', 'profile'],
  Experience: ['work experience', 'professional experience', 'employment', 'experience'],
  Projects: ['project', 'projects', 'personal projects', 'selected projects'],
  Skills: ['skills', 'technical skills', 'tools'],
  Education: ['education', 'academic background', 'qualifications'],
};

function normalizeTerm(term) {
  return String(term || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#./\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function uniqueStrings(items = []) {
  return Array.from(new Set(items.map((item) => String(item || '').trim()).filter(Boolean)));
}

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function classifyScore(score) {
  if (score >= 75) return 'Advanced';
  if (score >= 45) return 'Intermediate';
  return 'Beginner';
}

function countTermOccurrences(text, term) {
  const normalizedText = normalizeTerm(text);
  const normalizedTerm = normalizeTerm(term);
  if (!normalizedText || !normalizedTerm) return 0;
  const regex = new RegExp(`\\b${escapeRegExp(normalizedTerm)}\\b`, 'gi');
  return (normalizedText.match(regex) || []).length;
}

function detectSectionSignals(text) {
  const metrics = (String(text || '').match(/\b\d+(?:\.\d+)?%|\$\d+(?:,\d{3})*(?:\.\d+)?|\b\d+\s+(?:users|clients|customers|projects|teams?|members?|orders?|requests?|deployments?|downloads?)\b/gi) || []).length;
  const actionVerbCount = actionVerbs.reduce((count, verb) => count + countTermOccurrences(text, verb), 0);
  const weakVerbCount = weakVerbs.reduce((count, verb) => count + countTermOccurrences(text, verb), 0);
  const projectCount = countTermOccurrences(text, 'project') + countTermOccurrences(text, 'built') + countTermOccurrences(text, 'developed');
  const githubCount = countTermOccurrences(text, 'github');
  const portfolioCount = countTermOccurrences(text, 'portfolio');
  const deployedCount = countTermOccurrences(text, 'deployed') + countTermOccurrences(text, 'deployment') + countTermOccurrences(text, 'live demo');
  const educationCount = countTermOccurrences(text, 'bachelor') + countTermOccurrences(text, 'master') + countTermOccurrences(text, 'degree') + countTermOccurrences(text, 'diploma');

  // URLs, repo and LinkedIn mentions are strong project/contact signals
  const urlCount = (String(text || '').match(/https?:\/\/[^\s]+/gi) || []).length;
  const repoCount = countTermOccurrences(text, 'repo') + countTermOccurrences(text, 'repository') + githubCount;
  const linkedinCount = countTermOccurrences(text, 'linkedin');

  // Count bullet-like lines as a lightweight experience/projects indicator
  const bulletCount = (String(text || '').match(/^[\s]*[-•*]\s+/gm) || []).length;

  return {
    metrics,
    actionVerbCount,
    weakVerbCount,
    projectCount,
    githubCount,
    portfolioCount,
    deployedCount,
    educationCount,
    urlCount,
    repoCount,
    linkedinCount,
    bulletCount,
  };
}

function scoreSection(sectionName, text, signals, targetSkills = []) {
  const lower = normalizeTerm(text);
  // enhanced section detection: check synonyms, heading-like lines, or fallback to bullets/links for experience/projects
  const synonyms = SECTION_SYNONYMS[sectionName] || [];
  const headingRegex = new RegExp(`(^|\\n)\\s*(${[escapeRegExp(sectionName), ...synonyms.map(escapeRegExp)].join('|')})\\s*(:)?\\s*$`, 'i');
  const hasSection = sectionName === 'Contact Info'
    ? (/\S+@\S+\.\S+/.test(text) || /\d{3}[\s-]?\d{3}[\s-]?\d{4}/.test(text) || /https?:\/\//i.test(text) || signals.linkedinCount > 0)
    : headingRegex.test(text) || lower.includes(normalizeTerm(sectionName)) || synonyms.some((s) => lower.includes(normalizeTerm(s))) ||
      (sectionName === 'Experience' && signals.bulletCount >= 3) ||
      (sectionName === 'Projects' && (signals.projectCount > 0 || signals.urlCount > 0 || signals.repoCount > 0));

  let score = hasSection ? 58 : 18;
  const targetHits = targetSkills.reduce((count, skill) => count + countTermOccurrences(lower, skill), 0);

  if (sectionName === 'Experience') {
    score += Math.min(24, signals.actionVerbCount * 3);
    score += Math.min(16, signals.metrics * 4);
    score += Math.min(12, targetHits * 2);
    score -= Math.min(12, signals.weakVerbCount * 2);
  } else if (sectionName === 'Projects') {
    score += Math.min(20, signals.projectCount * 4);
    score += Math.min(10, (signals.githubCount + signals.portfolioCount) * 4);
    score += Math.min(12, signals.deployedCount * 4);
    score += Math.min(12, signals.metrics * 2);
    score += Math.min(20, signals.projectCount * 4 + signals.repoCount * 3 + signals.urlCount * 3);
    score += Math.min(12, (signals.githubCount + signals.portfolioCount + signals.linkedinCount) * 4);
    score += Math.min(12, signals.deployedCount * 4);
    score += Math.min(12, signals.metrics * 2);
  } else if (sectionName === 'Skills') {
    score += Math.min(20, targetHits * 3);
  } else if (sectionName === 'Summary') {
    const summaryLength = String(text || '').trim().length;
    score += summaryLength >= 45 && summaryLength <= 220 ? 12 : summaryLength > 0 ? 4 : 0;
    score += Math.min(10, targetHits * 2);
    score += Math.min(8, signals.actionVerbCount);
  } else if (sectionName === 'Education') {
    score += Math.min(18, signals.educationCount * 6);
  } else if (sectionName === 'Contact Info') {
    score += Math.min(22, (hasSection ? 14 : 0) + (signals.githubCount + signals.portfolioCount) * 4);
  }

  if (sectionName === 'Contact Info' && hasSection) {
    score += 8;
  }

  return clampScore(score);
}

function scoreRoleProfile(text, profile, signals, careerGoal = '') {
  const lower = normalizeTerm(text);
  const goal = normalizeTerm(careerGoal);
  const skillHits = profile.skills.reduce((count, skill) => count + countTermOccurrences(lower, skill), 0);
  const projectHits = profile.projectSignals.reduce((count, signal) => count + countTermOccurrences(lower, signal), 0);
  const goalBoost = goal && (goal.includes(normalizeTerm(profile.label)) || goal.includes(normalizeTerm(profile.key.replace(/-/g, ' ')))) ? 15 : 0;
  const categoryBoost = countTermOccurrences(lower, profile.category) > 0 ? 8 : 0;

  return clampScore(18 + skillHits * 9 + projectHits * 5 + categoryBoost + goalBoost + Math.min(12, signals.metrics * 2));
}

function resolveSkillBank(category = 'INFORMATION-TECHNOLOGY', userSkills = []) {
  const categoryKeywords = DOMAIN_KEYWORDS[category] || DOMAIN_KEYWORDS['INFORMATION-TECHNOLOGY'];
  return uniqueStrings([...categoryKeywords, ...userSkills.map((skill) => String(skill || '').trim())]);
}

function buildSkillDepth(text, userSkills = [], profile = ROLE_PROFILES[0]) {
  const candidates = uniqueStrings([
    ...userSkills,
    ...profile.skills,
    ...profile.projectSignals,
  ]).slice(0, 12);

  return candidates
    .map((skill) => {
      const mentions = countTermOccurrences(text, skill);
      const skillScore = clampScore(mentions * 22 + (userSkills.some((item) => normalizeTerm(item) === normalizeTerm(skill)) ? 18 : 0));
      if (skillScore < 20) return null;
      return {
        skill,
        score: skillScore,
        level: classifyScore(skillScore),
        evidence: mentions,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

function buildResumeInsights(text, user = {}, category = 'INFORMATION-TECHNOLOGY') {
  const signals = detectSectionSignals(text);
  const skillBank = resolveSkillBank(category, user.skills || []);
  const profileBank = ROLE_PROFILES.map((profile) => ({
    ...profile,
    score: scoreRoleProfile(text, profile, signals, user.careerGoal || ''),
  })).sort((a, b) => b.score - a.score);

  const bestProfile = profileBank[0] || ROLE_PROFILES[0];
  const secondProfile = profileBank[1] || null;
  const foundSkills = skillBank.filter((skill) => countTermOccurrences(text, skill) > 0);
  const missingSkills = skillBank.filter((skill) => !foundSkills.includes(skill));
  const skillDepth = buildSkillDepth(text, user.skills || [], bestProfile);
  const projectScore = clampScore(28 + signals.projectCount * 12 + signals.githubCount * 10 + signals.portfolioCount * 8 + signals.deployedCount * 9 + signals.metrics * 4);
  const humanReadableScore = clampScore(36 + signals.actionVerbCount * 5 + signals.metrics * 8 + projectScore * 0.15 - signals.weakVerbCount * 6);

  const sections = sectionChecks.map((name) => {
    const score = scoreSection(name, text, signals, skillBank);
    const status = score >= 80 ? 'pass' : score >= 50 ? 'warning' : 'fail';
    const feedback = {
      'Contact Info': /\S+@\S+\.\S+/.test(text) || /\d{3}[\s-]?\d{3}[\s-]?\d{4}/.test(text)
        ? 'Contact details are present and readable.'
        : 'Add a clear email and phone number.',
      Summary: foundSkills.length > 0
        ? 'Your summary includes role-relevant language.'
        : 'Add a focused summary that names your target role and strengths.',
      Experience: signals.metrics > 0
        ? 'Experience bullets include measurable outcomes.'
        : 'Add metrics and stronger action verbs to your experience bullets.',
      Education: signals.educationCount > 0
        ? 'Education is clearly represented.'
        : 'List your degree, institution, or relevant coursework.',
      Skills: foundSkills.length > 0
        ? 'Skills align with your target direction.'
        : 'Show role-specific skills instead of a broad list.',
      Projects: projectScore >= 65
        ? 'Projects have strong evidence and presentation.'
        : 'Add deployed projects, demos, or GitHub links with outcomes.',
    }[name];

    return { name, score, status, feedback };
  });

  const roleFitScores = profileBank.map((profile) => ({
    role: profile.label,
    key: profile.key,
    score: profile.score,
  }));
  const topTotal = roleFitScores.slice(0, 3).reduce((sum, item) => sum + item.score, 0) || 1;
  const topFit = roleFitScores[0] || { role: bestProfile.label, score: 0 };
  const missingForBestRole = bestProfile.skills.filter((skill) =>
    !foundSkills.some((found) => normalizeTerm(found).includes(normalizeTerm(skill)) || normalizeTerm(skill).includes(normalizeTerm(found)))
  );

  const suggestions = uniqueStrings([
    signals.weakVerbCount > 0 ? `Replace weak verbs such as ${weakVerbs.filter((verb) => countTermOccurrences(text, verb) > 0).slice(0, 2).join(', ')} with stronger action verbs` : '',
    signals.metrics === 0 ? 'Add measurable impact to at least one bullet point' : '',
    projectScore < 60 ? 'Show one deployed or demo-ready project with a public link' : '',
    missingForBestRole[0] ? `Strengthen ${missingForBestRole[0]} evidence for the ${bestProfile.label} path` : '',
    humanReadableScore < 70 ? 'Rewrite generic bullets so each line shows action, scope, and result' : '',
    skillDepth.length < 4 ? 'Add more evidence for your strongest technical skills' : '',
  ]).map((item) => ({
    type: item.includes('Replace weak verbs') || item.includes('Strengthen') || item.includes('Show one deployed') ? 'critical' : item.includes('Add measurable') ? 'improvement' : 'tip',
    text: item,
  }));

  return {
    overallScore: clampScore(
      sections.reduce((sum, section) => sum + section.score, 0) / sections.length * 0.28 +
        humanReadableScore * 0.18 +
        projectScore * 0.18 +
        clampScore(45 + foundSkills.length * 4) * 0.18 +
        topFit.score * 0.18
    ),
    atsCompatibility: clampScore(
      scoreSection('Contact Info', text, signals) * 0.12 +
      scoreSection('Summary', text, signals, skillBank) * 0.18 +
      scoreSection('Experience', text, signals, skillBank) * 0.24 +
      scoreSection('Skills', text, signals, skillBank) * 0.18 +
      scoreSection('Projects', text, signals, skillBank) * 0.12 +
      Math.min(100, foundSkills.length * 6)
    ),
    formatting: clampScore(
      36 +
      Math.min(18, uniqueStrings(String(text || '').split(/\n+/).filter((line) => line.trim())).length * 2) +
      Math.min(18, signals.metrics * 4) +
      Math.min(16, signals.projectCount * 2) +
      Math.min(12, signals.githubCount * 6)
    ),
    impact: clampScore(30 + signals.metrics * 10 + signals.actionVerbCount * 3 - signals.weakVerbCount * 4 + projectScore * 0.2),
    humanReadableScore,
    sections,
    keywords: {
      found: uniqueStrings(foundSkills),
      missing: uniqueStrings(missingSkills.slice(0, 8)),
    },
    suggestions,
    category: bestProfile.label,
    topCategories: roleFitScores.slice(0, 3).map((item) => ({
      category: item.role,
      confidence: item.score,
    })),
    projectQuality: {
      score: projectScore,
      projectCount: signals.projectCount,
      signals: uniqueStrings([
        signals.githubCount > 0 ? 'GitHub link present' : '',
        signals.portfolioCount > 0 ? 'Portfolio present' : '',
        signals.deployedCount > 0 ? 'Deployment or live demo mentioned' : '',
        signals.metrics > 0 ? 'Projects include measurable outcomes' : '',
      ]),
      issues: uniqueStrings([
        signals.projectCount === 0 ? 'No clear project section detected' : '',
        signals.githubCount === 0 && signals.portfolioCount === 0 ? 'No public project link found' : '',
        signals.deployedCount === 0 ? 'No deployment or live demo evidence' : '',
      ]),
    },
    roleFit: {
      targetRole: bestProfile.label,
      recommendedScore: topFit.score,
      topRoles: roleFitScores.slice(0, 3),
    },
    skillDepth,
    careerDirection: {
      primary: roleFitScores[0] ? { role: roleFitScores[0].role, score: roleFitScores[0].score } : { role: '', score: 0 },
      secondary: secondProfile ? { role: secondProfile.label, score: secondProfile.score } : { role: '', score: 0 },
      mix: roleFitScores.slice(0, 3).map((item) => ({
        role: item.role,
        share: Math.round((item.score / topTotal) * 100),
      })),
    },
    jobReadiness: {
      targetRole: bestProfile.label,
      score: topFit.score,
      strengths: skillDepth.slice(0, 4).map((item) => item.skill),
      missingSkills: missingForBestRole.slice(0, 6),
      nextSteps: uniqueStrings([
        missingForBestRole[0] ? `Build evidence for ${missingForBestRole[0]}` : '',
        projectScore < 70 ? 'Add one deployed, outcome-driven project' : '',
        humanReadableScore < 70 ? 'Strengthen impact-driven bullet points' : '',
      ]),
    },
    distinctiveness: {
      score: clampScore(24 + signals.projectCount * 10 + signals.metrics * 7 + signals.githubCount * 10 + signals.portfolioCount * 8 + skillDepth.length * 3),
      signals: uniqueStrings([
        skillDepth.length >= 5 ? 'Multiple skill signals' : '',
        signals.metrics > 0 ? 'Quantified accomplishments' : '',
        signals.githubCount > 0 ? 'Public work evidence' : '',
        signals.deployedCount > 0 ? 'Production or demo evidence' : '',
      ]),
    },
  };
}

function mergeSuggestions(baseSuggestions = [], extraSuggestions = []) {
  const merged = [...baseSuggestions, ...extraSuggestions];
  const seen = new Set();

  return merged.filter((item) => {
    const key = normalizeTerm(item?.text || '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = {
  buildResumeInsights,
  mergeSuggestions,
};
