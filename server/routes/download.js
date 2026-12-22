const express = require('express');
const router = express.Router();
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const logger = require('../utils/logger');
const { resolveAuthorizedUserId } = require('../utils/requestUser');
const {
  getRequestBaseUrl,
  normalizeDownloadTask,
  normalizeDownloadTasks,
} = require('../utils/publicBaseUrl');
const {
  normalizeAudioMimeType,
  streamAudioFile,
} = require('../utils/audioStream');
const {
  APPLE_PLAYBACK_EXTENSION,
  APPLE_PLAYBACK_MIME,
  ensureNormalizedPlaybackFile,
} = require('../utils/audioNormalize');
const {
  enqueueNormalizationJob,
  NORMALIZATION_JOB_PRIORITY,
} = require('../utils/normalizationQueue');
const { cleanTrackTitle, normalizeText } = require('../utils/text');

const DOWNLOAD_DIR = path.join(__dirname, '../downloads');
const DOWNLOAD_SOURCE_DIR = path.join(DOWNLOAD_DIR, '_source');
const DOWNLOAD_PLAYBACK_DIR = path.join(DOWNLOAD_DIR, '_playback');
const KARAOKE_DIR = path.join(DOWNLOAD_DIR, 'karaoke');
const TEMP_DIR = path.join(__dirname, '../temp');
const DOWNLOAD_STATE_FILE = path.join(TEMP_DIR, 'download-state.json');
const KARAOKE_STATE_FILE = path.join(TEMP_DIR, 'karaoke-state.json');
const NORMALIZATION_RETRY_COOLDOWN_MS = 10 * 60 * 1000;

[DOWNLOAD_DIR, DOWNLOAD_SOURCE_DIR, DOWNLOAD_PLAYBACK_DIR, TEMP_DIR].forEach(
  (dirPath) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }
);

const downloadQueue = new Map();
const MAX_CONCURRENT_DOWNLOADS = 3;
let currentDownloads = 0;
const KNOWN_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.aac',
  '.wav',
  '.flac',
  '.ogg',
  '.oga',
  '.opus',
  '.webm',
  '.m4a',
  '.m4s',
  '.mp4',
]);

const isTaskVisibleToSession = (task, sessionId, userId = '') => {
  if (!task) {
    return false;
  }

  if (task.ownerUserId) {
    return task.ownerUserId === userId;
  }

  if (!task.ownerSessionId) {
    return true;
  }

  return task.ownerSessionId === sessionId;
};

const getSessionTasks = (sessionId, userId = '') =>
  Array.from(downloadQueue.values()).filter((task) =>
    isTaskVisibleToSession(task, sessionId, userId)
  );

const sanitizeFilename = (filename = '') =>
  String(filename || '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 200);

const buildDisplayFilename = (
  title = '',
  extension = APPLE_PLAYBACK_EXTENSION
) => {
  const normalizedTitle = cleanTrackTitle(title, '未知标题');
  const safeBaseName = sanitizeFilename(normalizedTitle || 'audio') || 'audio';
  const normalizedExtension = KNOWN_AUDIO_EXTENSIONS.has(
    String(extension || '').toLowerCase()
  )
    ? String(extension).toLowerCase()
    : APPLE_PLAYBACK_EXTENSION;

  return `${safeBaseName}${normalizedExtension}`;
};

const buildDownloadSourcePath = (taskId, extension = '.m4a') => {
  const normalizedExtension = KNOWN_AUDIO_EXTENSIONS.has(
    String(extension || '').toLowerCase()
  )
    ? String(extension).toLowerCase()
    : '.m4a';

  return path.join(DOWNLOAD_SOURCE_DIR, `${taskId}${normalizedExtension}`);
};

const buildDownloadPlaybackPath = (taskId) =>
  path.join(DOWNLOAD_PLAYBACK_DIR, `${taskId}${APPLE_PLAYBACK_EXTENSION}`);

const inferDownloadExtension = (sourceUrl = '', contentType = '') => {
  const normalizedContentType = String(contentType || '').toLowerCase();

  try {
    const parsed = new URL(sourceUrl);
    const extension = path.extname(parsed.pathname || '').toLowerCase();
    if (KNOWN_AUDIO_EXTENSIONS.has(extension)) {
      return extension;
    }
  } catch {
  }

  if (normalizedContentType.includes('audio/mpeg')) return '.mp3';
  if (normalizedContentType.includes('audio/aac')) return '.aac';
  if (normalizedContentType.includes('audio/wav')) return '.wav';
  if (normalizedContentType.includes('audio/flac')) return '.flac';
  if (normalizedContentType.includes('audio/ogg')) return '.ogg';
  if (normalizedContentType.includes('audio/webm')) return '.webm';
  if (normalizedContentType.includes('audio/mp4')) return '.m4a';
  if (normalizedContentType.includes('video/mp4')) return '.mp4';

  return '.m4a';
};

const removeFileIfExists = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

const collectTaskFilePaths = (task = {}) =>
  Array.from(
    new Set(
      [task.sourcePath, task.playbackPath, task.savePath].filter(
        (filePath) => typeof filePath === 'string' && filePath.trim()
      )
    )
  );

const getPlayableTaskPath = (task = {}) => {
  if (task.playbackPath && fs.existsSync(task.playbackPath)) {
    return task.playbackPath;
  }

  if (task.savePath && fs.existsSync(task.savePath)) {
    return task.savePath;
  }

  if (task.sourcePath && fs.existsSync(task.sourcePath)) {
    return task.sourcePath;
  }

  return '';
};

const hydrateLegacyDownloadTask = (task = {}) => {
  if (!task || typeof task !== 'object') {
    return task;
  }

  const nextTask = { ...task };
  nextTask.title = normalizeText(nextTask.title, '未知标题');

  if (!nextTask.sourcePath && typeof nextTask.savePath === 'string') {
    nextTask.sourcePath = nextTask.savePath;
  }

  if (
    !nextTask.playbackPath &&
    typeof nextTask.normalizedPath === 'string' &&
    nextTask.normalizedPath
  ) {
    nextTask.playbackPath = nextTask.normalizedPath;
  }

  const playbackPath = nextTask.playbackPath || '';
  const sourcePath = nextTask.sourcePath || '';

  if (!nextTask.sourceMimeType) {
    nextTask.sourceMimeType = normalizeAudioMimeType(
      nextTask.audioUrl || sourcePath || nextTask.savePath || '',
      ''
    );
  }

  if (!nextTask.playbackMimeType && playbackPath) {
    nextTask.playbackMimeType = APPLE_PLAYBACK_MIME;
  }

  if (!nextTask.filename) {
    const displayExtension =
      playbackPath && fs.existsSync(playbackPath)
        ? APPLE_PLAYBACK_EXTENSION
        : path.extname(sourcePath || nextTask.savePath || '') ||
          APPLE_PLAYBACK_EXTENSION;
    nextTask.filename = buildDisplayFilename(nextTask.title, displayExtension);
  }

  if (!nextTask.normalizeStatus) {
    nextTask.normalizeStatus =
      playbackPath && fs.existsSync(playbackPath)
        ? 'completed'
        : nextTask.status === 'completed'
          ? 'pending'
          : 'idle';
  }

  const playablePath = getPlayableTaskPath(nextTask);
  if (playablePath) {
    nextTask.savePath = playablePath;
    nextTask.mimeType =
      playablePath === playbackPath && fs.existsSync(playbackPath)
        ? nextTask.playbackMimeType || APPLE_PLAYBACK_MIME
        : normalizeAudioMimeType(
            playablePath,
            nextTask.sourceMimeType || nextTask.mimeType || ''
          );
  }

  return nextTask;
};

const getDownloadStatus = (taskId) => {
  return downloadQueue.get(taskId);
};

const persistDownloadQueue = () => {
  fs.writeFileSync(
    DOWNLOAD_STATE_FILE,
    JSON.stringify(Array.from(downloadQueue.values()), null, 2),
    'utf8'
  );
};

const loadPersistedDownloadQueue = () => {
  if (!fs.existsSync(DOWNLOAD_STATE_FILE)) {
    return;
  }

  try {
    const raw = fs.readFileSync(DOWNLOAD_STATE_FILE, 'utf8');
    const tasks = JSON.parse(raw);

    if (!Array.isArray(tasks)) {
      return;
    }

    tasks.forEach((task) => {
      if (
        task &&
        typeof task.id === 'string' &&
        typeof task.status === 'string'
      ) {
        const normalizedTask = hydrateLegacyDownloadTask(task);

        if (
          normalizedTask.status === 'waiting' ||
          normalizedTask.status === 'downloading'
        ) {
          normalizedTask.status = 'failed';
          normalizedTask.error = '服务重启后任务已中断，请重试';
        }

        downloadQueue.set(normalizedTask.id, normalizedTask);
      }
    });
  } catch (error) {
    logger.error('加载下载任务状态失败:', error.message);
  }
};

const updateDownloadStatus = (taskId, updates) => {
  const current = downloadQueue.get(taskId);
  if (current) {
    downloadQueue.set(taskId, { ...current, ...updates });
    persistDownloadQueue();
  }
};

const cleanupKaraokeAssets = (taskId) => {
  const karaokeTaskDir = path.resolve(KARAOKE_DIR, taskId);
  const karaokeRoot = path.resolve(KARAOKE_DIR);

  if (karaokeTaskDir.startsWith(karaokeRoot) && fs.existsSync(karaokeTaskDir)) {
    fs.rmSync(karaokeTaskDir, { recursive: true, force: true });
  }

  if (!fs.existsSync(KARAOKE_STATE_FILE)) {
    return;
  }

  try {
    const raw = fs.readFileSync(KARAOKE_STATE_FILE, 'utf8');
    const tasks = JSON.parse(raw);

    if (!Array.isArray(tasks)) {
      return;
    }

    const filteredTasks = tasks.filter((task) => task?.downloadTaskId !== taskId);

    fs.writeFileSync(
      KARAOKE_STATE_FILE,
      JSON.stringify(filteredTasks, null, 2),
      'utf8'
    );
  } catch (error) {
    logger.error('清理伴奏缓存失败:', error.message);
  }
};

loadPersistedDownloadQueue();

const isNormalizationRetryCoolingDown = (task = {}) => {
  if (task.normalizeStatus !== 'failed') {
    return false;
  }

  const retryAnchor =
    task.lastNormalizeAttemptAt ||
    task.normalizeFailedAt ||
    task.normalizedAt ||
    '';
  const retryTime = new Date(retryAnchor).getTime();
  if (!Number.isFinite(retryTime) || retryTime <= 0) {
    return false;
  }

  return Date.now() - retryTime < NORMALIZATION_RETRY_COOLDOWN_MS;
};

const shouldWarmDownloadPlayback = (task = {}) => {
  if (!task || task.status !== 'completed') {
    return false;
  }

  const sourcePath = task.sourcePath || task.savePath || '';
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return false;
  }

  if (task.playbackPath && fs.existsSync(task.playbackPath)) {
    return false;
  }

  if (isNormalizationRetryCoolingDown(task)) {
    return false;
  }

  return task.normalizeStatus !== 'processing';
};

const downloadFile = async (taskId, url, outputPath, onProgress) => {
  const writer = fs.createWriteStream(outputPath);
  let downloadedBytes = 0;

  try {
    const response = await axios({
      method: 'GET',
      url,
      responseType: 'stream',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        Referer: 'https://www.bilibili.com/',
      },
      timeout: 30000,
    });

    const totalBytes = parseInt(response.headers['content-length'], 10) || 0;

    response.data.on('data', (chunk) => {
      downloadedBytes += chunk.length;
      if (onProgress && totalBytes > 0) {
        const progress = (downloadedBytes / totalBytes) * 100;
        onProgress(progress, downloadedBytes, totalBytes);
      }
    });

    await pipeline(response.data, writer);

    const redirectedUrl =
      response.request?.res?.responseUrl ||
      response.request?._redirectable?._currentUrl ||
      url;

    return {
      success: true,
      size: downloadedBytes,
      contentType: response.headers['content-type'] || '',
      finalUrl: redirectedUrl,
    };
  } catch (error) {
    removeFileIfExists(outputPath);
    throw error;
  }
};

const ensureDownloadPlaybackReady = async (
  task,
  { force = false, retryFailed = false } = {}
) => {
  if (!task) {
    return null;
  }

  const sourcePath = task.sourcePath || task.savePath || '';
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return null;
  }

  const playbackPath = task.playbackPath || buildDownloadPlaybackPath(task.id);
  const currentSourceMimeType = normalizeAudioMimeType(
    sourcePath,
    task.sourceMimeType || task.mimeType || ''
  );

  if (!force && playbackPath && fs.existsSync(playbackPath)) {
    Object.assign(task, {
      playbackPath,
      normalizedPath: playbackPath,
      playbackMimeType: APPLE_PLAYBACK_MIME,
      mimeType: APPLE_PLAYBACK_MIME,
      savePath: playbackPath,
      filename: task.filename || buildDisplayFilename(task.title),
      normalizeStatus: 'completed',
    });
    persistDownloadQueue();
    return {
      filePath: playbackPath,
      mimeType: APPLE_PLAYBACK_MIME,
      normalized: true,
    };
  }

  if (
    task.normalizeStatus === 'failed' &&
    !force &&
    (!retryFailed || isNormalizationRetryCoolingDown(task))
  ) {
    return {
      filePath: sourcePath,
      mimeType: currentSourceMimeType,
      normalized: false,
    };
  }

  Object.assign(task, {
    normalizeStatus: 'processing',
    normalizeError: '',
    lastNormalizeAttemptAt: new Date().toISOString(),
  });
  persistDownloadQueue();

  try {
    const normalizedResult = await ensureNormalizedPlaybackFile({
      sourcePath,
      targetPath: playbackPath,
      sourceContentType: task.sourceMimeType || currentSourceMimeType,
      contextLabel: `download:${task.id}`,
    });

    Object.assign(task, {
      playbackPath,
      normalizedPath: playbackPath,
      playbackMimeType: normalizedResult.mimeType,
      mimeType: normalizedResult.mimeType,
      savePath: playbackPath,
      filename: buildDisplayFilename(task.title),
      normalizeStatus: 'completed',
      normalizeMethod: normalizedResult.method,
      normalizedAt: new Date().toISOString(),
      normalizeError: '',
      normalizeFailedAt: '',
    });
    persistDownloadQueue();

    return {
      filePath: playbackPath,
      mimeType: normalizedResult.mimeType,
      normalized: true,
    };
  } catch (error) {
    logger.error(`下载音频标准化失败 (${task.id}): ${error.message}`);

    Object.assign(task, {
      playbackPath: '',
      normalizedPath: '',
      playbackMimeType: '',
      savePath: sourcePath,
      mimeType: currentSourceMimeType,
      normalizeStatus: 'failed',
      normalizeError: error.message,
      normalizeFailedAt: new Date().toISOString(),
    });
    persistDownloadQueue();

    return {
      filePath: sourcePath,
      mimeType: currentSourceMimeType,
      normalized: false,
    };
  }
};

const enqueueDownloadPlaybackWarmup = (
  task,
  {
    force = false,
    retryFailed = false,
    log = false,
    priority = NORMALIZATION_JOB_PRIORITY.DEFAULT,
  } = {}
) => {
  if (!task?.id) {
    return Promise.resolve(null);
  }

  if (!force && !shouldWarmDownloadPlayback(task)) {
    return Promise.resolve(null);
  }

  return enqueueNormalizationJob(
    `download:${task.id}`,
    () =>
      ensureDownloadPlaybackReady(task, {
        force,
        retryFailed,
      }),
    { log, priority }
  ).catch((error) => {
    logger.error(`下载标准化后台任务失败 (${task.id}): ${error.message}`);
    return null;
  });
};

Array.from(downloadQueue.values()).forEach((task) => {
  void enqueueDownloadPlaybackWarmup(task, {
    retryFailed: true,
    priority: NORMALIZATION_JOB_PRIORITY.BACKGROUND,
  });
});

const processDownload = async (taskId) => {
  const task = downloadQueue.get(taskId);
  if (!task) return;

  try {
    updateDownloadStatus(taskId, { status: 'downloading', progress: 0 });

    const normalizedTitle = cleanTrackTitle(task.title, '未知标题');
    const initialExtension = inferDownloadExtension(task.audioUrl);
    const sourcePath = buildDownloadSourcePath(taskId, initialExtension);

    const downloadResult = await downloadFile(
      taskId,
      task.audioUrl,
      sourcePath,
      (progress, downloaded, total) => {
        updateDownloadStatus(taskId, {
          progress,
          downloadedBytes: downloaded,
          totalBytes: total,
        });
      }
    );

    const sourceMimeType = normalizeAudioMimeType(
      downloadResult.finalUrl || sourcePath,
      downloadResult.contentType || ''
    );

    const baseCompletedData = {
      status: 'completed',
      progress: 100,
      title: normalizedTitle,
      sourcePath,
      sourceMimeType,
      sourceSize: downloadResult.size,
      filename: buildDisplayFilename(normalizedTitle),
      downloadUrl: `${task.publicBaseUrl}/api/download/stream/${encodeURIComponent(
        taskId
      )}`,
      completedAt: new Date().toISOString(),
    };

    try {
      const playbackPath = buildDownloadPlaybackPath(taskId);
      const normalizedResult = await ensureNormalizedPlaybackFile({
        sourcePath,
        targetPath: playbackPath,
        sourceContentType: sourceMimeType,
        contextLabel: `download:${taskId}`,
      });

      updateDownloadStatus(taskId, {
        ...baseCompletedData,
        playbackPath,
        normalizedPath: playbackPath,
        playbackMimeType: normalizedResult.mimeType,
        mimeType: normalizedResult.mimeType,
        savePath: playbackPath,
        normalizeStatus: 'completed',
        normalizeMethod: normalizedResult.method,
        normalizedAt: new Date().toISOString(),
        normalizeError: '',
      });

      logger.debug(
        `✅ 下载完成并标准化: ${normalizedTitle} (${normalizedResult.method})`
      );
    } catch (normalizeError) {
      logger.error(`⚠️ 下载已完成，但标准化失败: ${normalizeError.message}`);
      updateDownloadStatus(taskId, {
        ...baseCompletedData,
        playbackPath: '',
        normalizedPath: '',
        playbackMimeType: '',
        mimeType: sourceMimeType,
        savePath: sourcePath,
        filename: buildDisplayFilename(
          normalizedTitle,
          path.extname(sourcePath) || '.m4a'
        ),
        normalizeStatus: 'failed',
        normalizeError: normalizeError.message,
      });
    }
  } catch (error) {
    logger.error(`❌ 下载失败: ${error.message}`);
    updateDownloadStatus(taskId, {
      status: 'failed',
      error: error.message,
    });
  } finally {
    currentDownloads--;
    processQueue();
  }
};

const processQueue = () => {
  if (currentDownloads >= MAX_CONCURRENT_DOWNLOADS) return;

  const waitingTask = Array.from(downloadQueue.values()).find(
    (task) => task.status === 'waiting'
  );

  if (waitingTask) {
    currentDownloads++;
    processDownload(waitingTask.id);
  }
};

router.post('/add', async (req, res) => {
  try {
    const { id, title, audioUrl, cover, bvid } = req.body;
    const requestUserId = resolveAuthorizedUserId(req, res);

    if (requestUserId === null) {
      return;
    }

    if (!id || !audioUrl) {
      return res.json({
        success: false,
        message: '缺少必要参数',
      });
    }

    const taskId = `${Date.now()}_${id}`;
    const normalizedTitle = cleanTrackTitle(title, '未知标题');

    downloadQueue.set(taskId, {
      id: taskId,
      audioId: id,
      title: normalizedTitle,
      audioUrl,
      cover,
      bvid,
      ownerUserId: requestUserId,
      ownerSessionId: req.omniTuneSessionId || null,
      publicBaseUrl: getRequestBaseUrl(req),
      status: 'waiting',
      normalizeStatus: 'idle',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      createdAt: new Date().toISOString(),
      filename: buildDisplayFilename(normalizedTitle),
    });
    persistDownloadQueue();

    logger.debug(`📥 添加下载任务: ${normalizedTitle}`);

    processQueue();

    res.json({
      success: true,
      taskId,
      message: '已添加到下载队列',
    });
  } catch (error) {
    logger.error('添加下载任务失败:', error);
    res.json({
      success: false,
      message: '添加下载任务失败',
      error: error.message,
    });
  }
});

router.get('/status/:taskId', (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (!task || !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId)) {
    return res.json({
      success: false,
      message: '任务不存在',
    });
  }

  res.json({
    success: true,
    data: normalizeDownloadTask(task, getRequestBaseUrl(req)),
  });
});

router.get('/list', (req, res) => {
  const requestUserId = resolveAuthorizedUserId(req, res);
  if (requestUserId === null) {
    return;
  }
  const tasks = getSessionTasks(req.omniTuneSessionId, requestUserId);
  tasks.forEach((task) => {
    void enqueueDownloadPlaybackWarmup(task, {
      retryFailed: true,
      priority: NORMALIZATION_JOB_PRIORITY.BACKGROUND,
    });
  });
  res.json({
    success: true,
    data: normalizeDownloadTasks(tasks, getRequestBaseUrl(req)),
  });
});

router.delete('/cancel/:taskId', (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (!task || !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId)) {
    return res.json({
      success: false,
      message: '任务不存在',
    });
  }

  if (task.status === 'downloading') {
    updateDownloadStatus(taskId, { status: 'cancelled' });
  } else {
    downloadQueue.delete(taskId);
    persistDownloadQueue();
  }

  res.json({
    success: true,
    message: '已取消下载',
  });
});

router.delete('/clear', (req, res) => {
  const requestUserId = resolveAuthorizedUserId(req, res);
  if (requestUserId === null) {
    return;
  }
  const completedTasks = getSessionTasks(req.omniTuneSessionId, requestUserId).filter(
    (task) => task.status === 'completed' || task.status === 'failed'
  );

  completedTasks.forEach((task) => {
    downloadQueue.delete(task.id);
  });
  persistDownloadQueue();

  res.json({
    success: true,
    message: `已清理 ${completedTasks.length} 个任务`,
  });
});

router.get('/files', (req, res) => {
  try {
    const requestUserId = resolveAuthorizedUserId(req, res);
    if (requestUserId === null) {
      return;
    }
    const fileList = getSessionTasks(req.omniTuneSessionId, requestUserId)
      .filter((task) => task.status === 'completed')
      .map((task) => {
        const filePath = getPlayableTaskPath(task);
        if (!filePath || !fs.existsSync(filePath)) {
          return null;
        }

        const stats = fs.statSync(filePath);
        return {
          name: task.filename || path.basename(filePath),
          size: stats.size,
          createdAt: stats.birthtime,
          path: filePath,
        };
      })
      .filter(Boolean);

    res.json({
      success: true,
      data: fileList,
    });
  } catch (error) {
    res.json({
      success: false,
      message: '获取文件列表失败',
      error: error.message,
    });
  }
});

router.get('/stream/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (
    !task ||
    !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId) ||
    task.status !== 'completed'
  ) {
    res.status(404).json({
      success: false,
      message: '下载文件不存在',
    });
    return;
  }

  const playbackAsset =
    (await enqueueDownloadPlaybackWarmup(task, {
      retryFailed: true,
      priority: NORMALIZATION_JOB_PRIORITY.STREAM,
    })) || (await ensureDownloadPlaybackReady(task, { retryFailed: true }));
  if (!playbackAsset?.filePath || !fs.existsSync(playbackAsset.filePath)) {
    res.status(404).json({
      success: false,
      message: '下载文件不存在',
    });
    return;
  }

  streamAudioFile(req, res, playbackAsset.filePath, {
    contentType: playbackAsset.mimeType,
  });
});

router.post('/prepare/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (
    !task ||
    !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId) ||
    task.status !== 'completed'
  ) {
    return res.status(404).json({
      success: false,
      message: '下载任务不存在',
    });
  }

  const sourcePath = task.sourcePath || task.savePath || '';
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return res.status(404).json({
      success: false,
      message: '源音频文件不存在',
    });
  }

  await enqueueDownloadPlaybackWarmup(task, {
    retryFailed: true,
    log: false,
    priority: NORMALIZATION_JOB_PRIORITY.PREPARE,
  });

  return res.json({
    success: true,
    message: '播放文件准备完成',
    data: normalizeDownloadTask(task, getRequestBaseUrl(req)),
  });
});

router.post('/repair/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (
    !task ||
    !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId) ||
    task.status !== 'completed'
  ) {
    return res.status(404).json({
      success: false,
      message: '下载任务不存在',
    });
  }

  const sourcePath = task.sourcePath || task.savePath || '';
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return res.status(404).json({
      success: false,
      message: '源音频文件不存在',
    });
  }

  await enqueueDownloadPlaybackWarmup(task, {
    force: true,
    retryFailed: true,
    log: true,
    priority: NORMALIZATION_JOB_PRIORITY.REPAIR,
  });

  return res.json({
    success: true,
    message: '已重新生成播放文件',
    data: normalizeDownloadTask(task, getRequestBaseUrl(req)),
  });
});

router.put('/title/:taskId', (req, res) => {
  const { taskId } = req.params;
  const { title } = req.body;

  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (!task || !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId)) {
    return res.json({
      success: false,
      message: '任务不存在',
    });
  }

  if (!title || !title.trim()) {
    return res.json({
      success: false,
      message: '标题不能为空',
    });
  }

  const normalizedTitle = cleanTrackTitle(title.trim(), '未知标题');
  const displayExtension =
    task.playbackPath || task.normalizeStatus === 'completed'
      ? APPLE_PLAYBACK_EXTENSION
      : path.extname(task.sourcePath || task.savePath || '') ||
        APPLE_PLAYBACK_EXTENSION;

  task.title = normalizedTitle;
  task.filename = buildDisplayFilename(normalizedTitle, displayExtension);
  persistDownloadQueue();

  res.json({
    success: true,
    message: '标题更新成功',
    data: normalizeDownloadTask(task, getRequestBaseUrl(req)),
  });
});

router.delete('/delete/:taskId', (req, res) => {
  const { taskId } = req.params;
  const task = downloadQueue.get(taskId);
  const requestUserId = resolveAuthorizedUserId(req, res);

  if (requestUserId === null) {
    return;
  }

  if (!task || !isTaskVisibleToSession(task, req.omniTuneSessionId, requestUserId)) {
    return res.json({
      success: false,
      message: '任务不存在',
    });
  }

  try {
    collectTaskFilePaths(task).forEach(removeFileIfExists);
  } catch (error) {
    logger.error('删除文件失败:', error);
    return res.json({
      success: false,
      message: '删除文件失败: ' + error.message,
    });
  }

  cleanupKaraokeAssets(taskId);
  downloadQueue.delete(taskId);
  persistDownloadQueue();

  res.json({
    success: true,
    message: '删除成功',
  });
});

module.exports = router;
