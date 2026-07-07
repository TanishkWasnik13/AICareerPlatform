function uniqueQuestions(arr) {
  return Array.from(new Set(arr.map((q) => q.trim()).filter(Boolean)));
}

function buildBank(seedTopics, templates, followUps, targetCount) {
  const out = [];

  for (const topic of seedTopics) {
    for (const t of templates) {
      out.push(t.replace("{topic}", topic));
    }
    for (const f of followUps) {
      out.push(`On ${topic}, ${f}`);
    }
  }

  const deduped = uniqueQuestions(out);
  if (deduped.length >= targetCount) return deduped.slice(0, targetCount);

  // Safety fill to ensure consistent bank sizes.
  let i = 0;
  while (deduped.length < targetCount) {
    const topic = seedTopics[i % seedTopics.length];
    deduped.push(`For ${topic}, give a structured answer including context, actions, trade-offs, and measurable outcome.`);
    i += 1;
  }

  return deduped;
}

const behavioralTopics = [
  "a high-stakes project with tight deadlines",
  "resolving conflict with a teammate",
  "influencing stakeholders without authority",
  "recovering from a major mistake",
  "receiving difficult feedback",
  "leading through ambiguity",
  "handling multiple competing priorities",
  "making a data-driven decision",
  "coaching a junior teammate",
  "adapting to a sudden scope change",
  "dealing with an underperforming collaborator",
  "driving cross-functional alignment",
  "making an ethical decision under pressure",
  "building trust with a difficult client",
  "navigating a disagreement with your manager",
  "taking ownership beyond your job scope",
  "delivering bad news professionally",
  "working with incomplete requirements",
  "improving a broken process",
  "learning a new skill quickly to deliver impact",
  "balancing speed vs quality",
  "handling burnout risk in a team",
  "managing expectations during delays",
  "turning around a failing initiative",
  "making a decision with limited data",
  "creating psychological safety in a team",
  "collaborating across time zones",
  "building consensus among conflicting opinions",
  "mentoring someone different from your style",
  "responding to a production incident as a team"
];

const technicalTopics = [
  "debugging a production issue",
  "designing resilient REST APIs",
  "SQL query optimization",
  "NoSQL data modeling",
  "event-driven architecture",
  "JavaScript event loop and async behavior",
  "memory leaks and performance profiling",
  "caching strategies in distributed systems",
  "API versioning and backward compatibility",
  "authentication and authorization design",
  "OWASP top risks mitigation",
  "concurrency and race condition handling",
  "idempotency in write-heavy services",
  "observability and incident triage",
  "message queue design",
  "database indexing strategies",
  "transaction boundaries and consistency",
  "CI/CD pipeline hardening",
  "containerization and orchestration",
  "testing strategy across unit/integration/e2e",
  "microservices vs modular monolith trade-offs",
  "blue-green or canary deployments",
  "feature flags and safe rollouts",
  "schema migration strategy",
  "cost-performance optimization",
  "rate limiting and abuse prevention",
  "fault tolerance and retries",
  "gRPC vs REST trade-offs",
  "eventual consistency handling",
  "secure secrets management"
];

const systemDesignTopics = [
  "URL shortener at internet scale",
  "real-time chat platform",
  "video streaming architecture",
  "ride-hailing dispatch system",
  "food delivery order pipeline",
  "e-commerce checkout reliability",
  "search autocomplete service",
  "news feed ranking system",
  "payment processing platform",
  "rate limiter service",
  "notification system (email/SMS/push)",
  "global file storage service",
  "collaborative document editing",
  "metrics ingestion and analytics pipeline",
  "feature store for ML products",
  "job scheduler and worker queues",
  "multi-tenant SaaS architecture",
  "API gateway and service mesh",
  "ad delivery system",
  "fraud detection event processing",
  "distributed caching layer",
  "ticket booking with high contention",
  "online exam platform",
  "log aggregation platform",
  "IoT telemetry ingestion",
  "recommendation system",
  "inventory management at scale",
  "social graph service",
  "content moderation pipeline",
  "geo-distributed read-heavy service"
];

const hrTopics = [
  "why you want to join this company",
  "long-term career goals",
  "short-term growth plan",
  "preferred management style",
  "handling workplace stress",
  "salary expectations and negotiation",
  "reason for job change",
  "notice period and availability",
  "workplace values and culture fit",
  "remote vs hybrid work preference",
  "feedback style and communication norms",
  "motivation beyond compensation",
  "biggest professional strength",
  "major development area",
  "what success means in first 90 days",
  "response to policy disagreement",
  "handling confidential information",
  "professional ethics in difficult scenarios",
  "time management habits",
  "collaboration style with non-technical teams",
  "approach to continuous learning",
  "expectations from leadership",
  "how you handle repetitive tasks",
  "preferred conflict resolution approach",
  "examples of accountability",
  "work-life balance expectations",
  "dealing with unclear priorities",
  "what environment helps you do your best work",
  "questions you ask before accepting an offer",
  "reasons this role is the right fit now"
];

const templatesCore = [
  "Tell me about a time you handled {topic}.",
  "Describe your approach to {topic}.",
  "Walk me through a concrete example involving {topic}.",
  "What framework do you use when dealing with {topic}?",
  "What trade-offs do you consider for {topic}?",
  "How do you measure success when handling {topic}?",
  "What common mistakes do people make with {topic}, and how do you avoid them?",
  "If {topic} goes wrong, how do you recover?",
  "How would you explain {topic} to a non-technical stakeholder?",
  "How would you prioritize work when facing {topic}?"
];

const followUpCore = [
  "what was the hardest decision and why?",
  "how did you align stakeholders?",
  "what metrics did you monitor?",
  "what would you do differently next time?",
  "what risks did you identify early?",
  "how did you ensure quality under time pressure?",
  "how did you communicate updates during execution?",
  "what assumptions did you validate first?",
  "what alternative options did you reject and why?",
  "how did you document decisions for future teams?"
];

module.exports = {
  behavioral: buildBank(behavioralTopics, templatesCore, followUpCore, 240),
  technical: buildBank(technicalTopics, templatesCore, followUpCore, 240),
  "system-design": buildBank(systemDesignTopics, templatesCore, followUpCore, 220),
  hr: buildBank(hrTopics, templatesCore, followUpCore, 220),
};
