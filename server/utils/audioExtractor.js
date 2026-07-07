const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const { resolve } = require("path");

ffmpeg.setFfmpegPath(ffmpegPath);

const extractAudio = (videoPath,outputPath) =>{
    return new Promise((resolve,reject)=>{
        ffmpeg(videoPath)
        .noVideo()
        .audioCodec("pcm_s16le")
        .audioFrequency(16000)
        .audioChannels(1)
        .format("wav")
        .on("end",() => resolve(outputPath))
        .on("error",reject)
        .save(outputPath);
    });
};

module.exports = extractAudio;