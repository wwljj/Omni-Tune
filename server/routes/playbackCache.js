const express = require('express')
const axios = require('axios')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { pipeline } = require('stream/promises')
const logger = require('../utils/logger')
const { resolveAuthorizedUserId } = require('../utils/requestUser')
const { getRequestBaseUrl } = require('../utils/publicBaseUrl')
const {
  loadOrCreateSecret,
  createStreamToken,
  isValidStreamToken,
} = require('../utils/streamToken')
const { normalizeAudioMimeType, streamAudioFile } = require('../utils/audioStream')
const {
  APPLE_PLAYBACK_EXTENSION,
  APPLE_PLAYBACK_MIME,
  ensureNormalizedPlaybackFile,
} = require('../utils/audioNormalize')
const {
  enqueueNormalizationJob,
  NORMALIZATION_JOB_PRIORITY,
} = require('../utils/normalizationQueue')
const { cleanTrackTitle, normalizeText } = require('../utils/text')

const router = express.Router()

const PLAYBACK_CACHE_DIR = path.join(__dirname, '../playback-cache')
const PLAYBACK_CACHE_SOURCE_DIR = path.join(PLAYBACK_CACHE_DIR, '_source')
const PLAYBACK_CACHE_OUTPUT_DIR = path.join(PLAYBACK_CACHE_DIR, '_playback')
const TEMP_DIR = path.join(__dirname, '../temp')
const PLAYBACK_CACHE_STATE_FILE = path.join(TEMP_DIR, 'playback-cache-state.json')
const MAX_PLAYBACK_CACHE_ENTRIES = Math.max(
  50,
  Number(process.env.OMNITUNE_PLAYBACK_CACHE_MAX_ENTRIES) || 500
)
const DEFAULT_PLAYBACK_CACHE_MAX_BYTES = 2 * 1024 * 1024 * 1024
const MAX_PLAYBACK_CACHE_BYTES = Math.max(
  256 * 1024 * 1024,
  Number(process.env.OMNITUNE_PLAYBACK_CACHE_MAX_BYTES) || DEFAULT_PLAYBACK_CACHE_MAX_BYTES
)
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
])

;[PLAYBACK_CACHE_DIR, PLAYBACK_CACHE_SOURCE_DIR, PLAYBACK_CACHE_OUTPUT_DIR, TEMP_DIR].forEach(
  (dirPath) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true })
    }
  }
)

const playbackCache = new Map()

const nowIso = () => new Date().toISOString()

const toSafeString = (value) => (value == null || value === '' ? '' : String(value).trim())

const normalizeSourceUrl = (sourceUrl = '') => {
  const url = toSafeString(sourceUrl)
  if (!url) {
    return ''
  }

  if (url.startsWith('//')) {
    return `https:${url}`
  }

  if (!/^https?:\/\//i.test(url)) {
    return `https://${url}`
  }

  return url
}

const sanitizeCachePrefix = (value = '') =>
  toSafeString(value)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'track'

const createCacheIdentity = (track = {}) =>
  toSafeString(
    track.bvid ||
      track.audioId ||
      track.id ||
      track.audioUrl ||
      `${track.title || ''}::${track.artist || ''}`
  )

const createCacheId = (track = {}) => {
  const identity = createCacheIdentity(track)
  if (!identity) {
    return ''
  }

  const prefix = sanitizeCachePrefix(track.bvid || track.audioId || track.id)
  const hash = crypto.createHash('sha1').update(identity).digest('hex').slice(0, 20)

  return `${prefix}_${hash}`
}

const buildSourcePath = (cacheId, extension = '.m4a') => {
  const normalizedExtension = KNOWN_AUDIO_EXTENSIONS.has(String(extension || '').toLowerCase())
    ? String(extension).toLowerCase()
    : '.m4a'

  return path.join(PLAYBACK_CACHE_SOURCE_DIR, `${cacheId}${normalizedExtension}`)
}

const buildPlaybackPath = (cacheId) =>
  path.join(PLAYBACK_CACHE_OUTPUT_DIR, `${cacheId}${APPLE_PLAYBACK_EXTENSION}`)

const inferAudioExtension = (sourceUrl = '', contentType = '') => {
  const normalizedContentType = String(contentType || '').toLowerCase()

  try {
    const parsed = new URL(sourceUrl)
    const extension = path.extname(parsed.pathname || '').toLowerCase()
    if (KNOWN_AUDIO_EXTENSIONS.has(extension)) {
      return extension
    }
  } catch {}

  if (normalizedContentType.includes('audio/mpeg')) return '.mp3'
  if (normalizedContentType.includes('audio/aac')) return '.aac'
  if (normalizedContentType.includes('audio/wav')) return '.wav'
  if (normalizedContentType.includes('audio/flac')) return '.flac'
  if (normalizedContentType.includes('audio/ogg')) return '.ogg'
  if (normalizedContentType.includes('audio/webm')) return '.webm'
  if (normalizedContentType.includes('audio/mp4')) return '.m4a'
  if (normalizedContentType.includes('video/mp4')) return '.mp4'

  return '.m4a'
}

const removeFileIfExists = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath)
  }
}

const getFileSizeIfExists = (filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return 0
    }

    return fs.statSync(filePath).size || 0
  } catch {
    return 0
  }
}

const getPlaybackCacheRecordBytes = (record = {}) => {
  const paths = new Set([record.sourcePath, record.playbackPath].filter(Boolean))

  return Array.from(paths).reduce((total, filePath) => total + getFileSizeIfExists(filePath), 0)
}

const getPlaybackCacheTotalBytes = () =>
  Array.from(playbackCache.values()).reduce(
    (total, record) => total + getPlaybackCacheRecordBytes(record),
    0
  )

const persistPlaybackCache = () => {
  try {
    fs.writeFileSync(
      PLAYBACK_CACHE_STATE_FILE,
      JSON.stringify(Array.from(playbackCache.values()), null, 2),
      'utf8'
    )
  } catch (error) {
    logger.error(`保存播放缓存状态失败: ${error.message}`)
  }
}

const hydratePlaybackCacheRecord = (record = {}) => {
  if (!record || typeof record !== 'object' || !record.id) {
    return null
  }

  const recordId = record.cacheId || record.id
  const fallbackPlaybackPath = buildPlaybackPath(recordId)
  const recordedSourceExtension = record.sourcePath
    ? path.extname(String(record.sourcePath || '')).toLowerCase()
    : '.m4a'
  const fallbackSourcePath = buildSourcePath(recordId, recordedSourceExtension || '.m4a')
  // 状态文件里可能留着旧服务器/旧系统的绝对路径（如宝塔目录、D:\...），
  // 文件实际仍在当前缓存目录，按 cacheId 重算路径即可复活这些记录。
  const resolvedPlaybackPath =
    record.playbackPath && fs.existsSync(record.playbackPath)
      ? record.playbackPath
      : fallbackPlaybackPath
  const resolvedSourcePath =
    record.sourcePath && fs.existsSync(record.sourcePath) ? record.sourcePath : fallbackSourcePath

  const nextRecord = {
    ...record,
    cacheId: recordId,
    title: normalizeText(record.title, '未知标题'),
    artist: normalizeText(record.artist, '未知作者'),
    cover: toSafeString(record.cover),
    sourcePath: fs.existsSync(resolvedSourcePath) ? resolvedSourcePath : record.sourcePath || '',
    playbackPath: resolvedPlaybackPath,
  }

  if (nextRecord.playbackPath && fs.existsSync(nextRecord.playbackPath)) {
    nextRecord.status = 'completed'
    nextRecord.progress = 100
    nextRecord.playbackMimeType = APPLE_PLAYBACK_MIME
    nextRecord.error = ''
  } else if (nextRecord.sourcePath && fs.existsSync(nextRecord.sourcePath)) {
    nextRecord.status = 'pending'
    nextRecord.progress = Math.max(0, Math.min(Number(nextRecord.progress) || 0, 99))
  } else if (nextRecord.status === 'downloading' || nextRecord.status === 'processing') {
    nextRecord.status = 'failed'
    nextRecord.error = '服务重启后缓存任务已中断，请重试'
  }

  return nextRecord
}

const loadPersistedPlaybackCache = () => {
  if (!fs.existsSync(PLAYBACK_CACHE_STATE_FILE)) {
    return
  }

  try {
    const raw = fs.readFileSync(PLAYBACK_CACHE_STATE_FILE, 'utf8')
    const records = JSON.parse(raw)
    if (!Array.isArray(records)) {
      return
    }

    records.forEach((record) => {
      const hydratedRecord = hydratePlaybackCacheRecord(record)
      if (hydratedRecord?.id) {
        playbackCache.set(hydratedRecord.id, hydratedRecord)
      }
    })
  } catch (error) {
    logger.error(`加载播放缓存状态失败: ${error.message}`)
  }
}

const updatePlaybackCacheRecord = (cacheId, updates = {}) => {
  const current = playbackCache.get(cacheId)
  if (!current) {
    return null
  }

  const nextRecord = {
    ...current,
    ...updates,
    id: cacheId,
    cacheId,
    updatedAt: nowIso(),
  }

  playbackCache.set(cacheId, nextRecord)
  persistPlaybackCache()
  return nextRecord
}

const touchPlaybackCacheRecord = (cacheId) => {
  const current = playbackCache.get(cacheId)
  if (!current) {
    return
  }

  playbackCache.set(cacheId, {
    ...current,
    lastAccessedAt: nowIso(),
  })
}

// 返回相对路径：经开发代理/反向代理访问时，绝对地址里的 Host 可能是 localhost，其它设备无法访问
const STREAM_TOKEN_SECRET =
  process.env.OMNITUNE_STREAM_TOKEN_SECRET ||
  loadOrCreateSecret(path.join(TEMP_DIR, 'playback-cache-stream.key'))

const buildStreamUrl = (cacheId) =>
  `/api/playback-cache/stream/${encodeURIComponent(cacheId)}?token=${createStreamToken(STREAM_TOKEN_SECRET, cacheId)}`

const toPublicPlaybackCacheRecord = (record, req) => {
  if (!record) {
    return null
  }

  const playbackReady =
    record.status === 'completed' && record.playbackPath && fs.existsSync(record.playbackPath)

  return {
    id: record.id,
    cacheId: record.cacheId || record.id,
    audioId: record.audioId || '',
    bvid: record.bvid || '',
    title: record.title || '未知标题',
    artist: record.artist || '未知作者',
    cover: record.cover || '',
    status: playbackReady ? 'completed' : record.status || 'pending',
    progress: playbackReady ? 100 : Math.max(0, Number(record.progress) || 0),
    downloadedBytes: Number(record.downloadedBytes) || 0,
    totalBytes: Number(record.totalBytes) || 0,
    cacheBytes: getPlaybackCacheRecordBytes(record),
    sourceMimeType: record.sourceMimeType || '',
    playbackMimeType: playbackReady
      ? record.playbackMimeType || APPLE_PLAYBACK_MIME
      : record.playbackMimeType || '',
    streamUrl: playbackReady ? buildStreamUrl(record.id) : '',
    createdAt: record.createdAt || '',
    updatedAt: record.updatedAt || '',
    completedAt: record.completedAt || '',
    error: record.error || '',
  }
}

const prunePlaybackCache = () => {
  let totalBytes = getPlaybackCacheTotalBytes()
  if (playbackCache.size <= MAX_PLAYBACK_CACHE_ENTRIES && totalBytes <= MAX_PLAYBACK_CACHE_BYTES) {
    return
  }

  const removableRecords = Array.from(playbackCache.values())
    .filter((record) => record.status !== 'downloading' && record.status !== 'processing')
    .sort((a, b) => {
      const aTime = new Date(a.lastAccessedAt || a.completedAt || a.updatedAt || 0).getTime()
      const bTime = new Date(b.lastAccessedAt || b.completedAt || b.updatedAt || 0).getTime()
      return aTime - bTime
    })

  while (
    (playbackCache.size > MAX_PLAYBACK_CACHE_ENTRIES || totalBytes > MAX_PLAYBACK_CACHE_BYTES) &&
    removableRecords.length > 0
  ) {
    const record = removableRecords.shift()
    if (!record?.id) {
      continue
    }

    const recordBytes = getPlaybackCacheRecordBytes(record)
    removeFileIfExists(record.sourcePath)
    removeFileIfExists(record.playbackPath)
    playbackCache.delete(record.id)
    totalBytes = Math.max(0, totalBytes - recordBytes)
  }

  persistPlaybackCache()
}

const downloadAudioSource = async (record, outputPath, onProgress) => {
  const tempPath = `${outputPath}.${process.pid}.${Date.now()}.download`
  const writer = fs.createWriteStream(tempPath)
  let downloadedBytes = 0

  try {
    const response = await axios({
      method: 'GET',
      url: record.audioUrl,
      responseType: 'stream',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        Referer: 'https://www.bilibili.com/',
      },
      timeout: 45000,
    })

    const totalBytes = parseInt(response.headers['content-length'], 10) || 0

    response.data.on('data', (chunk) => {
      downloadedBytes += chunk.length
      if (onProgress && totalBytes > 0) {
        onProgress((downloadedBytes / totalBytes) * 100, downloadedBytes, totalBytes)
      }
    })

    await pipeline(response.data, writer)

    removeFileIfExists(outputPath)
    fs.renameSync(tempPath, outputPath)

    const redirectedUrl =
      response.request?.res?.responseUrl ||
      response.request?._redirectable?._currentUrl ||
      record.audioUrl

    return {
      size: downloadedBytes,
      contentType: response.headers['content-type'] || '',
      finalUrl: redirectedUrl,
    }
  } catch (error) {
    removeFileIfExists(tempPath)
    removeFileIfExists(outputPath)
    throw error
  }
}

const preparePlaybackCacheRecord = async (cacheId) => {
  const record = playbackCache.get(cacheId)
  if (!record) {
    return null
  }

  const playbackPath = record.playbackPath || buildPlaybackPath(cacheId)
  if (fs.existsSync(playbackPath)) {
    return updatePlaybackCacheRecord(cacheId, {
      status: 'completed',
      progress: 100,
      playbackPath,
      playbackMimeType: APPLE_PLAYBACK_MIME,
      completedAt: record.completedAt || nowIso(),
      error: '',
    })
  }

  if (!record.audioUrl) {
    throw new Error('缺少音频源地址')
  }

  let sourcePath = record.sourcePath || ''
  let sourceMimeType = record.sourceMimeType || ''

  if (!sourcePath || !fs.existsSync(sourcePath)) {
    const initialExtension = inferAudioExtension(record.audioUrl)
    sourcePath = buildSourcePath(cacheId, initialExtension)

    updatePlaybackCacheRecord(cacheId, {
      status: 'downloading',
      progress: 1,
      sourcePath,
      playbackPath,
      error: '',
    })

    const downloadResult = await downloadAudioSource(
      playbackCache.get(cacheId),
      sourcePath,
      (progress, downloadedBytes, totalBytes) => {
        updatePlaybackCacheRecord(cacheId, {
          status: 'downloading',
          progress: Math.max(1, Math.min(progress * 0.75, 75)),
          downloadedBytes,
          totalBytes,
        })
      }
    )

    sourceMimeType = normalizeAudioMimeType(
      downloadResult.finalUrl || sourcePath,
      downloadResult.contentType || ''
    )

    updatePlaybackCacheRecord(cacheId, {
      sourcePath,
      sourceMimeType,
      sourceSize: downloadResult.size,
      downloadedBytes: downloadResult.size,
      status: 'processing',
      progress: 80,
    })
  } else {
    sourceMimeType = normalizeAudioMimeType(sourcePath, sourceMimeType)
    updatePlaybackCacheRecord(cacheId, {
      sourcePath,
      sourceMimeType,
      playbackPath,
      status: 'processing',
      progress: Math.max(80, Number(record.progress) || 80),
      error: '',
    })
  }

  const normalizedResult = await ensureNormalizedPlaybackFile({
    sourcePath,
    targetPath: playbackPath,
    sourceContentType: sourceMimeType,
    contextLabel: `playback-cache:${cacheId}`,
  })

  const completedRecord = updatePlaybackCacheRecord(cacheId, {
    status: 'completed',
    progress: 100,
    playbackPath,
    playbackMimeType: normalizedResult.mimeType || APPLE_PLAYBACK_MIME,
    normalizeMethod: normalizedResult.method,
    playbackSize: normalizedResult.fileSize,
    completedAt: nowIso(),
    error: '',
  })

  prunePlaybackCache()
  return completedRecord
}

const enqueuePlaybackCachePreparation = (
  cacheId,
  { priority = NORMALIZATION_JOB_PRIORITY.PREPARE } = {}
) =>
  enqueueNormalizationJob(`playback-cache:${cacheId}`, () => preparePlaybackCacheRecord(cacheId), {
    log: false,
    priority,
  }).catch((error) => {
    logger.error(`播放缓存准备失败 (${cacheId}): ${error.message}`)
    updatePlaybackCacheRecord(cacheId, {
      status: 'failed',
      error: error.message,
      progress: 0,
    })
    return null
  })

const upsertPlaybackCacheRecord = (track = {}, req) => {
  const cacheId = createCacheId(track)
  const audioUrl = normalizeSourceUrl(track.audioUrl)

  if (!cacheId || !audioUrl) {
    return null
  }

  const existingRecord = playbackCache.get(cacheId)
  const currentTime = nowIso()
  const title = cleanTrackTitle(track.title, '未知标题')
  const nextRecord = {
    ...(existingRecord || {}),
    id: cacheId,
    cacheId,
    audioId: toSafeString(track.audioId || track.id || track.bvid),
    bvid: toSafeString(track.bvid),
    title,
    artist: normalizeText(track.artist || track.author || track.uploader, '未知作者'),
    cover: toSafeString(track.cover || track.pic),
    audioUrl,
    sourcePath: existingRecord?.sourcePath || '',
    sourceMimeType: existingRecord?.sourceMimeType || '',
    playbackPath: existingRecord?.playbackPath || buildPlaybackPath(cacheId),
    playbackMimeType: existingRecord?.playbackMimeType || '',
    status: existingRecord?.status || 'pending',
    progress: existingRecord?.progress || 0,
    publicBaseUrl: getRequestBaseUrl(req),
    createdAt: existingRecord?.createdAt || currentTime,
    updatedAt: currentTime,
    lastAccessedAt: currentTime,
    error: '',
  }

  if (
    nextRecord.status === 'completed' &&
    (!nextRecord.playbackPath || !fs.existsSync(nextRecord.playbackPath))
  ) {
    nextRecord.status = 'pending'
    nextRecord.progress = 0
  }

  if (nextRecord.status === 'failed') {
    nextRecord.status = 'pending'
    nextRecord.progress = 0
  }

  playbackCache.set(cacheId, nextRecord)
  persistPlaybackCache()
  return nextRecord
}

loadPersistedPlaybackCache()

// 启动时先按字节/条数上限裁剪一次，避免历史遗留缓存一直占用磁盘。
prunePlaybackCache()

// 定时 GC：清理超过上限的记录（默认 30 分钟一次，可用环境变量关闭）。
const PLAYBACK_CACHE_GC_INTERVAL_MS =
  Number(process.env.OMNITUNE_PLAYBACK_CACHE_GC_INTERVAL_MS) || 30 * 60 * 1000
if (PLAYBACK_CACHE_GC_INTERVAL_MS > 0) {
  const gcTimer = setInterval(() => {
    try {
      prunePlaybackCache()
    } catch (error) {
      logger.error(`播放缓存定时清理失败: ${error.message}`)
    }
  }, PLAYBACK_CACHE_GC_INTERVAL_MS)
  gcTimer.unref?.()
}

router.post('/prepare', (req, res) => {
  const requestUserId = resolveAuthorizedUserId(req, res)
  if (requestUserId === null) {
    return
  }

  const requestedPriority =
    req.body?.priority === 'background'
      ? NORMALIZATION_JOB_PRIORITY.BACKGROUND
      : NORMALIZATION_JOB_PRIORITY.PREPARE
  const record = upsertPlaybackCacheRecord(req.body || {}, req)
  if (!record) {
    return res.status(400).json({
      success: false,
      message: '缺少播放缓存所需的歌曲信息或音频地址',
    })
  }

  if (record.status !== 'completed' || !fs.existsSync(record.playbackPath)) {
    void enqueuePlaybackCachePreparation(record.id, {
      priority: requestedPriority,
    })
  }

  return res.json({
    success: true,
    message: record.status === 'completed' ? '播放缓存已可用' : '播放缓存准备中',
    data: toPublicPlaybackCacheRecord(playbackCache.get(record.id), req),
  })
})

router.get('/status/:cacheId', (req, res) => {
  const requestUserId = resolveAuthorizedUserId(req, res)
  if (requestUserId === null) {
    return
  }

  const { cacheId } = req.params
  const record = playbackCache.get(cacheId)
  if (!record) {
    return res.status(404).json({
      success: false,
      message: '播放缓存不存在',
    })
  }

  touchPlaybackCacheRecord(cacheId)

  return res.json({
    success: true,
    data: toPublicPlaybackCacheRecord(playbackCache.get(cacheId), req),
  })
})

router.get('/stream/:cacheId', (req, res) => {
  const { cacheId } = req.params
  if (!isValidStreamToken(STREAM_TOKEN_SECRET, cacheId, req.query.token)) {
    return res.status(403).json({
      success: false,
      message: '播放缓存访问令牌无效',
    })
  }
  const record = playbackCache.get(cacheId)
  if (
    !record ||
    record.status !== 'completed' ||
    !record.playbackPath ||
    !fs.existsSync(record.playbackPath)
  ) {
    return res.status(404).json({
      success: false,
      message: '播放缓存文件不存在',
    })
  }

  touchPlaybackCacheRecord(cacheId)

  return streamAudioFile(req, res, record.playbackPath, {
    contentType: record.playbackMimeType || APPLE_PLAYBACK_MIME,
    cacheControl: 'public, max-age=86400, no-transform',
  })
})

const clearPlaybackCache = () => {
  const removedEntries = []
  let freedBytes = 0
  for (const record of playbackCache.values()) {
    freedBytes += getPlaybackCacheRecordBytes(record)
    removeFileIfExists(record.sourcePath)
    removeFileIfExists(record.playbackPath)
    removedEntries.push(record.id)
  }
  playbackCache.clear()
  persistPlaybackCache()
  return { removed: removedEntries.length, freedBytes }
}

router.delete('/', (req, res) => {
  const requestUserId = resolveAuthorizedUserId(req, res, { requireUserId: true })
  if (requestUserId === null) {
    return
  }

  try {
    const result = clearPlaybackCache()
    logger.info(`清空播放缓存: ${result.removed} 条，释放 ${result.freedBytes} 字节`)
    return res.json({ success: true, ...result })
  } catch (error) {
    logger.error('清空播放缓存失败:', error.message)
    return res.status(500).json({ success: false, message: '清空播放缓存失败' })
  }
})

module.exports = router
module.exports.hydratePlaybackCacheRecord = hydratePlaybackCacheRecord
module.exports.prunePlaybackCache = prunePlaybackCache
module.exports.buildPlaybackPath = buildPlaybackPath
module.exports.STREAM_TOKEN_SECRET = STREAM_TOKEN_SECRET
