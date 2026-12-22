const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { resolveAuthorizedUserId } = require('../utils/requestUser');
const { getRequestBaseUrl } = require('../utils/publicBaseUrl');
const logger = require('../utils/logger');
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

const router = express.Router();

const UPLOAD_ROOT = path.join(__dirname, '../uploads/cloud-music');
const TEMP_DIR = path.join(__dirname, '../temp');
const STATE_FILE = path.join(TEMP_DIR, 'cloud-music-state.json');
const cloudTrackStore = new Map();
const NORMALIZATION_RETRY_COOLDOWN_MS = 10 * 60 * 1000;

fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

const createId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : crypto.randomBytes(16).toString('hex');

const sanitizePathSegment = (value = '') => {
  const normalized = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);

  return normalized || 'user';
};

const sanitizeText = (value, fallback = '') => {
  const normalized = String(value || '').trim();
  return normalized || fallback;
};

const getCloudTrackContentKey = (track = {}) => {
  const title = sanitizeText(track.title, 'untitled').toLowerCase();
  const artist = sanitizeText(track.artist, 'unknown').toLowerCase();
  const duration = Math.round(Number(track.duration) || 0);
  return `${title}::${artist}::${duration}`;
};

const getFileExtension = (file) => {
  const originalExt = path.extname(file?.originalname || '').toLowerCase();
  if (originalExt) {
    return originalExt.slice(0, 10);
  }

  const mimeType = String(file?.mimetype || '').toLowerCase();
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return '.mp3';
  if (mimeType.includes('aac')) return '.aac';
  if (mimeType.includes('wav')) return '.wav';
  if (mimeType.includes('flac')) return '.flac';
  if (mimeType.includes('ogg')) return '.ogg';
  if (mimeType.includes('mp4')) return '.mp4';
  if (mimeType.includes('m4a')) return '.m4a';
  return '.bin';
};

const getAbsoluteUploadPath = (relativePath = '') => {
  if (!relativePath) {
    return '';
  }

  return path.resolve(UPLOAD_ROOT, relativePath);
};

const getTrackSourcePath = (track = {}) =>
  getAbsoluteUploadPath(track.sourceRelativePath || track.relativePath || '');

const getTrackPlaybackPath = (track = {}) =>
  getAbsoluteUploadPath(track.playbackRelativePath || '');

const buildCloudSourceRelativePath = (userId, trackId, extension) =>
  path
    .join(sanitizePathSegment(userId), 'source', `${trackId}${extension}`)
    .split(path.sep)
    .join('/');

const buildCloudPlaybackRelativePath = (userId, trackId) =>
  path
    .join(
      sanitizePathSegment(userId),
      'playback',
      `${trackId}${APPLE_PLAYBACK_EXTENSION}`
    )
    .split(path.sep)
    .join('/');

const removeFileIfExists = (relativePath = '') => {
  const filePath = getAbsoluteUploadPath(relativePath);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

const persistCloudTrackStore = () => {
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify(Array.from(cloudTrackStore.values()), null, 2),
    'utf8'
  );
};

const hydrateCloudTrack = (track = {}) => {
  if (!track || typeof track !== 'object') {
    return track;
  }

  const nextTrack = { ...track };
  const sourceRelativePath =
    nextTrack.sourceRelativePath || nextTrack.relativePath || '';
  const playbackRelativePath =
    nextTrack.playbackRelativePath || nextTrack.normalizedRelativePath || '';

  nextTrack.sourceRelativePath = sourceRelativePath;
  nextTrack.playbackRelativePath = playbackRelativePath;

  if (!nextTrack.sourceMimeType) {
    nextTrack.sourceMimeType = normalizeAudioMimeType(
      sourceRelativePath,
      nextTrack.mimeType || ''
    );
  }

  if (!nextTrack.playbackMimeType && playbackRelativePath) {
    nextTrack.playbackMimeType = APPLE_PLAYBACK_MIME;
  }

  const playbackPath = getTrackPlaybackPath(nextTrack);
  const sourcePath = getTrackSourcePath(nextTrack);

  if (!nextTrack.normalizeStatus) {
    nextTrack.normalizeStatus =
      playbackPath && fs.existsSync(playbackPath)
        ? 'completed'
        : sourcePath && fs.existsSync(sourcePath)
          ? 'pending'
          : 'idle';
  }

  if (playbackPath && fs.existsSync(playbackPath)) {
    nextTrack.relativePath = playbackRelativePath;
    nextTrack.mimeType = APPLE_PLAYBACK_MIME;
  } else if (sourcePath && fs.existsSync(sourcePath)) {
    nextTrack.relativePath = sourceRelativePath;
    nextTrack.mimeType = normalizeAudioMimeType(
      sourcePath,
      nextTrack.sourceMimeType || nextTrack.mimeType || ''
    );
  }

  return nextTrack;
};

const loadCloudTrackStore = () => {
  if (!fs.existsSync(STATE_FILE)) {
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (!Array.isArray(parsed)) {
      return;
    }

    parsed.forEach((track) => {
      if (!track?.id) {
        return;
      }

      const hydratedTrack = hydrateCloudTrack(track);
      const sourcePath = getTrackSourcePath(hydratedTrack);
      const playbackPath = getTrackPlaybackPath(hydratedTrack);

      if (
        (sourcePath && fs.existsSync(sourcePath)) ||
        (playbackPath && fs.existsSync(playbackPath))
      ) {
        cloudTrackStore.set(hydratedTrack.id, hydratedTrack);
      }
    });
  } catch (error) {
    logger.error('加载云端音乐数据失败:', error.message);
  }
};

const buildStreamUrl = (req, trackId) =>
  `${getRequestBaseUrl(req)}/api/cloud-music/stream/${encodeURIComponent(trackId)}`;

const normalizeCloudTrack = (track, req) => ({
  ...track,
  isCloud: true,
  cover: track.cover || '',
  artist: track.artist || '云端音乐',
  audioUrl: buildStreamUrl(req, track.id),
  streamUrl: buildStreamUrl(req, track.id),
});

const isTrackVisibleToUser = (track, userId) =>
  Boolean(track && userId && track.ownerUserId === userId);

const getAuthorizedUserId = (req, res) => {
  const userId = resolveAuthorizedUserId(req, res);

  if (userId === null) {
    return null;
  }

  if (!userId) {
    res.status(401).json({ error: '请先登录账号后再使用云端音乐' });
    return null;
  }

  return userId;
};

const requireCloudMusicUser = (req, res, next) => {
  const userId = getAuthorizedUserId(req, res);
  if (!userId) {
    return;
  }

  req.cloudMusicUserId = userId;
  next();
};

const ensureUserSourceDirectory = (userId) => {
  const directory = path.join(UPLOAD_ROOT, sanitizePathSegment(userId), 'source');
  fs.mkdirSync(directory, { recursive: true });
  return directory;
};

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, ensureUserSourceDirectory(req.cloudMusicUserId));
  },
  filename(req, file, cb) {
    const trackId = createId();
    req.cloudMusicTrackId = trackId;
    cb(null, `${trackId}${getFileExtension(file)}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 512 * 1024 * 1024,
  },
  fileFilter(req, file, cb) {
    const mimeType = String(file.mimetype || '').toLowerCase();
    const originalName = String(file.originalname || '').toLowerCase();
    const isSupportedMime =
      mimeType.startsWith('audio/') ||
      mimeType === 'video/mp4' ||
      mimeType === 'audio/mp4';
    const isSupportedExt = /\.(mp3|flac|wav|ogg|m4a|aac|wma|mp4)$/i.test(originalName);

    if (isSupportedMime || isSupportedExt) {
      cb(null, true);
      return;
    }

    cb(new Error('仅支持常见音频文件或 MP4 文件'));
  },
});

loadCloudTrackStore();

const isNormalizationRetryCoolingDown = (track = {}) => {
  if (track.normalizeStatus !== 'failed') {
    return false;
  }

  const retryAnchor =
    track.lastNormalizeAttemptAt ||
    track.normalizeFailedAt ||
    track.normalizedAt ||
    '';
  const retryTime = new Date(retryAnchor).getTime();
  if (!Number.isFinite(retryTime) || retryTime <= 0) {
    return false;
  }

  return Date.now() - retryTime < NORMALIZATION_RETRY_COOLDOWN_MS;
};

const shouldWarmCloudPlayback = (track = {}) => {
  const sourcePath = getTrackSourcePath(track);
  if (!track?.id || !sourcePath || !fs.existsSync(sourcePath)) {
    return false;
  }

  const playbackPath = getTrackPlaybackPath(track);
  if (playbackPath && fs.existsSync(playbackPath)) {
    return false;
  }

  if (isNormalizationRetryCoolingDown(track)) {
    return false;
  }

  return track.normalizeStatus !== 'processing';
};

const ensureCloudTrackPlaybackReady = async (
  track,
  { force = false, retryFailed = false } = {}
) => {
  if (!track) {
    return null;
  }

  const sourcePath = getTrackSourcePath(track);
  const playbackPath =
    getTrackPlaybackPath(track) ||
    getAbsoluteUploadPath(
      buildCloudPlaybackRelativePath(track.ownerUserId, track.id)
    );

  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return null;
  }

  const playbackRelativePath =
    track.playbackRelativePath ||
    buildCloudPlaybackRelativePath(track.ownerUserId, track.id);

  if (!force && playbackPath && fs.existsSync(playbackPath)) {
    Object.assign(track, {
      playbackRelativePath,
      normalizedRelativePath: playbackRelativePath,
      relativePath: playbackRelativePath,
      playbackMimeType: APPLE_PLAYBACK_MIME,
      mimeType: APPLE_PLAYBACK_MIME,
      normalizeStatus: 'completed',
    });
    persistCloudTrackStore();
    return {
      filePath: playbackPath,
      mimeType: APPLE_PLAYBACK_MIME,
      normalized: true,
    };
  }

  if (
    track.normalizeStatus === 'failed' &&
    !force &&
    (!retryFailed || isNormalizationRetryCoolingDown(track))
  ) {
    return {
      filePath: sourcePath,
      mimeType: normalizeAudioMimeType(
        sourcePath,
        track.sourceMimeType || track.mimeType || ''
      ),
      normalized: false,
    };
  }

  Object.assign(track, {
    normalizeStatus: 'processing',
    normalizeError: '',
    lastNormalizeAttemptAt: new Date().toISOString(),
  });
  persistCloudTrackStore();

  try {
    const normalizedResult = await ensureNormalizedPlaybackFile({
      sourcePath,
      targetPath: playbackPath,
      sourceContentType: track.sourceMimeType || track.mimeType || '',
      contextLabel: `cloud:${track.id}`,
    });

    Object.assign(track, {
      playbackRelativePath,
      normalizedRelativePath: playbackRelativePath,
      relativePath: playbackRelativePath,
      playbackMimeType: normalizedResult.mimeType,
      mimeType: normalizedResult.mimeType,
      normalizeStatus: 'completed',
      normalizeMethod: normalizedResult.method,
      normalizedAt: new Date().toISOString(),
      normalizeError: '',
      normalizeFailedAt: '',
    });
    persistCloudTrackStore();

    return {
      filePath: playbackPath,
      mimeType: normalizedResult.mimeType,
      normalized: true,
    };
  } catch (error) {
    logger.error(`云端音频标准化失败 (${track.id}): ${error.message}`);
    Object.assign(track, {
      playbackRelativePath: '',
      normalizedRelativePath: '',
      relativePath: track.sourceRelativePath,
      mimeType: normalizeAudioMimeType(
        sourcePath,
        track.sourceMimeType || track.mimeType || ''
      ),
      normalizeStatus: 'failed',
      normalizeError: error.message,
      normalizeFailedAt: new Date().toISOString(),
    });
    persistCloudTrackStore();

    return {
      filePath: sourcePath,
      mimeType: normalizeAudioMimeType(
        sourcePath,
        track.sourceMimeType || track.mimeType || ''
      ),
      normalized: false,
    };
  }
};

const enqueueCloudPlaybackWarmup = (
  track,
  {
    force = false,
    retryFailed = false,
    log = false,
    priority = NORMALIZATION_JOB_PRIORITY.DEFAULT,
  } = {}
) => {
  if (!track?.id) {
    return Promise.resolve(null);
  }

  if (!force && !shouldWarmCloudPlayback(track)) {
    return Promise.resolve(null);
  }

  return enqueueNormalizationJob(
    `cloud:${track.id}`,
    () =>
      ensureCloudTrackPlaybackReady(track, {
        force,
        retryFailed,
      }),
    { log, priority }
  ).catch((error) => {
    logger.error(`云端标准化后台任务失败 (${track.id}): ${error.message}`);
    return null;
  });
};

Array.from(cloudTrackStore.values()).forEach((track) => {
  void enqueueCloudPlaybackWarmup(track, {
    retryFailed: true,
    priority: NORMALIZATION_JOB_PRIORITY.BACKGROUND,
  });
});

router.get('/list', requireCloudMusicUser, (req, res) => {
  const seenContentKeys = new Set();
  const visibleTracks = Array.from(cloudTrackStore.values())
    .filter((track) => isTrackVisibleToUser(track, req.cloudMusicUserId))
  visibleTracks.forEach((track) => {
    void enqueueCloudPlaybackWarmup(track, {
      retryFailed: true,
      priority: NORMALIZATION_JOB_PRIORITY.BACKGROUND,
    });
  });

  const tracks = visibleTracks
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    )
    .filter((track) => {
      const contentKey = getCloudTrackContentKey(track);
      if (seenContentKeys.has(contentKey)) {
        return false;
      }

      seenContentKeys.add(contentKey);
      return true;
    })
    .map((track) => normalizeCloudTrack(track, req));

  res.json({
    success: true,
    data: tracks,
  });
});

router.post('/upload', requireCloudMusicUser, (req, res) => {
  upload.single('file')(req, res, async (error) => {
    if (error) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? '单个文件不能超过 512MB'
          : error.message || '上传失败';
      res.status(400).json({ error: message });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: '缺少上传文件' });
      return;
    }

    const trackId = req.cloudMusicTrackId || createId();
    const fallbackTitle = path.basename(
      req.file.originalname,
      path.extname(req.file.originalname)
    );
    const sourceRelativePath = path
      .relative(UPLOAD_ROOT, req.file.path)
      .split(path.sep)
      .join('/');

    const track = {
      id: trackId,
      title: sanitizeText(req.body.title, fallbackTitle || '未命名歌曲'),
      artist: sanitizeText(req.body.artist, '云端音乐'),
      cover: sanitizeText(req.body.cover, ''),
      duration: Math.max(Number(req.body.duration) || 0, 0),
      ownerUserId: req.cloudMusicUserId,
      fileName: req.file.originalname,
      storedFileName: req.file.filename,
      sourceMimeType: normalizeAudioMimeType(
        req.file.originalname,
        req.file.mimetype || 'audio/mpeg'
      ),
      mimeType: normalizeAudioMimeType(
        req.file.originalname,
        req.file.mimetype || 'audio/mpeg'
      ),
      fileSize: req.file.size,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceRelativePath,
      relativePath: sourceRelativePath,
      normalizeStatus: 'processing',
    };

    const duplicateTrack = Array.from(cloudTrackStore.values()).find(
      (item) =>
        item.ownerUserId === req.cloudMusicUserId &&
        getCloudTrackContentKey(item) === getCloudTrackContentKey(track)
    );

    if (duplicateTrack) {
      removeFileIfExists(sourceRelativePath);

      res.json({
        success: true,
        skipped: true,
        message: '云端音乐已存在相同内容，已跳过重复上传',
        data: normalizeCloudTrack(duplicateTrack, req),
      });
      return;
    }

    try {
      const playbackRelativePath = buildCloudPlaybackRelativePath(
        req.cloudMusicUserId,
        track.id
      );
      const normalizedResult = await ensureNormalizedPlaybackFile({
        sourcePath: req.file.path,
        targetPath: getAbsoluteUploadPath(playbackRelativePath),
        sourceContentType: track.sourceMimeType,
        contextLabel: `cloud:${track.id}`,
      });

      Object.assign(track, {
        playbackRelativePath,
        normalizedRelativePath: playbackRelativePath,
        relativePath: playbackRelativePath,
        playbackMimeType: normalizedResult.mimeType,
        mimeType: normalizedResult.mimeType,
        normalizeStatus: 'completed',
        normalizeMethod: normalizedResult.method,
        normalizedAt: new Date().toISOString(),
        normalizeError: '',
      });
    } catch (normalizeError) {
      logger.error(`云端上传后标准化失败 (${track.id}): ${normalizeError.message}`);
      Object.assign(track, {
        playbackRelativePath: '',
        normalizedRelativePath: '',
        relativePath: sourceRelativePath,
        mimeType: track.sourceMimeType,
        normalizeStatus: 'failed',
        normalizeError: normalizeError.message,
      });
    }

    cloudTrackStore.set(track.id, track);
    persistCloudTrackStore();

    res.json({
      success: true,
      data: normalizeCloudTrack(track, req),
    });
  });
});

router.delete('/:id', requireCloudMusicUser, (req, res) => {
  const track = cloudTrackStore.get(req.params.id);

  if (!track || !isTrackVisibleToUser(track, req.cloudMusicUserId)) {
    res.status(404).json({ error: '云端音乐不存在' });
    return;
  }

  [
    track.sourceRelativePath,
    track.playbackRelativePath,
    track.relativePath,
  ]
    .filter(Boolean)
    .forEach(removeFileIfExists);

  cloudTrackStore.delete(track.id);
  persistCloudTrackStore();

  res.json({
    success: true,
    message: '云端音乐已删除',
  });
});

router.get('/stream/:id', async (req, res) => {
  const userId = getAuthorizedUserId(req, res);
  if (!userId) {
    return;
  }

  const track = cloudTrackStore.get(req.params.id);

  if (!track || !isTrackVisibleToUser(track, userId)) {
    res.status(404).json({ error: '云端音乐不存在' });
    return;
  }

  const playbackAsset =
    (await enqueueCloudPlaybackWarmup(track, {
      retryFailed: true,
      priority: NORMALIZATION_JOB_PRIORITY.STREAM,
    })) || (await ensureCloudTrackPlaybackReady(track, { retryFailed: true }));
  if (!playbackAsset?.filePath || !fs.existsSync(playbackAsset.filePath)) {
    cloudTrackStore.delete(track.id);
    persistCloudTrackStore();
    res.status(404).json({ error: '文件不存在' });
    return;
  }

  streamAudioFile(req, res, playbackAsset.filePath, {
    contentType: playbackAsset.mimeType,
  });
});

router.post('/prepare/:id', requireCloudMusicUser, async (req, res) => {
  const track = cloudTrackStore.get(req.params.id);

  if (!track || !isTrackVisibleToUser(track, req.cloudMusicUserId)) {
    return res.status(404).json({ error: '云端音乐不存在' });
  }

  const sourcePath = getTrackSourcePath(track);
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return res.status(404).json({ error: '源音频文件不存在' });
  }

  await enqueueCloudPlaybackWarmup(track, {
    retryFailed: true,
    log: false,
    priority: NORMALIZATION_JOB_PRIORITY.PREPARE,
  });

  return res.json({
    success: true,
    message: '播放文件准备完成',
    data: normalizeCloudTrack(track, req),
  });
});

router.post('/repair/:id', requireCloudMusicUser, async (req, res) => {
  const track = cloudTrackStore.get(req.params.id);

  if (!track || !isTrackVisibleToUser(track, req.cloudMusicUserId)) {
    return res.status(404).json({ error: '云端音乐不存在' });
  }

  const sourcePath = getTrackSourcePath(track);
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return res.status(404).json({ error: '源音频文件不存在' });
  }

  await enqueueCloudPlaybackWarmup(track, {
    force: true,
    retryFailed: true,
    log: true,
    priority: NORMALIZATION_JOB_PRIORITY.REPAIR,
  });

  return res.json({
    success: true,
    message: '已重新生成云端播放文件',
    data: normalizeCloudTrack(track, req),
  });
});

module.exports = router;
