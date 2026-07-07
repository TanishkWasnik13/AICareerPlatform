const fs = require("fs");
const path = require("path");

const ML_SERVER_URL = process.env.ML_SERVER_URL || "http://localhost:5001";

/**
 * Transcribe audio file using the Whisper model via the Python ML backend.
 * @param {string} audioPath - Absolute path to the audio file (.wav)
 * @returns {Promise<{transcription: string, segments: Array}>}
 */
const whisperTranscribe = async (audioPath) => {
  try {
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Audio file not found: ${audioPath}`);
    }

    const fileBuffer = fs.readFileSync(audioPath);
    const fileName = path.basename(audioPath);

    // Build multipart form data manually using built-in modules
    const boundary = `----FormBoundary${Date.now()}`;
    const header = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="${fileName}"\r\nContent-Type: audio/wav\r\n\r\n`
    );
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body = Buffer.concat([header, fileBuffer, footer]);

    const url = new URL("/transcribe", ML_SERVER_URL);

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      body: body,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.error || `Whisper server returned ${response.status}`
      );
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || "Transcription failed");
    }

    return {
      transcription: data.transcription || "",
      segments: data.segments || [],
      language: data.language || "en",
    };
  } catch (err) {
    console.error("Whisper Transcription Error:", err.message);
    const conn =
      err.cause?.code === "ECONNREFUSED" ||
      (err.message && /fetch failed|ECONNREFUSED|network/i.test(err.message));
    if (conn) {
      throw new Error(
        `Whisper service unreachable (${ML_SERVER_URL}). Start: cd ml && python app.py`,
      );
    }
    throw err;
  }
};

module.exports = whisperTranscribe;
