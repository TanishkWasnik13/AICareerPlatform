const fs = require("fs");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const transcribeAudio = async (audioPath) => {
  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-pro",
    });

    const audioBuffer = fs.readFileSync(audioPath);

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: "audio/wav",
          data: audioBuffer.toString("base64"),
        },
      },
      {
        text: "Transcribe this interview answer clearly. Ignore filler words like um, uh.",
      },
    ]);

    return result.response.text();
  } catch (err) {
    console.error("Gemini Speech Error:", err);
    throw err;
  }
};

module.exports = transcribeAudio;