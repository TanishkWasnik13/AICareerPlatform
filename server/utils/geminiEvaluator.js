const { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/** Primary / fallback models — some API projects only expose 1.5 */
const GEMINI_MODEL_PRIMARY =
  process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_MODEL_FALLBACK = "gemini-1.5-flash";

function resolveGeminiModelName(modelName) {
  // Legacy model IDs can return 404 on newer API surfaces.
  if (modelName === "gemini-1.5-flash") return "gemini-1.5-flash-latest";
  return modelName;
}

/** Relaxed thresholds so normal interview answers are not blocked as false positives */
const INTERVIEW_SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
];

function extractTextFromGeminiResult(result) {
  if (!result?.response) throw new Error("No response from Gemini");
  try {
    const t = result.response.text();
    if (t && String(t).trim()) return String(t).trim();
  } catch {
    // .text() throws when no candidates (e.g. safety) — try raw parts
  }
  const parts = result.response.candidates?.[0]?.content?.parts;
  if (parts?.length) {
    const joined = parts.map((p) => p.text || "").join("").trim();
    if (joined) return joined;
  }
  const finish = result.response.candidates?.[0]?.finishReason;
  throw new Error(
    finish ? `Gemini returned no text (finish: ${finish})` : "Gemini returned no text",
  );
}

async function generateContentWithModel(modelName, prompt) {
  const model = genAI.getGenerativeModel({
    model: resolveGeminiModelName(modelName),
    safetySettings: INTERVIEW_SAFETY_SETTINGS,
  });
  return model.generateContent(prompt);
}

// ── Retry helper with exponential backoff ────────────────────────────

function isRateLimitError(err) {
  const m = err?.message || err?.cause?.message || String(err);
  const s = err?.status ?? err?.statusCode ?? err?.code;
  return (
    s === 429 ||
    /429|Resource exhausted|Too Many Requests|rate.?limit|quota/i.test(m)
  );
}

/**
 * Aggressive retries for batch assessment (single call — worth waiting on 429).
 */
async function retryGeminiForBatch(fn, maxRetries = 1, baseDelayMs = 3000) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimitError(err) || attempt === maxRetries) {
        throw err;
      }
      let delayMs = baseDelayMs * Math.pow(1.35, attempt);
      const retryMatch = String(err.message || "").match(
        /retry in ([\d.]+)\s*s/i,
      );
      if (retryMatch) {
        delayMs = Math.max(delayMs, Math.ceil(parseFloat(retryMatch[1]) * 1000) + 2000);
      }
      console.log(
        `[Gemini] Rate limited. Waiting ${Math.round(delayMs / 1000)}s (attempt ${attempt + 1}/${maxRetries})...`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Quick retries for single-shot calls (e.g. evaluateAnswer).
 */
async function retryWithBackoff(fn, maxRetries = 2, baseDelayMs = 4000) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimitError(err) || attempt === maxRetries) {
        throw err;
      }
      let delayMs = baseDelayMs * Math.pow(2, attempt);
      const retryMatch = String(err.message || "").match(/retry in ([\d.]+)/i);
      if (retryMatch) {
        delayMs = Math.max(delayMs, Math.ceil(parseFloat(retryMatch[1]) * 1000) + 1000);
      }
      console.log(
        `[Gemini] Rate limited. Retrying in ${Math.round(delayMs / 1000)}s (${attempt + 1}/${maxRetries})...`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function clampScore(val) {
  const num = Number(val);
  if (isNaN(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

// ── Heuristic assessment (no API — used when Gemini quota / errors) ─────

const STOPWORDS = new Set(
  `the a an and or but in on at to for of with is are was were be been being have has had do does did will would could should may might must shall can
  this that these those i you he she it we they what which who whom whose as by from into through during before after above below between under
  again further then once here there when where why how all each every both few more most other some such no nor not only own same so than too very just about`.split(/\s+/),
);

function tokenizeMeaningful(s) {
  return (String(s).toLowerCase().match(/\w+/g) || []).filter(
    (w) => w.length > 2 && !STOPWORDS.has(w),
  );
}

function questionAnswerOverlap(question, answer) {
  const qSet = new Set(tokenizeMeaningful(question));
  const aSet = new Set(tokenizeMeaningful(answer));
  if (qSet.size === 0) return 0.45;
  let inter = 0;
  for (const w of qSet) {
    if (aSet.has(w)) inter++;
  }
  return inter / qSet.size;
}

function sentenceScore(transcription) {
  const s = String(transcription);
  const breaks = (s.match(/[.!?]+/g) || []).length;
  const paras = s.split(/\n/).filter((l) => l.trim().length > 0).length;
  return Math.min(40, breaks * 5 + Math.max(0, paras - 1) * 4);
}

function techKeywordHits(transcription) {
  const re =
    /\b(api|sql|nosql|redis|kafka|postgres|mongodb|load\s*balance|balancer|cache|shard|replica|replicat|cdn|microservice|message\s*queue|saga|cap\b|consisten|latency|throughput|scal|partition|kubernetes|k8s|docker|grpc|rest|http\/|tcp|consensus|observ|monitor|failover)\b/gi;
  return (String(transcription).match(re) || []).length;
}

function hedgePenalty(transcription) {
  const re =
    /\b(maybe|i\s*think|i\s*guess|sort\s*of|kind\s*of|not\s*sure|don't\s*know|uh\b|um\b)\b/gi;
  return Math.min(18, (String(transcription).match(re) || []).length * 2);
}

const FILLER_WORD_RE =
  /\b(um+|uh+|erm|ah+|like|you know|basically|actually|literally|sort of|kind of)\b/gi;

const ROLE_KEYWORDS = {
  behavioral: [
    "situation",
    "task",
    "action",
    "result",
    "stakeholder",
    "team",
    "impact",
    "feedback",
    "conflict",
    "ownership",
    "metrics",
    "deadline",
  ],
  hr: [
    "role",
    "company",
    "culture",
    "growth",
    "learning",
    "team",
    "values",
    "motivation",
    "strength",
    "improve",
    "career",
    "responsibility",
  ],
  technical: [
    "api",
    "database",
    "cache",
    "latency",
    "scalability",
    "complexity",
    "testing",
    "security",
    "edge case",
    "algorithm",
    "index",
    "transaction",
    "python",
    "javascript",
    "node",
    "react",
    "sql",
    "mongodb",
    "docker",
    "kubernetes",
    "ml",
    "model",
    "data",
  ],
  "system-design": [
    "requirement",
    "api",
    "database",
    "cache",
    "queue",
    "load balancer",
    "sharding",
    "replication",
    "consistency",
    "availability",
    "latency",
    "throughput",
    "cdn",
    "monitoring",
    "failover",
    "trade-off",
  ],
};

function countMatches(text, keywords) {
  const lower = String(text || "").toLowerCase();
  return keywords.reduce((count, keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return count + (new RegExp(`\\b${escaped}\\b`, "i").test(lower) ? 1 : 0);
  }, 0);
}

function sentenceLengths(text) {
  return String(text || "")
    .split(/[.!?]+/)
    .map((s) => tokenizeMeaningful(s).length)
    .filter((n) => n > 0);
}

function structureSignals(text, interviewType) {
  const lower = String(text || "").toLowerCase();
  const hasIntro =
    /\b(first|firstly|to start|i would start|my approach|in this case|the situation)\b/.test(lower);
  const hasExplanation =
    /\b(because|therefore|so that|this means|the reason|for example|for instance|i did|i built|i used)\b/.test(lower);
  const hasExample =
    /\b(for example|for instance|in one project|when i|at my|we had|i worked|result|impact|metric)\b/.test(lower);
  const hasTradeoff =
    /\b(trade-off|tradeoff|however|on the other hand|risk|constraint|alternative|pros|cons)\b/.test(lower);
  const hasClosure =
    /\b(finally|in summary|overall|as a result|i would measure|i would validate|success would be)\b/.test(lower);

  let score = 20;
  if (hasIntro) score += 18;
  if (hasExplanation) score += 24;
  if (hasExample) score += interviewType === "behavioral" || interviewType === "hr" ? 26 : 16;
  if (hasTradeoff) score += interviewType === "technical" || interviewType === "system-design" ? 22 : 10;
  if (hasClosure) score += 12;
  score += Math.min(10, sentenceScore(text) / 4);
  return clampScore(score);
}

function buildRuleFeedback({
  confidence,
  clarity,
  relevance,
  structure,
  technicalDepth,
  communication,
  fillerRate,
  interviewType,
}) {
  const isTech = interviewType === "technical" || interviewType === "system-design";
  const feedback = [];

  if (confidence < 50) {
    feedback.push("Speak for longer and make your main claim early, then support it with details.");
  }
  if (clarity < 60 || fillerRate > 6) {
    feedback.push("Reduce filler words and use shorter sentences with one idea per sentence.");
  }
  if (relevance < 55) {
    feedback.push("Mirror the important words from the question so the answer stays tightly aligned.");
  }
  if (structure < 60) {
    feedback.push(
      isTech
        ? "Use a hiring-style flow: requirements, approach, deep dive, trade-offs, validation."
        : "Use STAR: situation, task, action, result, then one lesson learned.",
    );
  }
  if (isTech && technicalDepth < 55) {
    feedback.push("Add concrete technical terms, edge cases, and trade-offs instead of staying high level.");
  }
  if (communication < 55) {
    feedback.push("Close the answer with the outcome or success metric so the interviewer sees the impact.");
  }

  if (feedback.length === 0) {
    feedback.push("Strong answer shape. Make it sharper by adding a measurable result or a clear trade-off.");
  }

  return feedback.slice(0, 4);
}

/**
 * Deterministic scores + feedback from transcripts when Gemini is unavailable.
 * @returns {Object} Same shape as successful generateBatchInterviewAssessment + assessmentSource
 */
function buildHeuristicInterviewAssessment(qaList, interviewType, geminiIssue) {
  const n = qaList.length;
  const perQuestion = [];
  let totalWords = 0;
  const sessionIsTech =
    interviewType === "technical" || interviewType === "system-design";

  for (const qa of qaList) {
    const t = (qa.transcription || "").trim();
    const words = t ? t.split(/\s+/).filter(Boolean).length : 0;
    totalWords += words;

    if (words < 4) {
      perQuestion.push({
        confidence: 24,
        clarity: 22,
        relevance: 20,
        structure: 20,
        technicalDepth: interviewType === "hr" ? 28 : 18,
        communication: 22,
        feedback: [
          "Very short response — aim for 45–90 seconds with a clear example or design outline.",
        ],
      });
      continue;
    }

    const overlap = questionAnswerOverlap(qa.question, t);
    const lengthBase = Math.min(95, 40 + words * 0.42);
    const relevance = clampScore(Math.round(34 + overlap * 54));
    const structure = clampScore(
      Math.round(36 + sentenceScore(t) + (t.includes("\n") ? 8 : 0)),
    );
    const hedges = hedgePenalty(t);
    const confidence = clampScore(Math.round(lengthBase - hedges * 0.6));
    const clarity = clampScore(
      Math.round(
        lengthBase -
          Math.min(
            10,
            ((t.match(/\b(like|you know|basically|literally)\b/gi) || []).length *
              2.5),
          ),
      ),
    );
    const isTech =
      interviewType === "technical" ||
      interviewType === "system-design";
    const techBoost = isTech ? Math.min(28, techKeywordHits(t) * 4) : 0;
    const technicalDepth = clampScore(
      Math.round(
        isTech ? 34 + techBoost + Math.min(22, words * 0.12) : 38 + words * 0.18,
      ),
    );
    const communication = normalizeComm(
      interviewType,
      confidence,
      clarity,
      relevance,
    );

    const fb = [];
    if (overlap < 0.22) {
      fb.push("Tie the answer more directly to the question with explicit keywords from the prompt.");
    }
    if (structure < 52) {
      fb.push(
        isTech
          ? "Structure: requirements → high-level design → deep dive on one component → trade-offs."
          : "Use a simple structure: situation → what you did → result.",
      );
    }
    if (isTech && techKeywordHits(t) < 2) {
      fb.push("Add concrete components (storage, APIs, caching, scaling, failure modes) where relevant.");
    }
    if (fb.length === 0) {
      fb.push("Solid effort on this answer — refine with sharper examples and clearer trade-offs.");
    }

    perQuestion.push({
      confidence,
      clarity,
      relevance,
      structure,
      technicalDepth,
      communication,
      feedback: fb,
    });
  }

  const keys = [
    "confidence",
    "clarity",
    "relevance",
    "structure",
    "technicalDepth",
    "communication",
  ];
  const aggregated = {};
  for (const k of keys) {
    aggregated[k] = Math.round(
      perQuestion.reduce((s, pq) => s + pq[k], 0) / Math.max(1, perQuestion.length),
    );
  }
  const weights = {
    confidence: 0.15,
    clarity: 0.2,
    relevance: 0.25,
    structure: 0.15,
    technicalDepth: 0.1,
    communication: 0.15,
  };
  aggregated.overall = Math.round(
    Object.entries(weights).reduce(
      (sum, [key, w]) => sum + (aggregated[key] || 0) * w,
      0,
    ),
  );

  const avgOverlap =
    qaList.reduce((s, qa) => s + questionAnswerOverlap(qa.question, qa.transcription || ""), 0) /
    Math.max(1, n);

  const strengths = [
    `Completed ${n} spoken response(s), ~${totalWords} words total.`,
  ];
  if (avgOverlap > 0.28) {
    strengths.push("Answers tend to reference vocabulary from the questions (on-topic signal).");
  }
  if (sessionIsTech && qaList.some((qa) => techKeywordHits(qa.transcription || "") > 2)) {
    strengths.push("Some responses include technical / architecture terms.");
  }
  if (totalWords > 120 * n) {
    strengths.push("You invested time in longer explanations — good for system design depth.");
  }

  const workOn = [
    geminiIssue ||
      "Assessment generated using the internal evaluation system.",
    "Gemini enhancement is optional; the interview result does not depend on it.",
    "Practice stating trade-offs explicitly and closing with how you'd validate the design.",
  ];

  const summary = `Assessment generated using the internal evaluation system: ${aggregated.overall}/100 from transcript length, question overlap, structure, communication, and technical-depth signals. ${geminiIssue ? `(${geminiIssue})` : ""}`;

  return {
    overall: aggregated.overall,
    confidence: aggregated.confidence,
    clarity: aggregated.clarity,
    relevance: aggregated.relevance,
    structure: aggregated.structure,
    technicalDepth: aggregated.technicalDepth,
    communication: aggregated.communication,
    strengths,
    workOn,
    summary,
    perQuestion,
    assessmentSource: "local",
  };
}

function normalizeComm(type, conf, clar, rel) {
  let base = Math.round((conf + clar + rel) / 3);
  if (type === "hr") base = Math.min(100, base + 4);
  return clampScore(base);
}

/**
 * Always-on local interview assessment. This is the primary scoring engine and
 * does not depend on any external AI provider.
 */
function generateLocalInterviewAssessment(qaList, interviewType = "behavioral", note = "") {
  if (!Array.isArray(qaList) || qaList.length === 0) {
    return {
      overall: 0,
      confidence: 0,
      clarity: 0,
      relevance: 0,
      structure: 0,
      technicalDepth: 0,
      communication: 0,
      strengths: [],
      workOn: ["No answers were recorded for this interview."],
      summary: "Interview ended with no recorded answers.",
      perQuestion: [],
      assessmentSource: "local",
    };
  }

  const perQuestion = [];
  const roleKeywords = ROLE_KEYWORDS[interviewType] || ROLE_KEYWORDS.behavioral;
  const expectedWords =
    interviewType === "system-design" ? 115 : interviewType === "technical" ? 85 : 70;
  const sessionIsTech =
    interviewType === "technical" || interviewType === "system-design";
  let totalWords = 0;
  let totalFillerWords = 0;

  for (const qa of qaList) {
    const transcription = String(qa.transcription || "").trim();
    const words = transcription ? transcription.split(/\s+/).filter(Boolean).length : 0;
    totalWords += words;

    if (words < 4) {
      perQuestion.push({
        confidence: 18,
        clarity: 20,
        relevance: 18,
        structure: 16,
        technicalDepth: interviewType === "hr" ? 22 : 14,
        communication: 18,
        feedback: [
          "Very short response. Aim for 45-90 seconds with context, reasoning, and a concrete result.",
        ],
      });
      continue;
    }

    const fillerCount = (transcription.match(FILLER_WORD_RE) || []).length;
    totalFillerWords += fillerCount;
    const fillerRate = (fillerCount / Math.max(words, 1)) * 100;
    const lengths = sentenceLengths(transcription);
    const avgSentenceLength =
      lengths.reduce((sum, len) => sum + len, 0) / Math.max(1, lengths.length);
    const sentencePenalty =
      avgSentenceLength > 28 ? Math.min(18, (avgSentenceLength - 28) * 0.9) : 0;
    const questionKeywords = tokenizeMeaningful(qa.question);
    const matchedQuestionKeywords = questionKeywords.filter((kw) =>
      new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(transcription),
    ).length;
    const keywordHits = countMatches(transcription, roleKeywords);
    const overlap = questionAnswerOverlap(qa.question, transcription);
    const relevanceBase =
      questionKeywords.length > 0
        ? (matchedQuestionKeywords / questionKeywords.length) * 100
        : overlap * 100;

    const confidence = clampScore(
      (words / expectedWords) * 100 - hedgePenalty(transcription) - Math.max(0, fillerRate - 3) * 2,
    );
    const clarity = clampScore(
      96 - fillerRate * 4 - sentencePenalty + Math.min(8, lengths.length * 1.5),
    );
    const relevance = clampScore(
      relevanceBase * 0.72 + overlap * 28 + Math.min(12, keywordHits * 1.5),
    );
    const structure = structureSignals(transcription, interviewType);
    const techBoost = sessionIsTech
      ? Math.min(42, techKeywordHits(transcription) * 4 + keywordHits * 2)
      : Math.min(20, keywordHits * 2);
    const technicalDepth = clampScore(
      sessionIsTech
        ? 26 + techBoost + Math.min(24, words * 0.14)
        : 38 + techBoost + Math.min(18, words * 0.12),
    );
    const communication = normalizeComm(interviewType, confidence, clarity, relevance);

    perQuestion.push({
      confidence,
      clarity,
      relevance,
      structure,
      technicalDepth,
      communication,
      feedback: buildRuleFeedback({
        confidence,
        clarity,
        relevance,
        structure,
        technicalDepth,
        communication,
        fillerRate,
        interviewType,
      }),
    });
  }

  const keys = [
    "confidence",
    "clarity",
    "relevance",
    "structure",
    "technicalDepth",
    "communication",
  ];
  const aggregated = {};
  for (const key of keys) {
    aggregated[key] = Math.round(
      perQuestion.reduce((sum, pq) => sum + (pq[key] || 0), 0) / Math.max(1, perQuestion.length),
    );
  }

  const weights = {
    confidence: 0.16,
    clarity: 0.18,
    relevance: 0.24,
    structure: 0.16,
    technicalDepth: sessionIsTech ? 0.15 : 0.08,
    communication: sessionIsTech ? 0.11 : 0.18,
  };
  aggregated.overall = Math.round(
    Object.entries(weights).reduce((sum, [key, weight]) => sum + (aggregated[key] || 0) * weight, 0),
  );

  const avgOverlap =
    qaList.reduce((sum, qa) => sum + questionAnswerOverlap(qa.question, qa.transcription || ""), 0) /
    Math.max(1, qaList.length);
  const fillerRate = (totalFillerWords / Math.max(totalWords, 1)) * 100;

  const strengths = [
    `Completed ${qaList.length} spoken response(s), about ${totalWords} words total.`,
  ];
  if (avgOverlap > 0.28) {
    strengths.push("Answers reference vocabulary from the questions, which is a useful on-topic signal.");
  }
  if (aggregated.clarity >= 70 && fillerRate < 5) {
    strengths.push("Clarity signals are healthy: filler usage is controlled and sentence flow is readable.");
  }
  if (aggregated.structure >= 70) {
    strengths.push("Your answers show enough structure for recruiter-style evaluation.");
  }
  if (sessionIsTech && qaList.some((qa) => techKeywordHits(qa.transcription || "") > 2)) {
    strengths.push("Some responses include concrete technical or architecture terms.");
  }

  const workOn = [];
  if (aggregated.confidence < 65) {
    workOn.push("Build fuller answers: make a claim, explain it, and add an example or outcome.");
  }
  if (aggregated.relevance < 65) {
    workOn.push("Answer the exact prompt first before adding broader context.");
  }
  if (aggregated.structure < 65) {
    workOn.push(
      sessionIsTech
        ? "Use requirements, design, trade-offs, and validation as a repeatable interview structure."
        : "Use situation, task, action, result as a repeatable interview structure.",
    );
  }
  if (sessionIsTech && aggregated.technicalDepth < 65) {
    workOn.push("Name specific technologies, constraints, edge cases, and trade-offs in technical answers.");
  }
  if (workOn.length < 3) {
    workOn.push("Close answers with a measurable result, validation plan, or lesson learned.");
  }
  if (note) {
    workOn.push(note);
  }

  return {
    overall: aggregated.overall,
    confidence: aggregated.confidence,
    clarity: aggregated.clarity,
    relevance: aggregated.relevance,
    structure: aggregated.structure,
    technicalDepth: aggregated.technicalDepth,
    communication: aggregated.communication,
    strengths: strengths.slice(0, 5),
    workOn: workOn.slice(0, 5),
    summary:
      `Assessment generated using the internal evaluation system. Score ${aggregated.overall}/100 is based on transcript length, filler words, sentence flow, keyword relevance, answer structure, role keywords, and technical depth signals.`,
    perQuestion,
    assessmentSource: "local",
  };
}

// ── Interview-type-aware prompts ─────────────────────────────────────

const TYPE_CONTEXT = {
  behavioral: `This is a BEHAVIORAL interview question. Weight heavily:
- Use of STAR method (Situation, Task, Action, Result)
- Specific real-world examples from experience
- Self-awareness and growth mindset
- Leadership and teamwork qualities`,

  technical: `This is a TECHNICAL interview question. Weight heavily:
- Technical accuracy and depth of knowledge
- Problem-solving approach and methodology
- Understanding of trade-offs and edge cases
- Clear explanation of complex concepts`,

  "system-design": `This is a SYSTEM DESIGN interview question. Weight heavily:
- Systematic approach (requirements → high-level → detailed design)
- Scalability, reliability, and performance considerations
- Understanding of distributed systems concepts
- Trade-off analysis and justification of choices`,

  hr: `This is an HR/CULTURE FIT interview question. Weight heavily:
- Professionalism and genuine enthusiasm
- Cultural fit signals and company research
- Honest self-assessment
- Clear career vision and motivation`,
};

/**
 * Evaluate an interview answer using Gemini AI with deep multi-dimensional scoring.
 *
 * @param {string} question - The interview question text
 * @param {string} answer - The transcribed answer text
 * @param {string} interviewType - One of: behavioral, technical, system-design, hr
 * @returns {Promise<Object>} Scores (0-100) and feedback
 */
const evaluateAnswer = async (question, answer, interviewType = "behavioral") => {
  try {
    const result = await retryWithBackoff(async () => {
      const model = genAI.getGenerativeModel({
        model: resolveGeminiModelName(GEMINI_MODEL_PRIMARY),
        safetySettings: INTERVIEW_SAFETY_SETTINGS,
      });

      const typeContext = TYPE_CONTEXT[interviewType] || TYPE_CONTEXT.behavioral;

      const prompt = `You are a senior interview evaluator with 15+ years of hiring experience.

${typeContext}

## Interview Question:
"${question}"

## Candidate's Answer:
"${answer}"

## Evaluation Criteria (score each 0-100):

1. **Confidence** — Assertiveness and conviction in delivery. Does the candidate sound sure of themselves? (Inferred from word choice, hedging language, etc.)
2. **Clarity** — How clear, coherent, and well-articulated is the answer? Are there filler words, rambling, or unclear explanations?
3. **Relevance** — Does the answer directly address the question? Is it on-topic with appropriate examples?
4. **Structure** — Is the answer well-organized? Does it follow a logical flow (intro → body → conclusion, or STAR method, etc.)?
5. **Technical Depth** — For technical questions: accuracy and depth. For non-technical: sophistication of reasoning and examples. Score 0 if not applicable.
6. **Communication** — Overall communication quality: professionalism, vocabulary, persuasiveness, and interpersonal warmth.

## Also provide:
- 3-5 specific, actionable feedback points that reference the actual content of the answer
- An overall impression in 1-2 sentences

Return ONLY valid JSON (no markdown formatting):
{
  "confidence": number,
  "clarity": number,
  "relevance": number,
  "structure": number,
  "technicalDepth": number,
  "communication": number,
  "feedback": ["string", "string", "string"],
  "overallImpression": "string"
}`;

      return await model.generateContent(prompt);
    });

    const text = extractTextFromGeminiResult(result);
    const parsed = parseJsonFromModelText(text);

    // Validate and clamp all scores
    return {
      confidence: clampScore(parsed.confidence),
      clarity: clampScore(parsed.clarity),
      relevance: clampScore(parsed.relevance),
      structure: clampScore(parsed.structure),
      technicalDepth: clampScore(parsed.technicalDepth),
      communication: clampScore(parsed.communication),
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      overallImpression: parsed.overallImpression || "",
    };
  } catch (err) {
    console.error("Gemini Evaluation Error:", err.message || err);
    // Return a fallback instead of crashing
    return {
      confidence: 0,
      clarity: 0,
      relevance: 0,
      structure: 0,
      technicalDepth: 0,
      communication: 0,
      feedback: ["Evaluation could not be completed. Please try again."],
      overallImpression: "Evaluation failed due to a processing error.",
    };
  }
};

/**
 * Extract JSON object from model output (handles markdown fences and extra text).
 */
function parseJsonFromModelText(raw) {
  if (!raw || typeof raw !== "string") throw new Error("Empty model response");
  let text = raw.replace(/```json\s*|```/gi, "").trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error("Could not parse JSON from model response");
  }
}

/**
 * One Gemini call for the entire interview: session scores, strengths, work-ons, per-question detail.
 * Use this instead of per-answer calls to stay within tight API quotas.
 *
 * @param {Array<{ question: string, transcription: string }>} qaList
 * @param {string} interviewType
 */
const generateBatchInterviewAssessment = async (qaList, interviewType = "behavioral") => {
  const empty = {
    overall: 0,
    confidence: 0,
    clarity: 0,
    relevance: 0,
    structure: 0,
    technicalDepth: 0,
    communication: 0,
    strengths: [],
    workOn: [],
    summary: "Assessment could not be generated. Check your GEMINI_API_KEY and try again.",
    perQuestion: [],
  };

  if (!qaList.length) return { ...empty, assessmentSource: "none" };

  if (!process.env.GEMINI_API_KEY) {
    console.warn("[Gemini] GEMINI_API_KEY not set — using heuristic assessment");
    return buildHeuristicInterviewAssessment(
      qaList,
      interviewType,
      "GEMINI_API_KEY not set",
    );
  }

  try {
    const typeContext = TYPE_CONTEXT[interviewType] || TYPE_CONTEXT.behavioral;
    const qaBody = qaList
      .map(
        (qa, i) =>
          `### Question ${i + 1}\n${qa.question}\n### Transcribed answer ${i + 1}\n${qa.transcription || "(No spoken response detected.)"}`
      )
      .join("\n\n");

    const prompt = `You are a senior interview evaluator with 15+ years of hiring experience.

Interview type: ${interviewType}.
Evaluation focus:
${typeContext}

Below is the full mock interview (all questions and the candidate's transcribed spoken answers). Base scores only on what appears in the transcripts.

${qaBody}

Task:
1. Score the interview AS A WHOLE (0-100) on: confidence, clarity, relevance, structure, technicalDepth, communication — same definitions as in a professional rubric. technicalDepth: use low scores for vague non-technical answers; weight higher for technical/system-design interviews.
2. overall: single 0-100 holistic score (not a simple average; weight relevance and clarity highly).
3. strengths: 3-5 specific bullets citing what went well (reference content).
4. workOn: 3-5 specific, actionable improvements.
5. summary: 2-3 sentences overall.
6. perQuestion: one object per question IN ORDER, each with the six dimension scores (0-100 for that answer) and feedback: 2-4 short bullets for that answer only.

Return ONLY valid JSON (no markdown):
{
  "overall": number,
  "confidence": number,
  "clarity": number,
  "relevance": number,
  "structure": number,
  "technicalDepth": number,
  "communication": number,
  "strengths": ["string"],
  "workOn": ["string"],
  "summary": "string",
  "perQuestion": [
    {
      "confidence": number,
      "clarity": number,
      "relevance": number,
      "structure": number,
      "technicalDepth": number,
      "communication": number,
      "feedback": ["string"]
    }
  ]
}`;

    let text;
    try {
      const result = await retryGeminiForBatch(() =>
        generateContentWithModel(GEMINI_MODEL_PRIMARY, prompt),
      );
      text = extractTextFromGeminiResult(result);
    } catch (primaryErr) {
      if (GEMINI_MODEL_FALLBACK && GEMINI_MODEL_FALLBACK !== GEMINI_MODEL_PRIMARY) {
        console.warn(
          `[Gemini] Primary model failed (${primaryErr.message}); trying ${GEMINI_MODEL_FALLBACK}`,
        );
        const result2 = await retryGeminiForBatch(() =>
          generateContentWithModel(GEMINI_MODEL_FALLBACK, prompt),
        );
        text = extractTextFromGeminiResult(result2);
      } else {
        throw primaryErr;
      }
    }

    const parsed = parseJsonFromModelText(text);

    const n = qaList.length;
    let perQuestion = Array.isArray(parsed.perQuestion) ? parsed.perQuestion : [];
    while (perQuestion.length < n) {
      perQuestion.push({
        confidence: 0,
        clarity: 0,
        relevance: 0,
        structure: 0,
        technicalDepth: 0,
        communication: 0,
        feedback: [],
      });
    }
    perQuestion = perQuestion.slice(0, n).map((pq) => ({
      confidence: clampScore(pq.confidence),
      clarity: clampScore(pq.clarity),
      relevance: clampScore(pq.relevance),
      structure: clampScore(pq.structure),
      technicalDepth: clampScore(pq.technicalDepth),
      communication: clampScore(pq.communication),
      feedback: Array.isArray(pq.feedback) ? pq.feedback : [],
    }));

    return {
      overall: clampScore(parsed.overall),
      confidence: clampScore(parsed.confidence),
      clarity: clampScore(parsed.clarity),
      relevance: clampScore(parsed.relevance),
      structure: clampScore(parsed.structure),
      technicalDepth: clampScore(parsed.technicalDepth),
      communication: clampScore(parsed.communication),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      workOn: Array.isArray(parsed.workOn) ? parsed.workOn : [],
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
      perQuestion,
      assessmentSource: "gemini",
    };
  } catch (err) {
    const msg = err.message || String(err);
    console.error("Batch interview assessment error:", msg);
    const hint =
      /429|quota|rate|Resource exhausted/i.test(msg)
        ? "Gemini rate limit / quota (429) — showing offline estimate instead."
        : /API key|401|403|invalid|PERMISSION_DENIED/i.test(msg)
          ? "Gemini rejected the API key — showing offline estimate."
          : `Gemini error — showing offline estimate. (${msg.slice(0, 120)})`;

    return buildHeuristicInterviewAssessment(qaList, interviewType, hint);
  }
};

/**
 * Generate dynamic interview questions using Gemini.
 * Falls back to null on failure so the controller can use its built-in bank.
 *
 * @param {string} interviewType - behavioral | technical | system-design | hr
 * @param {number} count - Number of questions to generate
 * @param {string} [role] - Optional job role context (e.g. "Software Engineer")
 * @returns {Promise<string[]|null>} Array of question strings or null on failure
 */
const generateQuestions = async (interviewType, count, role = "Software Engineer") => {
  try {
    const model = genAI.getGenerativeModel({
      model: resolveGeminiModelName(GEMINI_MODEL_PRIMARY),
      safetySettings: INTERVIEW_SAFETY_SETTINGS,
    });

    const typeDescriptions = {
      behavioral: "behavioral (STAR method, past experiences, leadership, teamwork, conflict resolution)",
      technical: "technical (coding concepts, algorithms, system internals, debugging, best practices)",
      "system-design": "system design (distributed systems, scalability, architecture trade-offs)",
      hr: "HR / culture-fit (motivations, career goals, work style, salary, expectations)",
    };

    const desc = typeDescriptions[interviewType] || typeDescriptions.behavioral;

    const prompt = `You are a senior interviewer at a top tech company. Generate exactly ${count} unique, realistic ${desc} interview questions for a ${role} candidate.

Rules:
- Each question should be distinct and non-repetitive
- Vary the difficulty and focus areas
- Make them realistic and commonly asked in real interviews
- Do NOT number the questions, return them as plain text items

Return ONLY a JSON array of ${count} question strings, no markdown:
["question 1", "question 2", ...]`;

    const result = await model.generateContent(prompt);
    let text = result.response.text().replace(/```json|```/g, "").trim();
    const questions = JSON.parse(text);

    if (!Array.isArray(questions) || questions.length === 0) return null;
    // Ensure we have exactly the right count
    return questions.slice(0, count);
  } catch (err) {
    console.warn("Question generation failed, will use fallback bank:", err.message);
    return null;
  }
};

/**
 * Generate a dynamic skill gap analysis using Gemini.
 * @param {string} roleName
 * @param {string[]} userSkills
 * @param {string} userBio
 * @returns {Promise<Object|null>} JSON structured analysis or null if failed
 */
const generateSkillGapAnalysis = async (roleName, userSkills = [], userBio = '') => {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const prompt = `You are an expert tech recruiter and career coach.
A candidate is targeting the role of "${roleName}".
Here are the candidate's reported skills: ${userSkills.length > 0 ? userSkills.join(', ') : 'None specified'}
Here is the candidate's bio (for context): ${userBio || 'Not provided'}

Task:
Perform a detailed skill gap analysis between the candidate's current profile and the ideal requirements for a "${roleName}".

1. Determine 3 to 4 major skill categories for this role (e.g., "Frontend", "Backend", "Infrastructure", "Core", etc.).
2. Within each category, identify 4-6 essential skills.
3. For each skill, assign a "required" score (0-100) representing how critical it is for the role (usually 60-95).
4. Evaluate the candidate's current "level" (0-100) for that skill, based purely on their reported skills and bio. If they clearly possess the skill (e.g. they list "React" and the skill is "React"), give them a level near or above the requirement. If they mention related things but not the exact skill, give a partial score. If there is no mention or proof, give a low score (5-30).
5. Calculate "status" for each skill:
   - "strong" if (required - level) <= 5
   - "gap" if 5 < (required - level) <= 25
   - "critical" if (required - level) > 25
6. Calculate "matchScore" (0-100) as the average of min(100, (level/required)*100) for all skills.
7. Provide up to 6 specific "recommendations" for skills that are "critical" or "gap". Assign priority "high" (for critical) or "medium" (for gap).

Return ONLY valid JSON matching this schema exactly, and NO markdown fences.
{
  "role": "${roleName}",
  "matchScore": number,
  "strong": number,
  "gaps": number,
  "critical": number,
  "categories": [
    {
      "name": "string",
      "skills": [
        { "name": "string", "level": number, "required": number, "status": "strong" | "gap" | "critical" }
      ]
    }
  ],
  "recommendations": [
    { "skill": "string", "priority": "high" | "medium", "resource": "string (e.g., Learn X on Coursera)", "time": "string (e.g., 2 weeks)" }
  ]
}`;

    const result = await retryWithBackoff(async () => {
      const model = genAI.getGenerativeModel({
        model: resolveGeminiModelName(GEMINI_MODEL_PRIMARY),
        safetySettings: INTERVIEW_SAFETY_SETTINGS,
      });
      return model.generateContent(prompt);
    });

    const text = extractTextFromGeminiResult(result);
    const parsed = parseJsonFromModelText(text);

    return parsed;
  } catch (err) {
    console.error("Gemini Skill Gap Error:", err.message || err);
    return null;
  }
};

/**
 * Generate a dynamic career roadmap using Gemini.
 * @param {string} targetRole
 * @param {string[]} userSkills
 * @returns {Promise<Object|null>} JSON structured roadmap or null if failed
 */
const generateCareerRoadmap = async (targetRole, userSkills = []) => {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const prompt = `You are an expert tech recruiter and technical career coach.
A candidate wants to become a "${targetRole}".
Their current skills are: ${userSkills.length > 0 ? userSkills.join(', ') : 'None specified'}.

Task:
Generate a personalized, progressive 5-phase career roadmap to help them absolutely master the "${targetRole}" role, starting from their current skill level.

1. Create exactly 5 progressive phases.
2. For each phase, assign a "phase" number (1 to 5).
3. Provide a catchy "title" for the phase (e.g., "Foundation", "Backend Deep Dive", "System Design").
4. Estimate a "duration" (e.g., "4 weeks", "2 months").
5. Default the "status" of the first phase to "in-progress" and the remaining phases to "locked". If their current skills are very high, you can set the first phase to "completed" and the second to "in-progress".
6. Assign a "color" for the phase in hex (e.g., "#00e09e", "#7c6cf0", "#00d4cf", "#ff6b9d", "#ffd166" or similar vibrant colors).
7. Under each phase, create exactly 4 "milestones".
8. Each milestone needs a "title" (e.g., "React.js Deep Dive").
9. Each milestone needs a "type": MUST be either "course", "project", or "challenge".
10. Set "done" to false for all milestones (unless the phase is "completed", then set them to true).

Return ONLY valid JSON matching this schema exactly, and NO markdown fences.
{
  "phases": [
    {
      "phase": number,
      "title": "string",
      "duration": "string",
      "status": "completed" | "in-progress" | "locked",
      "color": "string (hex)",
      "milestones": [
        {
          "title": "string",
          "type": "course" | "project" | "challenge",
          "done": boolean
        }
      ]
    }
  ]
}`;

    const result = await retryWithBackoff(async () => {
      const model = genAI.getGenerativeModel({
        model: resolveGeminiModelName(GEMINI_MODEL_PRIMARY),
        safetySettings: INTERVIEW_SAFETY_SETTINGS,
      });
      return model.generateContent(prompt);
    });

    const text = extractTextFromGeminiResult(result);
    const parsed = parseJsonFromModelText(text);

    return parsed;
  } catch (err) {
    console.error("Gemini Career Roadmap Error:", err.message || err);
    return null;
  }
};

module.exports = {
  evaluateAnswer,
  generateLocalInterviewAssessment,
  generateBatchInterviewAssessment,
  generateQuestions,
  parseJsonFromModelText,
  generateSkillGapAnalysis,
  generateCareerRoadmap,
};
