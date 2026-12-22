const fs = require('fs');
const path = require('path');
const logger = require('./logger');
const { runFfmpeg } = require('./ffmpeg');

const APPLE_PLAYBACK_MIME = 'audio/mp4';
const APPLE_PLAYBACK_EXTENSION = '.m4a';
const COPY_SAFE_EXTENSIONS = new Set(['.m4a', '.m4s', '.mp4']);

const ensureParentDir = (filePath) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
};

const removeFileIfExists = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

const buildTempOutputPath = (targetPath) =>
  `${targetPath}.${process.pid}.${Date.now()}.tmp${APPLE_PLAYBACK_EXTENSION}`;

const isCopyCompatibleSource = (sourcePath = '', sourceContentType = '') => {
  const extension = path.extname(String(sourcePath || '')).toLowerCase();
  const normalizedContentType = String(sourceContentType || '').toLowerCase();

  return (
    COPY_SAFE_EXTENSIONS.has(extension) ||
    normalizedContentType.includes('audio/mp4') ||
    normalizedContentType.includes('video/mp4')
  );
};

const finalizeNormalizedOutput = (tempPath, targetPath) => {
  if (!fs.existsSync(tempPath)) {
    throw new Error('标准化输出文件不存在');
  }

  ensureParentDir(targetPath);
  removeFileIfExists(targetPath);
  fs.renameSync(tempPath, targetPath);
};

const createCommonFfmpegArgs = (sourcePath, outputPath) => [
  '-y',
  '-hide_banner',
  '-loglevel',
  'error',
  '-nostdin',
  '-i',
  sourcePath,
  '-vn',
  '-map',
  '0:a:0',
  '-movflags',
  '+faststart',
  outputPath,
];

const normalizeAudioForPlayback = async (
  sourcePath,
  targetPath,
  options = {}
) => {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error('源音频文件不存在');
  }

  ensureParentDir(targetPath);

  const tempOutputPath = buildTempOutputPath(targetPath);
  const sourceContentType = String(options.sourceContentType || '').toLowerCase();
  const contextLabel = options.contextLabel || path.basename(sourcePath);

  const cleanupTempOutput = () => {
    removeFileIfExists(tempOutputPath);
  };

  const shouldTryCopy = isCopyCompatibleSource(sourcePath, sourceContentType);

  if (shouldTryCopy) {
    try {
      await runFfmpeg([
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-i',
        sourcePath,
        '-vn',
        '-map',
        '0:a:0',
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        tempOutputPath,
      ]);

      finalizeNormalizedOutput(tempOutputPath, targetPath);
      return {
        outputPath: targetPath,
        mimeType: APPLE_PLAYBACK_MIME,
        method: 'copy',
        fileSize: fs.statSync(targetPath).size,
      };
    } catch (error) {
      cleanupTempOutput();
      logger.warn(
        `[audioNormalize] ${contextLabel} 直接重封装失败，回退转码: ${error.message}`
      );
    }
  }

  try {
    await runFfmpeg([
      ...createCommonFfmpegArgs(sourcePath, tempOutputPath).slice(0, -1),
      '-c:a',
      'aac',
      '-b:a',
      String(options.audioBitrate || '192k'),
      tempOutputPath,
    ]);

    finalizeNormalizedOutput(tempOutputPath, targetPath);
    return {
      outputPath: targetPath,
      mimeType: APPLE_PLAYBACK_MIME,
      method: 'transcode',
      fileSize: fs.statSync(targetPath).size,
    };
  } catch (error) {
    cleanupTempOutput();
    throw new Error(`标准化音频失败: ${error.message}`);
  }
};

const ensureNormalizedPlaybackFile = async ({
  sourcePath,
  targetPath,
  sourceContentType = '',
  force = false,
  contextLabel = '',
  audioBitrate,
} = {}) => {
  if (!sourcePath || !targetPath) {
    throw new Error('缺少标准化音频所需路径');
  }

  if (!force && fs.existsSync(targetPath)) {
    return {
      outputPath: targetPath,
      mimeType: APPLE_PLAYBACK_MIME,
      method: 'existing',
      fileSize: fs.statSync(targetPath).size,
    };
  }

  return normalizeAudioForPlayback(sourcePath, targetPath, {
    sourceContentType,
    contextLabel,
    audioBitrate,
  });
};

module.exports = {
  APPLE_PLAYBACK_EXTENSION,
  APPLE_PLAYBACK_MIME,
  ensureNormalizedPlaybackFile,
  normalizeAudioForPlayback,
};
