const { GoogleGenerativeAI } = require("@google/generative-ai");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const fs = require("fs");
const path = require("path");

ffmpeg.setFfmpegPath(ffmpegPath);

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/**
 * Retry an async function with exponential backoff for 429 errors.
 */
async function retryWithBackoff(fn, maxRetries = 0, baseDelayMs = 3000) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const is429 = err.status === 429 || (err.message && err.message.includes("429"));
      if (!is429 || attempt === maxRetries) throw err;

      let delayMs = baseDelayMs * Math.pow(2, attempt);
      const retryMatch = err.message && err.message.match(/retry in (\d+\.?\d*)/i);
      if (retryMatch) {
        delayMs = Math.max(delayMs, Math.ceil(parseFloat(retryMatch[1]) * 1000) + 1000);
      }
      console.log(`[VideoAnalyzer] Rate limited. Retrying in ${Math.round(delayMs / 1000)}s (attempt ${attempt + 1}/${maxRetries})...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Extract key frames from a video at regular intervals.
 * @param {string} videoPath - Path to the video file
 * @param {number} intervalSec - Seconds between frames (default: 5)
 * @param {number} maxFrames - Maximum number of frames to extract (default: 6)
 * @returns {Promise<string[]>} Array of frame file paths
 */
const extractKeyFrames = (videoPath, intervalSec = 10, maxFrames = 1) => {
  return new Promise((resolve, reject) => {
    const outputDir = path.dirname(videoPath);
    const baseName = path.basename(videoPath, path.extname(videoPath));
    const framePattern = path.join(outputDir, `${baseName}_frame_%03d.jpg`);

    ffmpeg(videoPath)
      .outputOptions([
        `-vf`, `fps=1/${intervalSec}`,
        `-frames:v`, `${maxFrames}`,
        `-q:v`, `2`,
      ])
      .output(framePattern)
      .on("end", () => {
        // Collect generated frame files
        const frames = [];
        for (let i = 1; i <= maxFrames; i++) {
          const framePath = path.join(
            outputDir,
            `${baseName}_frame_${String(i).padStart(3, "0")}.jpg`
          );
          if (fs.existsSync(framePath)) {
            frames.push(framePath);
          }
        }
        resolve(frames);
      })
      .on("error", (err) => {
        console.error("Frame extraction error:", err.message);
        resolve([]); // Return empty array instead of rejecting
      })
      .run();
  });
};

/**
 * Analyze video frames for body language and non-verbal cues using Gemini Vision.
 * @param {string} videoPath - Path to the video file
 * @returns {Promise<Object>} Non-verbal analysis scores and observations
 */
const analyzeVideo = async (videoPath) => {
  try {
    // Extract key frames
    const framePaths = await extractKeyFrames(videoPath);

    if (framePaths.length === 0) {
      console.warn("No frames extracted, skipping video analysis");
      return getDefaultScores();
    }

    // Prepare frames as inline data for Gemini
    const frameParts = framePaths.map((fp) => ({
      inlineData: {
        mimeType: "image/jpeg",
        data: fs.readFileSync(fp).toString("base64"),
      },
    }));

    const prompt = `You are an expert interview coach analyzing video frames from a mock interview.
Analyze the candidate's non-verbal communication across these frames:

1. **Eye Contact** (0-100): Is the candidate looking at the camera (simulating eye contact with interviewer)?
2. **Posture** (0-100): Is the candidate sitting upright with engaged, professional body language?
3. **Facial Expression** (0-100): Does the candidate show appropriate expressiveness, confidence, and engagement?
4. **Gestures** (0-100): Are there supportive hand gestures? Or nervous fidgeting?
5. **Overall Presence** (0-100): Overall professional presence and visual impression.

Also provide 2-3 brief observations about what the candidate does well or could improve.

Return ONLY valid JSON (no markdown formatting):
{
  "eyeContact": number,
  "posture": number,
  "facialExpression": number,
  "gestures": number,
  "overallPresence": number,
  "observations": ["string", "string"]
}`;

    const result = await retryWithBackoff(async () => {
      const model = genAI.getGenerativeModel({
        model: "gemini-2.0-flash",
      });
      return await model.generateContent([...frameParts, { text: prompt }]);
    });
    let text = result.response.text();

    // Clean markdown formatting
    text = text.replace(/```json|```/g, "").trim();

    const parsed = JSON.parse(text);

    // Cleanup frame files
    cleanupFrames(framePaths);

    return {
      eyeContact: clampScore(parsed.eyeContact),
      posture: clampScore(parsed.posture),
      facialExpression: clampScore(parsed.facialExpression),
      gestures: clampScore(parsed.gestures),
      overallPresence: clampScore(parsed.overallPresence),
      observations: Array.isArray(parsed.observations)
        ? parsed.observations
        : [],
    };
  } catch (err) {
    console.error("Video Analysis Error:", err.message);
    return getDefaultScores();
  }
};

function clampScore(val) {
  const num = Number(val);
  if (isNaN(num)) return 50;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function getDefaultScores() {
  return {
    eyeContact: 0,
    posture: 0,
    facialExpression: 0,
    gestures: 0,
    overallPresence: 0,
    observations: ["Video analysis was not available for this answer."],
  };
}

function cleanupFrames(framePaths) {
  for (const fp of framePaths) {
    try {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch (e) {
      // Ignore cleanup errors
    }
  }
}

module.exports = { analyzeVideo, extractKeyFrames };
