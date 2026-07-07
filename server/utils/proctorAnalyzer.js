const ML_SERVER_URL = process.env.ML_SERVER_URL || "http://localhost:5001";
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const fs = require("fs");
const path = require("path");

ffmpeg.setFfmpegPath(ffmpegPath);

const DEFAULT_SIGNALS = {
  faceCount: 0,
  facePresence: false,
  rawFaceCount: 0,
  trackingState: "searching",
  eyeContactScore: 0,
  movementScore: 0,
  postureScore: 0,
  emotion: "unknown",
  frameQuality: {
    brightness: 0,
    contrast: 0,
    sharpness: 0,
    overall: 0,
  },
};

/**
 * Analyze a webcam frame for lightweight proctoring signals using ML OpenCV service.
 * @param {{ frameData: string, sessionKey: string }} params
 */
async function analyzeProctorFrame({ frameData, sessionKey }) {
  try {
    const url = new URL("/proctor/analyze-frame", ML_SERVER_URL);
    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ frameData, sessionKey }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Proctor service returned ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || "Proctor service failed");
    }

    return {
      suspiciousReasons: Array.isArray(data.suspiciousReasons)
        ? data.suspiciousReasons
        : [],
      proctoring: data.proctoring || {
        suspicionScore: 0,
        integrityScore: 100,
        status: "normal",
      },
      signals: data.signals || DEFAULT_SIGNALS,
      engineAvailable: true,
    };
  } catch (err) {
    console.warn("Proctor analyzer fallback:", err.message || err);
    return {
      suspiciousReasons: [],
      proctoring: {
        suspicionScore: 0,
        integrityScore: 100,
        status: "unavailable",
      },
      signals: {
        ...DEFAULT_SIGNALS,
        emotion: "unavailable",
      },
      engineAvailable: false,
      error: err.message || String(err),
    };
  }
}

function extractVideoFrames(videoPath, frameCount = 5) {
  return new Promise((resolve) => {
    if (!videoPath || !fs.existsSync(videoPath)) {
      resolve([]);
      return;
    }

    const outputDir = path.dirname(videoPath);
    const baseName = path.basename(videoPath, path.extname(videoPath));
    const framePattern = path.join(outputDir, `${baseName}_opencv_%03d.jpg`);

    ffmpeg(videoPath)
      .outputOptions([
        "-vf",
        "fps=1",
        "-frames:v",
        String(frameCount),
        "-q:v",
        "3",
      ])
      .output(framePattern)
      .on("end", () => {
        const frames = [];
        for (let i = 1; i <= frameCount; i += 1) {
          const framePath = path.join(
            outputDir,
            `${baseName}_opencv_${String(i).padStart(3, "0")}.jpg`,
          );
          if (fs.existsSync(framePath)) frames.push(framePath);
        }
        resolve(frames);
      })
      .on("error", (err) => {
        console.warn("OpenCV frame extraction failed:", err.message || err);
        resolve([]);
      })
      .run();
  });
}

function cleanupFrames(framePaths) {
  for (const framePath of framePaths) {
    try {
      if (fs.existsSync(framePath)) fs.unlinkSync(framePath);
    } catch (_) {
      // Ignore cleanup failures.
    }
  }
}

function average(values) {
  const nums = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (!nums.length) return 0;
  return Math.round(nums.reduce((sum, value) => sum + value, 0) / nums.length);
}

async function analyzeRecordedVideoWithOpenCV({ videoPath, sessionKey, frameCount = 5 }) {
  const framePaths = await extractVideoFrames(videoPath, frameCount);
  if (!framePaths.length) {
    return {
      available: false,
      frameCount: 0,
      faceDetectionRate: 0,
      multipleFacesFrames: 0,
      faceMissingFrames: 0,
      signals: DEFAULT_SIGNALS,
      nonVerbal: {
        eyeContact: 0,
        posture: 0,
        facialExpression: 0,
        gestures: 0,
        overallPresence: 0,
        observations: ["Video analysis could not sample frames from this recording."],
      },
      suspiciousReasons: [],
    };
  }

  try {
    const analyses = [];
    for (let i = 0; i < framePaths.length; i += 1) {
      const frameData = `data:image/jpeg;base64,${fs.readFileSync(framePaths[i]).toString("base64")}`;
      // eslint-disable-next-line no-await-in-loop
      const analysis = await analyzeProctorFrame({
        frameData,
        sessionKey: `${sessionKey}:recorded:${i}`,
      });
      analyses.push(analysis);
    }

    const signals = analyses.map((analysis) => analysis.signals || DEFAULT_SIGNALS);
    const available = analyses.some((analysis) => analysis.engineAvailable !== false);
    const framesWithFace = signals.filter((signal) => signal.facePresence).length;
    const multipleFacesFrames = signals.filter((signal) => (signal.faceCount || 0) > 1).length;
    const faceMissingFrames = signals.length - framesWithFace;
    const eyeContact = average(signals.map((signal) => signal.eyeContactScore));
    const movement = average(signals.map((signal) => signal.movementScore));
    const posture = average(signals.map((signal) => signal.postureScore));
    const expressionScore = average(
      signals.map((signal) => (signal.emotion === "positive" ? 82 : signal.emotion === "neutral" ? 68 : 45)),
    );
    const overallPresence = Math.round(
      (eyeContact * 0.28) +
        (posture * 0.34) +
        ((100 - Math.min(100, movement)) * 0.18) +
        (expressionScore * 0.20),
    );
    const suspiciousReasons = Array.from(
      new Set(analyses.flatMap((analysis) => analysis.suspiciousReasons || [])),
    );
    const observations = [];

    if (framesWithFace === 0) {
      observations.push("No face was detected in the sampled video frames.");
    } else {
      observations.push(`Face detected in ${framesWithFace}/${signals.length} sampled frame(s).`);
    }
    if (multipleFacesFrames > 0) {
      observations.push(`Multiple faces appeared in ${multipleFacesFrames} sampled frame(s).`);
    }
    if (movement > 75) {
      observations.push("High movement detected; keep camera framing stable.");
    }
    if (posture < 55 && framesWithFace > 0) {
      observations.push("Posture or camera alignment needs improvement.");
    }
    if (eyeContact < 55 && framesWithFace > 0) {
      observations.push("Eye contact with the camera was low in sampled frames.");
    }

    return {
      available,
      frameCount: signals.length,
      faceDetectionRate: Math.round((framesWithFace / Math.max(1, signals.length)) * 100),
      multipleFacesFrames,
      faceMissingFrames,
      suspiciousReasons,
      signals: {
        faceCount: Math.max(...signals.map((signal) => signal.faceCount || 0), 0),
        facePresence: framesWithFace > 0,
        eyeContactScore: eyeContact,
        movementScore: movement,
        postureScore: posture,
        emotion: signals.find((signal) => signal.emotion && signal.emotion !== "unknown")?.emotion || "unknown",
      },
      nonVerbal: {
        eyeContact,
        posture,
        facialExpression: expressionScore,
        gestures: Math.max(0, Math.min(100, 100 - movement)),
        overallPresence,
        observations,
      },
    };
  } finally {
    cleanupFrames(framePaths);
  }
}

module.exports = {
  analyzeProctorFrame,
  analyzeRecordedVideoWithOpenCV,
};
