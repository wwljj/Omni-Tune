import { defineStore } from 'pinia'
import { bilibiliApi } from '../api'
import {
  getCloudMusicStreamUrl,
  getAudioProxyUrl,
  isMobileDevice,
  isIOSDevice,
  normalizeDownloadUrl,
} from '../config/api'
import userDataApi from '../api/userData'
import downloadApi from '../api/download'
import cloudMusicApi from '../api/cloudMusic'
import playbackCacheApi from '../api/playbackCache'
import localMusicService from '../utils/localMusicService'
import {
  cacheAudioInBackground,
  deleteAudioCacheEntry,
  getCachedAudioObjectUrl,
  revokeAudioCacheObjectUrl,
} from '../utils/audioCache'
import { normalizeLyricsLines } from '../utils/lyrics'
import { hasSameTrackIds } from '../utils/trackSort'
import { resolveServerStreamUrl } from '../utils/streamUrl'
import { shouldUseAudioCacheForTrack as shouldUseAudioCacheForTrackInAudio } from '../utils/audioCachePolicy'
import { shouldUseDirectOnlineSource } from '../utils/onlinePlaybackSource'
import {
  hydratePlaybackCacheReadyMap,
  savePlaybackCacheReadyEntries,
} from '../utils/playbackCacheReadyStore'
import { createPlaybackFailureRecord, removeFailedTrackId } from '../utils/playbackFailure'
import {
  PLAYBACK_PROGRESS_STORAGE_KEY,
  clearPlaybackProgress,
  formatResumeTime,
  getResumeTime,
  sanitizeProgressMap,
  setPlaybackProgress,
} from '../utils/playbackProgress'
import { ensurePlaybackAudioSession } from '../utils/playbackAudioSession'
import { readScheduledStorageRaw, scheduleStorageJSONWrite } from '../utils/storageScheduler'
import { hasStoredUserInfo } from '../utils/userInfoStorage'
import { toastSuccess, toastInfo, toastWarning } from '../utils/toast'
import {
  FAVORITES_STORAGE_KEY,
  markCollectionCleared,
  markItemDeleted,
  PLAY_HISTORY_STORAGE_KEY,
  readScopedStorageItem,
  writeScopedStorageItem,
} from '../utils/syncData'

const VOLUME_STORAGE_KEY = 'bili-audio-volume'
const PLAY_MODE_STORAGE_KEY = 'bili-audio-play-mode'
const PLAYBACK_RATE_STORAGE_KEY = 'bili-audio-playback-rate'
const PLAY_QUEUE_STORAGE_KEY = 'bili-audio-play-queue'
const PLAYBACK_PROGRESS_SAVE_INTERVAL_MS = 5000
const MAX_AUTO_ADVANCE_ATTEMPTS = 8
const VALID_PLAY_MODES = new Set(['sequence', 'loop', 'single', 'random'])
const VALID_PLAYBACK_RATES = new Set([0.5, 0.75, 1, 1.25, 1.5, 2])

const AUDIO_URL_CACHE = new Map()
const CACHE_DURATION = 5 * 60 * 1000
const AUDIO_URL_CACHE_MAX_ENTRIES = 48
const DOWNLOAD_TASK_CACHE_DURATION = 30 * 1000
const MOBILE_PROGRESS_UPDATE_INTERVAL_MS = 180
const HIDDEN_PROGRESS_UPDATE_INTERVAL_MS = 500
const MANAGED_PLAYBACK_PREFETCH_WINDOW = 5
const MANAGED_PLAYBACK_PREFETCH_COOLDOWN_MS = 30 * 1000
const MANAGED_PLAYBACK_READY_CACHE_DURATION = 10 * 60 * 1000
const ONLINE_SOURCE_PREFETCH_WINDOW = 6
const IOS_AUTO_ADVANCE_AUDIO_CACHE_WINDOW = 4
const ONLINE_SOURCE_PREFETCH_COOLDOWN_MS = 5 * 60 * 1000
const ONLINE_PLAYBACK_CACHE_PREFETCH_COOLDOWN_MS = 5 * 60 * 1000
const ONLINE_PLAYBACK_CACHE_READY_DURATION = 30 * 60 * 1000
const IOS_PLAYBACK_CACHE_POLL_INTERVAL_MS = 1200
const IOS_PLAYBACK_CACHE_TIMEOUT_MS = 3 * 60 * 1000
const IOS_AUTO_ADVANCE_PLAYBACK_CACHE_TIMEOUT_MS = 45 * 1000
const IOS_AUTO_ADVANCE_CANDIDATE_CACHE_TIMEOUT_MS = 18 * 1000
const ONLINE_PLAYBACK_CACHE_WARMUP_POLL_INTERVAL_MS = 3000
const ONLINE_PLAYBACK_CACHE_WARMUP_TIMEOUT_MS = 90 * 1000
const ONLINE_PLAYBACK_CACHE_AUTO_WARMUP_MIN_SECONDS = 3
const ONLINE_PLAYBACK_CACHE_AUTO_WARMUP_DELAY_MS = 2500
const MEDIA_SESSION_POSITION_UPDATE_INTERVAL_MS = 1000
const PLAYBACK_RECOVERY_THROTTLE_MS = 1200
const PLAYBACK_TRANSITION_GUARD_MS = 1800
const PLAYBACK_ENDED_RECOVERY_GUARD_MS = 2500
const MOBILE_NEAR_END_PREFETCH_REMAINING_SECONDS = 45
const MOBILE_NEAR_END_PREFETCH_MIN_DURATION_SECONDS = 30
const MOBILE_NEAR_END_PREFETCH_COOLDOWN_MS = 20 * 1000
let pendingAutoAdvanceTimer = null
let managedPlaybackPrefetchTimer = null
let pendingAudioCacheTimer = null
let pendingAudioCacheController = null
let pendingOnlinePlaybackCacheWarmupTimer = null
let activeAudioCacheObjectUrl = null
let cachedDownloadTasks = []
let cachedDownloadTasksAt = 0
let pendingDownloadTasksSnapshot = null
let mediaSessionHandlersConfigured = false
let playbackLifecycleHandlersConfigured = false
let playbackLifecycleStore = null
let lastMediaSessionPositionUpdateAt = 0
let lastPlaybackProgressSaveAt = 0
const MANAGED_PLAYBACK_PREPARATION = new Map()
const MANAGED_PLAYBACK_PREFETCH_AT = new Map()
const MANAGED_PLAYBACK_READY = new Map()
const ONLINE_SOURCE_PREFETCH_AT = new Map()
const ONLINE_SOURCE_PREPARATION = new Map()
const ONLINE_PLAYBACK_CACHE_PREFETCH_AT = new Map()
const ONLINE_PLAYBACK_CACHE_READY = new Map()

// 刷新页面后仍能复用已就绪的播放缓存地址，省掉一次 /prepare 往返（370ms 量级）
const hydrateOnlinePlaybackCacheReady = () => {
  try {
    hydratePlaybackCacheReadyMap(ONLINE_PLAYBACK_CACHE_READY, {
      ttlMs: ONLINE_PLAYBACK_CACHE_READY_DURATION,
    })
  } catch {
    // sessionStorage 不可用时忽略
  }
}

const persistOnlinePlaybackCacheReady = () => {
  savePlaybackCacheReadyEntries(ONLINE_PLAYBACK_CACHE_READY, {
    ttlMs: ONLINE_PLAYBACK_CACHE_READY_DURATION,
  })
}

hydrateOnlinePlaybackCacheReady()

const getCachedAudioUrl = (bvid) => {
  const cached = AUDIO_URL_CACHE.get(bvid)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.url
  }
  return null
}

const setCachedAudioUrl = (bvid, url) => {
  if (url) {
    if (AUDIO_URL_CACHE.has(bvid)) {
      AUDIO_URL_CACHE.delete(bvid)
    }

    AUDIO_URL_CACHE.set(bvid, { url, timestamp: Date.now() })

    while (AUDIO_URL_CACHE.size > AUDIO_URL_CACHE_MAX_ENTRIES) {
      const oldestKey = AUDIO_URL_CACHE.keys().next().value
      if (!oldestKey) {
        break
      }

      AUDIO_URL_CACHE.delete(oldestKey)
    }
  }
}

const loadFromStorage = (key, defaultValue) => {
  try {
    const pendingValue = readScheduledStorageRaw(key)
    const data = pendingValue !== undefined ? pendingValue : localStorage.getItem(key)
    return data ? JSON.parse(data) : defaultValue
  } catch {
    return defaultValue
  }
}

const loadScopedFromStorage = (key, defaultValue) => {
  const value = readScopedStorageItem(key, defaultValue)
  return value ?? defaultValue
}

const normalizePlayMode = (mode) => (VALID_PLAY_MODES.has(mode) ? mode : 'sequence')

const normalizePlaybackRate = (rate) => {
  const parsedRate = Number(rate)
  return VALID_PLAYBACK_RATES.has(parsedRate) ? parsedRate : 1
}

const clearCachedDownloadTasks = () => {
  cachedDownloadTasks = []
  cachedDownloadTasksAt = 0
}

const saveScopedToStorage = (key, value) => {
  writeScopedStorageItem(key, value)
}

const saveToStorage = (key, value) => {
  try {
    scheduleStorageJSONWrite(key, value)
  } catch (e) {}
}

const clearPendingAutoAdvanceTimer = () => {
  if (pendingAutoAdvanceTimer) {
    clearTimeout(pendingAutoAdvanceTimer)
    pendingAutoAdvanceTimer = null
  }
}

const getAudioCacheBackgroundDelay = () => (isMobileDevice() ? 3000 : 6000)

const clearPendingAudioCacheJob = () => {
  if (pendingAudioCacheTimer) {
    clearTimeout(pendingAudioCacheTimer)
    pendingAudioCacheTimer = null
  }

  if (pendingAudioCacheController) {
    pendingAudioCacheController.abort()
    pendingAudioCacheController = null
  }
}

const clearPendingOnlinePlaybackCacheWarmup = () => {
  if (pendingOnlinePlaybackCacheWarmupTimer) {
    clearTimeout(pendingOnlinePlaybackCacheWarmupTimer)
    pendingOnlinePlaybackCacheWarmupTimer = null
  }
}

const revokeActiveAudioCacheObjectUrl = () => {
  if (!activeAudioCacheObjectUrl) {
    return
  }

  revokeAudioCacheObjectUrl(activeAudioCacheObjectUrl)
  activeAudioCacheObjectUrl = null
}

// iOS Safari 对 IndexedDB 里取出的 Blob 生成的对象 URL 调用 play() 会抛
// NotSupportedError（真机诊断日志可见），因此 iOS 上不拿缓存当播放源、也不写缓存。
const shouldUseAudioCacheForTrack = (audio = {}, { sourceUrlOverride = null } = {}) =>
  shouldUseAudioCacheForTrackInAudio(audio, { sourceUrlOverride, isIOS: isIOSDevice() })

const scheduleAudioCacheWrite = ({ audio, sourceUrl, sessionId, getSessionId }) => {
  if (!shouldUseAudioCacheForTrack(audio) || !sourceUrl) {
    return
  }

  clearPendingAudioCacheJob()
  pendingAudioCacheTimer = setTimeout(() => {
    pendingAudioCacheTimer = null

    if (typeof getSessionId === 'function' && sessionId !== getSessionId()) {
      return
    }

    const cacheController = new AbortController()
    pendingAudioCacheController = cacheController
    cacheAudioInBackground(audio, sourceUrl, {
      signal: cacheController.signal,
    })
      .catch(() => {})
      .finally(() => {
        if (pendingAudioCacheController === cacheController) {
          pendingAudioCacheController = null
        }
      })
  }, getAudioCacheBackgroundDelay())
}

const getNormalizedTrackToken = (value) => {
  if (value == null || value === '') {
    return ''
  }

  return String(value)
}

const isManagedPlaybackReadyTrack = (audio = {}) => {
  if (!audio || audio.isLocal) {
    return false
  }

  if (audio.isDownloaded) {
    return audio.normalizeStatus === 'completed' && !!(audio.downloadUrl || audio.audioUrl)
  }

  if (audio.isCloud) {
    return (
      audio.normalizeStatus === 'completed' &&
      !!(audio.audioUrl || audio.streamUrl || audio.cloudTrackId || audio.id)
    )
  }

  return false
}

const pruneManagedPlaybackReadyCache = () => {
  while (MANAGED_PLAYBACK_READY.size > 128) {
    const oldestKey = MANAGED_PLAYBACK_READY.keys().next().value
    if (!oldestKey) {
      break
    }

    MANAGED_PLAYBACK_READY.delete(oldestKey)
  }
}

const getOnlineTrackLookupId = (audio = {}) => {
  if (!audio || audio.isLocal || audio.isDownloaded || audio.isCloud) {
    return ''
  }

  return getNormalizedTrackToken(audio?.bvid || audio?.id || audio?.audioId)
}

const isPlayableDownloadTask = (task = {}) => task?.status === 'completed' && !!task?.downloadUrl

const findMatchingDownloadTask = (audio, tasks = []) => {
  const trackId = getNormalizedTrackToken(audio?.id)
  const downloadTaskId = getNormalizedTrackToken(audio?.downloadTaskId)
  const audioId = getNormalizedTrackToken(audio?.audioId)
  const bvid = getNormalizedTrackToken(audio?.bvid)
  const filename = getNormalizedTrackToken(audio?.filename)

  return tasks.find((task) => {
    const taskId = getNormalizedTrackToken(task?.id)
    const taskAudioId = getNormalizedTrackToken(task?.audioId)
    const taskBvid = getNormalizedTrackToken(task?.bvid)
    const taskFilename = getNormalizedTrackToken(task?.filename)

    return (
      (downloadTaskId && taskId === downloadTaskId) ||
      (audioId && taskAudioId === audioId) ||
      (taskAudioId && trackId === `downloaded_${taskAudioId}`) ||
      (bvid && taskBvid === bvid) ||
      (filename && taskFilename === filename)
    )
  })
}

const normalizeDownloadedTrackSource = (audio = {}, task = null) => {
  const nextFilename = task?.filename || audio?.filename || ''
  const nextDownloadUrl = normalizeDownloadUrl(
    task?.downloadUrl || audio?.downloadUrl || audio?.audioUrl,
    nextFilename
  )

  const normalizedTrack = {
    ...audio,
    ...(task || {}),
    id:
      audio?.id ||
      (task?.audioId ? `downloaded_${task.audioId}` : getNormalizedTrackToken(task?.id)),
    isDownloaded: true,
    downloadTaskId: task?.id ?? audio?.downloadTaskId,
    audioId: task?.audioId ?? audio?.audioId,
    bvid: task?.bvid ?? audio?.bvid,
    cid: task?.cid ?? audio?.cid,
    filename: nextFilename,
    downloadUrl: nextDownloadUrl,
    audioUrl: nextDownloadUrl || task?.audioUrl || audio?.audioUrl,
  }

  rememberManagedPlaybackReady(normalizedTrack)
  return normalizedTrack
}

const resolveDownloadedTrackFromTasks = (audio = {}, tasks = []) => {
  if (!audio || audio.isLocal || audio.isCloud) {
    return null
  }

  const playableTasks = Array.isArray(tasks) ? tasks.filter(isPlayableDownloadTask) : []
  const matchedTask = findMatchingDownloadTask(audio, playableTasks)

  return matchedTask ? normalizeDownloadedTrackSource(audio, matchedTask) : null
}

const promoteTrackWithDownloadedSource = (audio = {}, tasks = cachedDownloadTasks) => {
  if (!audio) {
    return null
  }

  const normalizedTrack = {
    ...audio,
    id: String(audio.id ?? audio.audioId ?? audio.bvid ?? ''),
  }

  if (!normalizedTrack.id) {
    return null
  }

  if (normalizedTrack.isLocal || normalizedTrack.isCloud) {
    return normalizedTrack
  }

  return resolveDownloadedTrackFromTasks(normalizedTrack, tasks) || normalizedTrack
}

const normalizeCloudTrackSource = (audio = {}, track = null) => {
  const nextCloudTrackId =
    track?.cloudTrackId || audio?.cloudTrackId || track?.id || audio?.id || ''
  const nextAudioUrl =
    getCloudMusicStreamUrl(nextCloudTrackId) ||
    track?.streamUrl ||
    track?.audioUrl ||
    audio?.streamUrl ||
    audio?.audioUrl ||
    ''

  const normalizedTrack = {
    ...audio,
    ...(track || {}),
    id: audio?.id || track?.id || nextCloudTrackId,
    isCloud: true,
    cloudTrackId: nextCloudTrackId,
    audioUrl: nextAudioUrl,
    streamUrl: track?.streamUrl || nextAudioUrl,
  }

  rememberManagedPlaybackReady(normalizedTrack)
  return normalizedTrack
}

const getManagedPlaybackPreparationKey = (audio = {}) => {
  if (audio?.isDownloaded) {
    return `download:${getNormalizedTrackToken(
      audio?.downloadTaskId || audio?.audioId || audio?.id
    )}`
  }

  if (audio?.isCloud) {
    return `cloud:${getNormalizedTrackToken(audio?.cloudTrackId || audio?.id)}`
  }

  return ''
}

const rememberManagedPlaybackReady = (audio = {}) => {
  if (!isManagedPlaybackReadyTrack(audio)) {
    return
  }

  const key = getManagedPlaybackPreparationKey(audio)
  if (!key) {
    return
  }

  MANAGED_PLAYBACK_READY.set(key, {
    timestamp: Date.now(),
    audio: { ...audio },
  })
  pruneManagedPlaybackReadyCache()
}

const getManagedPlaybackReady = (audio = {}) => {
  const key = getManagedPlaybackPreparationKey(audio)
  if (!key) {
    return null
  }

  const cachedEntry = MANAGED_PLAYBACK_READY.get(key)
  if (!cachedEntry) {
    return null
  }

  if (Date.now() - cachedEntry.timestamp > MANAGED_PLAYBACK_READY_CACHE_DURATION) {
    MANAGED_PLAYBACK_READY.delete(key)
    return null
  }

  return cachedEntry.audio ? { ...cachedEntry.audio } : null
}

const clearManagedPlaybackReady = (audio = {}) => {
  const key = getManagedPlaybackPreparationKey(audio)
  if (!key) {
    return
  }

  MANAGED_PLAYBACK_READY.delete(key)
}

const runOnlineSourcePreparation = (key, runner) => {
  if (!key) {
    return runner()
  }

  if (ONLINE_SOURCE_PREPARATION.has(key)) {
    return ONLINE_SOURCE_PREPARATION.get(key)
  }

  const pendingPromise = Promise.resolve()
    .then(() => runner())
    .finally(() => {
      if (ONLINE_SOURCE_PREPARATION.get(key) === pendingPromise) {
        ONLINE_SOURCE_PREPARATION.delete(key)
      }
    })

  ONLINE_SOURCE_PREPARATION.set(key, pendingPromise)
  return pendingPromise
}

const shouldPrefetchOnlineSource = (key) => {
  if (!key) {
    return false
  }

  const lastPreparedAt = ONLINE_SOURCE_PREFETCH_AT.get(key) || 0
  return Date.now() - lastPreparedAt >= ONLINE_SOURCE_PREFETCH_COOLDOWN_MS
}

const markOnlineSourcePrefetched = (key) => {
  if (!key) {
    return
  }

  ONLINE_SOURCE_PREFETCH_AT.set(key, Date.now())

  while (ONLINE_SOURCE_PREFETCH_AT.size > 128) {
    const oldestKey = ONLINE_SOURCE_PREFETCH_AT.keys().next().value
    if (!oldestKey) {
      break
    }

    ONLINE_SOURCE_PREFETCH_AT.delete(oldestKey)
  }
}

const clearOnlineSourcePrefetched = (audio = {}) => {
  const key = getOnlineTrackLookupId(audio)
  if (!key) {
    return
  }

  ONLINE_SOURCE_PREFETCH_AT.delete(key)
}

const rememberOnlinePlaybackCacheReady = (audio = {}, record = {}) => {
  const key = getOnlineTrackLookupId(audio)
  const streamUrl = resolveServerStreamUrl(record?.streamUrl || '')
  if (!key || !streamUrl) {
    return
  }

  ONLINE_PLAYBACK_CACHE_READY.set(key, {
    timestamp: Date.now(),
    record: { ...record, streamUrl },
  })

  while (ONLINE_PLAYBACK_CACHE_READY.size > 128) {
    const oldestKey = ONLINE_PLAYBACK_CACHE_READY.keys().next().value
    if (!oldestKey) {
      break
    }

    ONLINE_PLAYBACK_CACHE_READY.delete(oldestKey)
  }

  persistOnlinePlaybackCacheReady()
}

const getOnlinePlaybackCacheReady = (audio = {}) => {
  const key = getOnlineTrackLookupId(audio)
  if (!key) {
    return null
  }

  const cachedEntry = ONLINE_PLAYBACK_CACHE_READY.get(key)
  if (!cachedEntry) {
    return null
  }

  if (Date.now() - cachedEntry.timestamp > ONLINE_PLAYBACK_CACHE_READY_DURATION) {
    ONLINE_PLAYBACK_CACHE_READY.delete(key)
    persistOnlinePlaybackCacheReady()
    return null
  }

  return cachedEntry.record ? { ...cachedEntry.record } : null
}

const clearOnlinePlaybackCacheReady = (audio = {}) => {
  const key = getOnlineTrackLookupId(audio)
  if (!key) {
    return
  }

  ONLINE_PLAYBACK_CACHE_READY.delete(key)
  persistOnlinePlaybackCacheReady()
}

const shouldPrefetchOnlinePlaybackCache = (key) => {
  if (!key) {
    return false
  }

  const lastPreparedAt = ONLINE_PLAYBACK_CACHE_PREFETCH_AT.get(key) || 0
  return Date.now() - lastPreparedAt >= ONLINE_PLAYBACK_CACHE_PREFETCH_COOLDOWN_MS
}

const markOnlinePlaybackCachePrefetched = (key) => {
  if (!key) {
    return
  }

  ONLINE_PLAYBACK_CACHE_PREFETCH_AT.set(key, Date.now())

  while (ONLINE_PLAYBACK_CACHE_PREFETCH_AT.size > 128) {
    const oldestKey = ONLINE_PLAYBACK_CACHE_PREFETCH_AT.keys().next().value
    if (!oldestKey) {
      break
    }

    ONLINE_PLAYBACK_CACHE_PREFETCH_AT.delete(oldestKey)
  }
}

const waitForPlaybackCachePoll = () =>
  new Promise((resolve) => {
    setTimeout(resolve, IOS_PLAYBACK_CACHE_POLL_INTERVAL_MS)
  })

const waitForOnlinePlaybackCacheWarmupPoll = () =>
  new Promise((resolve) => {
    setTimeout(resolve, ONLINE_PLAYBACK_CACHE_WARMUP_POLL_INTERVAL_MS)
  })

const isDocumentHidden = () =>
  typeof document !== 'undefined' && document.visibilityState === 'hidden'

const isOnlineTrack = (audio = {}) =>
  Boolean(audio && !audio.isLocal && !audio.isDownloaded && !audio.isCloud)

const shouldUseMobilePlaybackOptimizations = () => isMobileDevice() || isIOSDevice()

const isRemotePlaybackCacheSourceUrl = (audioUrl = '') => {
  const url = String(audioUrl || '').trim()
  return /^https?:\/\//i.test(url) || url.startsWith('//')
}

const shouldUsePlaybackCacheWarmup = (audio = {}, audioUrl = '') =>
  Boolean(
    (isMobileDevice() || isIOSDevice()) &&
    isRemotePlaybackCacheSourceUrl(audioUrl) &&
    isOnlineTrack(audio) &&
    !audio._skipPlaybackCache &&
    !audio._playbackCacheRetried &&
    !audio._playedFromPlaybackCache
  )

const isTrackPreparedForIOSAutoAdvance = (audio = {}) => {
  if (!isIOSDevice() || !audio || !isOnlineTrack(audio)) {
    return true
  }

  return Boolean(audio.playbackCacheUrl || getOnlinePlaybackCacheReady(audio)?.streamUrl)
}

const buildPlaybackCachePayload = (audio = {}, audioUrl = '') => ({
  id: audio.id,
  audioId: audio.audioId || audio.bvid || audio.id,
  bvid: audio.bvid,
  title: audio.title,
  artist: audio.artist || audio.author || audio.uploader,
  cover: audio.cover || audio.pic,
  audioUrl,
})

const isMediaSessionSupported = () =>
  typeof navigator !== 'undefined' && 'mediaSession' in navigator

const updateMediaSessionPlaybackState = (store) => {
  if (!isMediaSessionSupported()) {
    return
  }

  try {
    navigator.mediaSession.playbackState = store.isPlaying ? 'playing' : 'paused'
  } catch {}
}

const updateMediaSessionPositionState = (store, { force = false } = {}) => {
  if (!isMediaSessionSupported() || typeof navigator.mediaSession.setPositionState !== 'function') {
    return
  }

  const duration = Number(store.duration || store.audioElement?.duration || 0)
  const position = Number(store.currentTime || store.audioElement?.currentTime || 0)
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) {
    return
  }

  const now = Date.now()
  if (
    !force &&
    now - lastMediaSessionPositionUpdateAt < MEDIA_SESSION_POSITION_UPDATE_INTERVAL_MS
  ) {
    return
  }

  lastMediaSessionPositionUpdateAt = now

  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: normalizePlaybackRate(store.playbackRate || store.audioElement?.playbackRate),
      position: Math.max(0, Math.min(position, duration)),
    })
  } catch {}
}

const updateMediaSessionMetadata = (store) => {
  if (!isMediaSessionSupported() || typeof MediaMetadata === 'undefined' || !store.currentAudio) {
    return
  }

  const currentAudio = store.currentAudio
  const artwork = currentAudio.cover
    ? [
        {
          src: currentAudio.cover,
          sizes: '512x512',
          type: 'image/jpeg',
        },
      ]
    : []

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentAudio.title || '未知标题',
      artist: currentAudio.artist || currentAudio.author || '未知作者',
      album: currentAudio.album || 'Omni Tune',
      artwork,
    })
  } catch {}
}

const configureMediaSessionHandlers = (store) => {
  if (
    mediaSessionHandlersConfigured ||
    !isMediaSessionSupported() ||
    typeof navigator.mediaSession.setActionHandler !== 'function'
  ) {
    return
  }

  const setHandler = (name, handler) => {
    try {
      navigator.mediaSession.setActionHandler(name, handler)
    } catch {}
  }

  setHandler('play', () => store.resumeAudio())
  setHandler('pause', () => store.pauseAudio())
  setHandler('previoustrack', () => {
    void store.playPrevious()
  })
  setHandler('nexttrack', () => {
    void store.playNext()
  })
  setHandler('seekto', (details) => {
    if (details && Number.isFinite(details.seekTime)) {
      store.updateCurrentTime(details.seekTime)
      updateMediaSessionPositionState(store, { force: true })
    }
  })
  const seekBy = (offsetSeconds) => {
    const element = store.audioElement
    if (!element) {
      return
    }
    const duration = Number.isFinite(element.duration) ? element.duration : 0
    const current = Number(element.currentTime) || 0
    const next = Math.min(
      Math.max(current + offsetSeconds, 0),
      duration > 0 ? Math.max(duration - 0.05, 0) : current + offsetSeconds
    )
    store.updateCurrentTime(next)
    updateMediaSessionPositionState(store, { force: true })
  }
  setHandler('seekforward', (details) => {
    seekBy(details && Number.isFinite(details.seekOffset) ? details.seekOffset : 10)
  })
  setHandler('seekbackward', (details) => {
    seekBy(-(details && Number.isFinite(details.seekOffset) ? details.seekOffset : 5))
  })

  mediaSessionHandlersConfigured = true
}

const configurePlaybackLifecycleHandlers = (store) => {
  playbackLifecycleStore = store

  if (playbackLifecycleHandlersConfigured || typeof window === 'undefined') {
    return
  }

  const recover = (force = false) => {
    playbackLifecycleStore?.recoverInterruptedPlayback?.({ force })
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        playbackLifecycleStore?.ensureBackgroundResumeOnReturn?.()
        recover(true)
      }
    })
  }

  window.addEventListener('pageshow', () => {
    recover(true)
  })
  window.addEventListener('focus', () => {
    recover(true)
  })
  playbackLifecycleHandlersConfigured = true
}

const runManagedPlaybackPreparation = (key, runner) => {
  if (!key) {
    return runner()
  }

  if (MANAGED_PLAYBACK_PREPARATION.has(key)) {
    return MANAGED_PLAYBACK_PREPARATION.get(key)
  }

  const pendingPromise = Promise.resolve()
    .then(() => runner())
    .finally(() => {
      if (MANAGED_PLAYBACK_PREPARATION.get(key) === pendingPromise) {
        MANAGED_PLAYBACK_PREPARATION.delete(key)
      }
    })

  MANAGED_PLAYBACK_PREPARATION.set(key, pendingPromise)
  return pendingPromise
}

const shouldPrefetchManagedPlayback = (key) => {
  if (!key) {
    return false
  }

  const lastPreparedAt = MANAGED_PLAYBACK_PREFETCH_AT.get(key) || 0
  return Date.now() - lastPreparedAt >= MANAGED_PLAYBACK_PREFETCH_COOLDOWN_MS
}

const markManagedPlaybackPrefetched = (key) => {
  if (!key) {
    return
  }

  MANAGED_PLAYBACK_PREFETCH_AT.set(key, Date.now())

  if (MANAGED_PLAYBACK_PREFETCH_AT.size <= 128) {
    return
  }

  const oldestKey = MANAGED_PLAYBACK_PREFETCH_AT.keys().next().value
  if (oldestKey) {
    MANAGED_PLAYBACK_PREFETCH_AT.delete(oldestKey)
  }
}

const loadDownloadTasksSnapshot = async ({ force = false } = {}) => {
  if (
    !force &&
    cachedDownloadTasks.length > 0 &&
    Date.now() - cachedDownloadTasksAt < DOWNLOAD_TASK_CACHE_DURATION
  ) {
    return cachedDownloadTasks
  }

  if (!force && pendingDownloadTasksSnapshot) {
    return pendingDownloadTasksSnapshot
  }

  pendingDownloadTasksSnapshot = downloadApi
    .getDownloadList()
    .then((result) => {
      const tasks = Array.isArray(result?.data) ? result.data : []
      cachedDownloadTasks = tasks
      cachedDownloadTasksAt = Date.now()
      tasks.forEach((task) => {
        if (isPlayableDownloadTask(task)) {
          rememberManagedPlaybackReady(normalizeDownloadedTrackSource({}, task))
        }
      })
      return tasks
    })
    .finally(() => {
      pendingDownloadTasksSnapshot = null
    })

  return pendingDownloadTasksSnapshot
}

const promoteTracksWithDownloadedSources = (tracks = [], tasks = cachedDownloadTasks) => {
  if (!Array.isArray(tracks)) {
    return []
  }

  return tracks.map((track) => promoteTrackWithDownloadedSource(track, tasks)).filter(Boolean)
}

const resetNativeAudioElement = (audioElement) => {
  if (!audioElement) {
    return
  }

  audioElement.__omniTuneResetting = true
  try {
    audioElement.pause()
    audioElement.removeAttribute('src')
    audioElement.load()
  } catch {}

  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      audioElement.__omniTuneResetting = false
    }, 0)
  } else {
    audioElement.__omniTuneResetting = false
  }
}

const disposeNativeAudioElement = (audioElement) => {
  if (!audioElement) {
    return
  }

  audioElement.__omniTuneDisposed = true
  resetNativeAudioElement(audioElement)
}

const applyPlaybackRateToElement = (audioElement, rate) => {
  if (!audioElement) {
    return
  }
  const nextRate = normalizePlaybackRate(rate)
  try {
    // 显式保持音高，并同时写 defaultPlaybackRate，避免 iOS 重建元素/恢复播放后退回 1x
    audioElement.preservesPitch = true
    if ('webkitPreservesPitch' in audioElement) {
      audioElement.webkitPreservesPitch = true
    }
    audioElement.defaultPlaybackRate = nextRate
    audioElement.playbackRate = nextRate
  } catch {}
}

const createAudioElement = (store) => {
  const audioElement = new Audio()
  audioElement.__omniTuneDisposed = false
  audioElement.preload = 'auto'
  audioElement.playsInline = true
  audioElement.defaultMuted = false
  audioElement.muted = false
  audioElement.volume = store.volume
  applyPlaybackRateToElement(audioElement, store.playbackRate)
  const shouldThrottleProgressUpdates = typeof window !== 'undefined' && isMobileDevice()
  let lastProgressUpdateAt = 0
  const getProgressUpdateInterval = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return HIDDEN_PROGRESS_UPDATE_INTERVAL_MS
    }

    return shouldThrottleProgressUpdates ? MOBILE_PROGRESS_UPDATE_INTERVAL_MS : 0
  }
  const syncStoreCurrentTime = ({ force = false } = {}) => {
    if (store.audioElement !== audioElement) {
      return
    }

    const now = Date.now()
    const interval = getProgressUpdateInterval()
    if (
      !force &&
      interval > 0 &&
      now - lastProgressUpdateAt < interval &&
      Math.abs(audioElement.currentTime - store.currentTime) < 0.3
    ) {
      return
    }

    lastProgressUpdateAt = now
    store.currentTime = audioElement.currentTime
    updateMediaSessionPositionState(store)
    store.maybePrepareUpcomingPlayback({ source: 'timeupdate' })
    store.recordPlaybackProgress()
  }

  if (isIOSDevice()) {
    audioElement.setAttribute('playsinline', 'true')
    audioElement.setAttribute('webkit-playsinline', 'true')
    audioElement.setAttribute('x5-playsinline', 'true')
    audioElement.setAttribute('x5-video-player-type', 'h5')
  }

  audioElement.addEventListener('timeupdate', () => {
    syncStoreCurrentTime()
  })

  audioElement.addEventListener('loadedmetadata', () => {
    if (store.audioElement !== audioElement) {
      return
    }

    store.duration = audioElement.duration
    syncStoreCurrentTime({ force: true })
    updateMediaSessionPositionState(store, { force: true })
    store.scheduleManagedPlaybackPrefetch(store.currentAudio)
  })

  audioElement.addEventListener('playing', () => {
    if (store.audioElement !== audioElement) {
      return
    }

    audioElement.defaultMuted = false
    audioElement.muted = false
    if (Math.abs(audioElement.playbackRate - store.playbackRate) > 0.001) {
      applyPlaybackRateToElement(audioElement, store.playbackRate)
    }
    store.isPlaying = true
    store.playbackIntent = 'playing'
    store.pendingBackgroundResume = false
    store.resetPlaybackFailureState()
    syncStoreCurrentTime({ force: true })
    store.maybePrepareUpcomingPlayback({ source: 'playing' })
    updateMediaSessionPlaybackState(store)
    updateMediaSessionPositionState(store, { force: true })
  })

  audioElement.addEventListener('pause', () => {
    if (
      store.audioElement !== audioElement ||
      audioElement.__omniTuneDisposed ||
      audioElement.__omniTuneResetting
    ) {
      return
    }

    store.isPlaying = false
    if (
      store.wantsPlayback() &&
      !audioElement.ended &&
      !store.isPlaybackTransitionActive() &&
      isDocumentHidden()
    ) {
      store.pendingBackgroundResume = true
    }
    syncStoreCurrentTime({ force: true })
    store.recordPlaybackProgress({ force: true })
    updateMediaSessionPlaybackState(store)
  })

  audioElement.addEventListener('seeking', () => {
    syncStoreCurrentTime({ force: true })
    store.recordPlaybackProgress({ force: true })
    updateMediaSessionPositionState(store, { force: true })
  })

  audioElement.addEventListener('seeked', () => {
    syncStoreCurrentTime({ force: true })
    store.recordPlaybackProgress({ force: true })
    updateMediaSessionPositionState(store, { force: true })
  })

  audioElement.addEventListener('ended', () => {
    if (store.audioElement !== audioElement) {
      return
    }

    store.isPlaying = false
    store.pendingBackgroundResume = false
    store.lastEndedTrackId = store.currentAudio?.id ?? null
    store.lastEndedTime =
      audioElement.duration || audioElement.currentTime || store.currentTime || 0
    store.endedEventNonce += 1
    store.markPlaybackTransition('ended')
    store.clearTrackProgress(store.currentAudio?.id)
    store.currentTime = 0

    if (store.suppressEndedAutoAdvance) {
      return
    }

    if (
      store.sleepStopAfterTrackId &&
      String(store.sleepStopAfterTrackId) === String(store.currentAudio?.id)
    ) {
      store.sleepStopAfterTrackId = null
      store.pendingBackgroundResume = false
      return
    }

    updateMediaSessionPlaybackState(store)
    void store.playNext({ fromNativeEnded: true })
  })

  audioElement.addEventListener('error', (e) => {
    if (audioElement.__omniTuneDisposed || store.audioElement !== audioElement) {
      return
    }

    store.handlePlaybackFailure(store.currentAudio ? { ...store.currentAudio } : null, {
      errorCode: e.target.error?.code,
      reason: 'audio-error',
      delay: 1200,
    })
  })

  return audioElement
}

const normalizePlaybackContext = (tracks = [], tasks = cachedDownloadTasks) => {
  if (!Array.isArray(tracks)) {
    return []
  }

  return tracks
    .filter(Boolean)
    .map((track) => promoteTrackWithDownloadedSource(track, tasks))
    .filter((track) => track?.id)
}

// 播放队列持久化：只保存轻量字段，避免把 blob url / 内部缓存地址写进 localStorage
const QUEUE_PERSIST_FIELDS = [
  'id',
  'title',
  'artist',
  'cover',
  'bvid',
  'duration',
  'isLocal',
  'isDownloaded',
  'isCloud',
  'downloadUrl',
  'streamUrl',
  'localId',
  'cloudPath',
  'source',
  'sourceUrl',
  'provider',
]
const persistQueueTrack = (track) => {
  const plain = {}
  for (const key of QUEUE_PERSIST_FIELDS) {
    const value = track?.[key]
    if (value === undefined || value === null || value === '') continue
    if (typeof value === 'string' && /^(blob:|data:)/.test(value)) continue
    plain[key] = typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value
  }
  return plain
}
const savePlayQueueToStorage = (queue) => {
  if (!Array.isArray(queue)) return
  saveToStorage(PLAY_QUEUE_STORAGE_KEY, queue.map(persistQueueTrack))
}

export const useAudioStore = defineStore('audio', {
  state: () => ({
    currentAudio: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    audioElement: null,
    volume: loadFromStorage(VOLUME_STORAGE_KEY, 0.8),
    playMode: normalizePlayMode(loadFromStorage(PLAY_MODE_STORAGE_KEY, 'sequence')),
    playbackRate: normalizePlaybackRate(loadFromStorage(PLAYBACK_RATE_STORAGE_KEY, 1)),
    playHistory: loadScopedFromStorage(PLAY_HISTORY_STORAGE_KEY, []),
    favorites: loadScopedFromStorage(FAVORITES_STORAGE_KEY, []),
    playContext: [],
    playQueue: normalizePlaybackContext(loadFromStorage(PLAY_QUEUE_STORAGE_KEY, [])),
    playbackProgress: sanitizeProgressMap(loadFromStorage(PLAYBACK_PROGRESS_STORAGE_KEY, {})),
    searchKeyword: '',
    searchResults: [],
    searchText: '',
    pendingPlayAudio: null,
    playbackIntent: 'stopped',
    pendingBackgroundResume: false,
    lastRecoveryAttemptAt: 0,
    playbackTransitionAt: 0,
    playbackTransitionReason: '',
    playbackSessionId: 0,
    handledFailureSessionId: 0,
    autoAdvanceAttempts: 0,
    recentFailedTrackIds: [],
    downloadFallbackTrackIds: [],
    activeProxyMode: null,
    suppressEndedAutoAdvance: false,
    sleepStopAfterTrackId: null,
    endedEventNonce: 0,
    lastEndedTrackId: null,
    lastEndedTime: 0,
    nearEndPrefetchKey: '',
    nearEndPrefetchAt: 0,
    lastPlaybackFailure: null,
  }),
  getters: {
    favoriteIdSet: (state) => new Set(state.favorites.map((item) => item.id)),
  },

  actions: {
    getTrackId(audio) {
      return audio?.id != null ? String(audio.id) : null
    },

    getPlaybackList() {
      return this.playContext.length > 0 ? this.playContext : this.playHistory
    },

    wantsPlayback() {
      return this.playbackIntent === 'playing'
    },

    isPlaybackTransitionActive() {
      return (
        this.playbackTransitionAt > 0 &&
        Date.now() - this.playbackTransitionAt < PLAYBACK_TRANSITION_GUARD_MS
      )
    },

    markPlaybackTransition(reason = '') {
      this.playbackTransitionAt = Date.now()
      this.playbackTransitionReason = reason
    },

    clearPlaybackTransition() {
      this.playbackTransitionAt = 0
      this.playbackTransitionReason = ''
    },

    hasRecentEndedTransition() {
      return (
        this.playbackTransitionReason === 'ended' &&
        this.playbackTransitionAt > 0 &&
        Date.now() - this.playbackTransitionAt < PLAYBACK_ENDED_RECOVERY_GUARD_MS
      )
    },

    getUpcomingPlaybackCandidates(currentAudio = null, limit = ONLINE_SOURCE_PREFETCH_WINDOW) {
      const maxCandidates = Math.max(0, Number(limit) || 0)
      if (maxCandidates <= 0) {
        return []
      }

      const currentTrackId = this.getTrackId(currentAudio || this.currentAudio)
      const playbackList = this.getPlaybackList()
      const playbackQueue = Array.isArray(this.playQueue) ? this.playQueue : []
      const candidatePool = []

      if (playbackQueue.length > 0) {
        candidatePool.push(...playbackQueue)
      }

      if (playbackList.length > 0) {
        if (currentTrackId) {
          const currentIndex = playbackList.findIndex(
            (item) => this.getTrackId(item) === currentTrackId
          )

          if (currentIndex >= 0) {
            if (this.playMode === 'random') {
              candidatePool.push(
                ...playbackList.filter((item) => this.getTrackId(item) !== currentTrackId)
              )
            } else if (this.playMode === 'loop') {
              candidatePool.push(
                ...playbackList.slice(currentIndex + 1),
                ...playbackList.slice(0, currentIndex)
              )
            } else {
              candidatePool.push(...playbackList.slice(currentIndex + 1))
            }
          } else {
            candidatePool.push(...playbackList)
          }
        } else {
          candidatePool.push(...playbackList)
        }
      }

      const seenKeys = new Set()
      const nextCandidates = []

      candidatePool.some((candidate) => {
        if (!candidate) {
          return false
        }

        const candidateId = this.getTrackId(candidate)
        const dedupeKey = candidateId || getOnlineTrackLookupId(candidate)
        if (!dedupeKey || seenKeys.has(dedupeKey)) {
          return false
        }

        seenKeys.add(dedupeKey)

        if (currentTrackId && candidateId === currentTrackId) {
          return false
        }

        nextCandidates.push(candidate)
        return nextCandidates.length >= maxCandidates
      })

      return nextCandidates
    },

    maybePrepareUpcomingPlayback({ source = '' } = {}) {
      if (!shouldUseMobilePlaybackOptimizations() || !this.currentAudio) {
        return
      }

      if (this.playMode === 'single') {
        return
      }

      const duration = Number(this.duration || this.audioElement?.duration || 0)
      const currentTime = Number(this.currentTime || this.audioElement?.currentTime || 0)
      if (
        !Number.isFinite(duration) ||
        !Number.isFinite(currentTime) ||
        duration < MOBILE_NEAR_END_PREFETCH_MIN_DURATION_SECONDS
      ) {
        return
      }

      const remainingSeconds = duration - currentTime
      if (remainingSeconds < 0 || remainingSeconds > MOBILE_NEAR_END_PREFETCH_REMAINING_SECONDS) {
        return
      }

      const currentTrackId = this.getTrackId(this.currentAudio) || 'current'
      const prefetchKey = [currentTrackId, this.playMode, source || 'near-end'].join('::')
      if (
        this.nearEndPrefetchKey === prefetchKey &&
        Date.now() - this.nearEndPrefetchAt < MOBILE_NEAR_END_PREFETCH_COOLDOWN_MS
      ) {
        return
      }

      this.nearEndPrefetchKey = prefetchKey
      this.nearEndPrefetchAt = Date.now()

      this.scheduleManagedPlaybackPrefetch(this.currentAudio, MANAGED_PLAYBACK_PREFETCH_WINDOW)
      if (isIOSDevice()) {
        void this.prepareAutoAdvanceCandidates(this.currentAudio).catch(() => {})
        void this.preCacheAutoAdvanceCandidates(this.currentAudio).catch(() => {})
      } else {
        this.prewarmUpcomingOnlineTracks(this.currentAudio, ONLINE_SOURCE_PREFETCH_WINDOW)
      }
    },

    getResolvedProxyMode(audio, forceProxyMode = null) {
      if (!audio || audio.isDownloaded || audio.isLocal || audio.isCloud) {
        return null
      }

      return forceProxyMode === 'buffer' ? 'buffer' : 'stream'
    },

    async promoteTrackForPlayback(audio, { forceLookup = false, allowLookup = false } = {}) {
      if (!audio || audio.isLocal || audio.isCloud) {
        return audio
      }

      const cachedTrack = promoteTrackWithDownloadedSource(audio)
      if (cachedTrack?.isDownloaded && cachedTrack.downloadUrl) {
        return cachedTrack
      }

      if (!allowLookup && !audio.isDownloaded && !forceLookup) {
        return cachedTrack || audio
      }

      try {
        const tasks = await loadDownloadTasksSnapshot({ force: forceLookup })
        const resolvedTrack = resolveDownloadedTrackFromTasks(cachedTrack || audio, tasks)
        if (resolvedTrack) {
          return resolvedTrack
        }
      } catch {}

      return cachedTrack || audio
    },

    async refreshPlaybackContextDownloadSources({ force = false } = {}) {
      const tasks = await loadDownloadTasksSnapshot({ force })
      this.playContext = normalizePlaybackContext(this.playContext, tasks)
      this.playQueue = promoteTracksWithDownloadedSources(this.playQueue, tasks)
      savePlayQueueToStorage(this.playQueue)
      this.scheduleManagedPlaybackPrefetch(this.currentAudio, 2)
    },

    shouldUseNativeLoop() {
      if (this.playMode === 'single') {
        return true
      }

      const playbackList = this.getPlaybackList()
      return (
        (this.playMode === 'loop' || this.playMode === 'random') &&
        this.playQueue.length === 0 &&
        playbackList.length <= 1
      )
    },

    syncNativeLoopMode() {
      if (this.audioElement) {
        this.audioElement.loop = this.shouldUseNativeLoop()
      }
    },

    prepareAudioElement({ forceNew = false } = {}) {
      const shouldCreateNew = forceNew || !this.audioElement

      if (shouldCreateNew) {
        disposeNativeAudioElement(this.audioElement)
        this.audioElement = createAudioElement(this)
      } else {
        resetNativeAudioElement(this.audioElement)
        this.audioElement.__omniTuneDisposed = false
        this.audioElement.defaultMuted = false
        this.audioElement.muted = false
        this.audioElement.volume = this.volume
        applyPlaybackRateToElement(this.audioElement, this.playbackRate)
      }

      return this.audioElement
    },

    canRetryWithBufferedProxy(audio, { reason = '', errorCode = null } = {}) {
      const trackId = this.getTrackId(audio)

      if (
        !isIOSDevice() ||
        !trackId ||
        !audio ||
        audio.isDownloaded ||
        audio.isLocal ||
        audio.isCloud
      ) {
        return false
      }

      if (this.activeProxyMode === 'buffer' || reason === 'missing-source') {
        return false
      }

      return (
        reason === 'audio-error' ||
        reason === 'playback-init-failed' ||
        reason === 'playback-exception' ||
        errorCode === 2 ||
        errorCode === 3 ||
        errorCode === 4
      )
    },

    async resolveDownloadedTrackSource(audio, { forceLookup = false } = {}) {
      const normalizedTrack = normalizeDownloadedTrackSource(audio)

      if (!forceLookup && normalizedTrack.downloadUrl) {
        return normalizedTrack
      }

      try {
        const tasks = await loadDownloadTasksSnapshot({ force: forceLookup })
        const matchedTask = findMatchingDownloadTask(
          normalizedTrack,
          tasks.filter(isPlayableDownloadTask)
        )

        if (matchedTask) {
          return normalizeDownloadedTrackSource(normalizedTrack, matchedTask)
        }
      } catch {}

      return normalizedTrack
    },

    async prepareManagedTrackPlayback(audio) {
      if (!isIOSDevice() || !audio || audio.isLocal || (!audio.isDownloaded && !audio.isCloud)) {
        return audio
      }

      const preparationKey = getManagedPlaybackPreparationKey(audio)
      const cachedReadyTrack = getManagedPlaybackReady(audio)

      if (cachedReadyTrack) {
        return audio.isDownloaded
          ? normalizeDownloadedTrackSource(audio, cachedReadyTrack)
          : normalizeCloudTrackSource(audio, cachedReadyTrack)
      }

      return runManagedPlaybackPreparation(preparationKey, async () => {
        if (audio.isDownloaded) {
          const immediateTrack = normalizeDownloadedTrackSource(audio)
          if (isManagedPlaybackReadyTrack(immediateTrack)) {
            return immediateTrack
          }

          const cachedTaskMatch = findMatchingDownloadTask(immediateTrack, cachedDownloadTasks)
          if (cachedTaskMatch) {
            const cachedResolvedTrack = normalizeDownloadedTrackSource(
              immediateTrack,
              cachedTaskMatch
            )
            if (isManagedPlaybackReadyTrack(cachedResolvedTrack)) {
              return cachedResolvedTrack
            }
          }

          const resolvedTrack = await this.resolveDownloadedTrackSource(audio, {
            forceLookup: false,
          })

          if (isManagedPlaybackReadyTrack(resolvedTrack)) {
            return resolvedTrack
          }

          const refreshedTrack = await this.resolveDownloadedTrackSource(resolvedTrack, {
            forceLookup: true,
          })

          if (isManagedPlaybackReadyTrack(refreshedTrack)) {
            return refreshedTrack
          }

          const taskId = refreshedTrack.downloadTaskId || audio.downloadTaskId
          if (!taskId) {
            return refreshedTrack
          }

          clearCachedDownloadTasks()
          const response = await downloadApi.prepareDownload(taskId)
          clearCachedDownloadTasks()

          if (response.success && response.data) {
            return normalizeDownloadedTrackSource(refreshedTrack, response.data)
          }

          return refreshedTrack
        }

        if (audio.isCloud) {
          const normalizedCloudTrack = normalizeCloudTrackSource(audio)
          if (isManagedPlaybackReadyTrack(normalizedCloudTrack)) {
            return normalizedCloudTrack
          }

          const cloudTrackId = audio.cloudTrackId || audio.id
          if (!cloudTrackId) {
            return audio
          }

          const cachedCloudTrack = cloudMusicApi.getCachedTrack(cloudTrackId)
          if (cachedCloudTrack) {
            const resolvedCachedCloudTrack = normalizeCloudTrackSource(audio, cachedCloudTrack)
            if (isManagedPlaybackReadyTrack(resolvedCachedCloudTrack)) {
              return resolvedCachedCloudTrack
            }
          }

          const response = await cloudMusicApi.prepare(cloudTrackId)
          if (response.success && response.data) {
            return normalizeCloudTrackSource(audio, response.data)
          }

          return normalizedCloudTrack
        }

        return audio
      }).catch(() => audio)
    },

    queueManagedTrackPlaybackPreparation(audio) {
      if (!isIOSDevice() || !audio || audio.isLocal || (!audio.isDownloaded && !audio.isCloud)) {
        return
      }

      const preparationKey = getManagedPlaybackPreparationKey(audio)
      if (!shouldPrefetchManagedPlayback(preparationKey)) {
        return
      }

      markManagedPlaybackPrefetched(preparationKey)
      void this.prepareManagedTrackPlayback(audio).catch(() => audio)
    },

    async prefetchOnlineTrackSource(audio, { maxRetries = 1 } = {}) {
      const trackLookupId = getOnlineTrackLookupId(audio)
      if (!trackLookupId) {
        return null
      }

      return runOnlineSourcePreparation(trackLookupId, async () => {
        if (audio?.audioUrl) {
          setCachedAudioUrl(trackLookupId, audio.audioUrl)
          return audio.audioUrl
        }

        return this.getAudioUrlWithRetry(trackLookupId, maxRetries)
      }).catch(() => null)
    },

    queueOnlineTrackSourcePrefetch(audio, { maxRetries = 1 } = {}) {
      if (
        !shouldUseMobilePlaybackOptimizations() ||
        !audio ||
        audio.isLocal ||
        audio.isDownloaded ||
        audio.isCloud
      ) {
        return
      }

      const trackLookupId = getOnlineTrackLookupId(audio)
      if (!shouldPrefetchOnlineSource(trackLookupId)) {
        return
      }

      markOnlineSourcePrefetched(trackLookupId)
      void this.prefetchOnlineTrackSource(audio, { maxRetries })
        .then((audioUrl) => {
          if (audioUrl) {
            void this.startOnlinePlaybackCacheWarmup(audio, audioUrl, {
              pollUntilReady: isIOSDevice() && !isDocumentHidden(),
            }).catch(() => null)
          }
        })
        .catch(() => null)
    },

    async startOnlinePlaybackCacheWarmup(
      audio,
      audioUrl,
      { pollUntilReady = true, force = false } = {}
    ) {
      if (
        (!isMobileDevice() && !isIOSDevice()) ||
        !audio ||
        !audioUrl ||
        audio.isLocal ||
        audio.isDownloaded ||
        audio.isCloud ||
        audio._skipPlaybackCache
      ) {
        return
      }

      const trackLookupId = getOnlineTrackLookupId(audio)
      if (!force && !shouldPrefetchOnlinePlaybackCache(trackLookupId)) {
        return
      }

      markOnlinePlaybackCachePrefetched(trackLookupId)

      const response = await playbackCacheApi.prepare({
        ...buildPlaybackCachePayload(audio, audioUrl),
        priority: 'background',
      })
      const record = response?.data
      if (response?.success && record?.status === 'completed' && record?.streamUrl) {
        rememberOnlinePlaybackCacheReady(audio, record)
        return
      }

      const cacheId = record?.cacheId || record?.id
      if (!response?.success || !cacheId) {
        return
      }

      if (!pollUntilReady) {
        return
      }

      const startedAt = Date.now()
      while (
        Date.now() - startedAt < ONLINE_PLAYBACK_CACHE_WARMUP_TIMEOUT_MS &&
        !isDocumentHidden()
      ) {
        await waitForOnlinePlaybackCacheWarmupPoll()

        const statusResponse = await playbackCacheApi.getStatus(cacheId)
        const statusRecord = statusResponse?.data

        if (
          statusResponse?.success &&
          statusRecord?.status === 'completed' &&
          statusRecord?.streamUrl
        ) {
          rememberOnlinePlaybackCacheReady(audio, statusRecord)
          return
        }

        if (statusRecord?.status === 'failed') {
          clearOnlinePlaybackCacheReady(audio)
          return
        }
      }
    },

    scheduleOnlinePlaybackCacheWarmup(audio, audioUrl, { sessionId = null } = {}) {
      if (!shouldUsePlaybackCacheWarmup(audio, audioUrl)) {
        return
      }

      const trackLookupId = getOnlineTrackLookupId(audio)
      if (!shouldPrefetchOnlinePlaybackCache(trackLookupId)) {
        return
      }

      clearPendingOnlinePlaybackCacheWarmup()
      pendingOnlinePlaybackCacheWarmupTimer = setTimeout(() => {
        pendingOnlinePlaybackCacheWarmupTimer = null

        if (sessionId && sessionId !== this.playbackSessionId) {
          return
        }

        if (!this.audioElement || this.audioElement.paused) {
          return
        }

        if (
          Number.isFinite(this.audioElement.currentTime) &&
          this.audioElement.currentTime < ONLINE_PLAYBACK_CACHE_AUTO_WARMUP_MIN_SECONDS
        ) {
          return
        }

        void this.startOnlinePlaybackCacheWarmup(audio, audioUrl, {
          pollUntilReady: isIOSDevice() && !isDocumentHidden(),
        }).catch(() => null)
      }, ONLINE_PLAYBACK_CACHE_AUTO_WARMUP_DELAY_MS)
    },

    async prepareOnlinePlaybackCache(
      audio,
      audioUrl,
      {
        sessionId = null,
        timeoutMs = IOS_PLAYBACK_CACHE_TIMEOUT_MS,
        showPreparingToast = true,
        priority = 'prepare',
        fastFallback = false,
      } = {}
    ) {
      if (
        !isIOSDevice() ||
        !audio ||
        !audioUrl ||
        audio.isLocal ||
        audio.isDownloaded ||
        audio.isCloud ||
        audio._skipPlaybackCache ||
        audio._playbackCacheRetried
      ) {
        return null
      }

      const cachedReadyRecord = getOnlinePlaybackCacheReady(audio)
      if (cachedReadyRecord?.streamUrl) {
        return cachedReadyRecord
      }

      const response = await playbackCacheApi.prepare({
        ...buildPlaybackCachePayload(audio, audioUrl),
        priority,
      })
      if (!response?.success || !response?.data) {
        return null
      }

      let record = response.data
      if (record.status === 'completed' && record.streamUrl) {
        rememberOnlinePlaybackCacheReady(audio, record)
        return record
      }

      const cacheId = record.cacheId || record.id
      if (!cacheId) {
        return null
      }

      const startedAt = Date.now()
      let hasShownPreparingToast = false

      if (fastFallback) {
        // 首播不等待：prepare 请求已在服务端排队，先用原始流地址立刻开播，
        // 之后由 scheduleOnlinePlaybackCacheWarmup 在后台轮询接管缓存就绪。
        return null
      }

      while (Date.now() - startedAt < timeoutMs) {
        if (sessionId !== null && sessionId !== this.playbackSessionId) {
          return null
        }

        if (showPreparingToast && !hasShownPreparingToast && Date.now() - startedAt > 1200) {
          hasShownPreparingToast = true
          toastInfo('正在为 iPhone 准备播放文件，首次播放会稍慢')
        }

        await waitForPlaybackCachePoll()

        if (sessionId !== null && sessionId !== this.playbackSessionId) {
          return null
        }

        const statusResponse = await playbackCacheApi.getStatus(cacheId)
        if (!statusResponse?.success || !statusResponse?.data) {
          return null
        }

        record = statusResponse.data
        if (record.status === 'completed' && record.streamUrl) {
          rememberOnlinePlaybackCacheReady(audio, record)
          return record
        }

        if (record.status === 'failed') {
          clearOnlinePlaybackCacheReady(audio)
          return null
        }
      }

      return null
    },

    async prepareOnlinePlaybackCacheCandidate(
      audio,
      {
        maxRetries = 1,
        timeoutMs = ONLINE_PLAYBACK_CACHE_WARMUP_TIMEOUT_MS,
        priority = 'background',
      } = {}
    ) {
      if (!isIOSDevice() || !audio || audio.isLocal || audio.isDownloaded || audio.isCloud) {
        return null
      }

      const audioUrl =
        audio.audioUrl || (await this.prefetchOnlineTrackSource(audio, { maxRetries }))

      if (!audioUrl) {
        return null
      }

      audio.audioUrl = audioUrl

      const playbackCacheRecord = await this.prepareOnlinePlaybackCache(audio, audioUrl, {
        timeoutMs,
        showPreparingToast: false,
        priority,
      })

      if (playbackCacheRecord?.streamUrl) {
        audio.playbackCacheUrl = resolveServerStreamUrl(playbackCacheRecord.streamUrl)
        audio.playbackCacheId = playbackCacheRecord.cacheId || playbackCacheRecord.id
        return playbackCacheRecord
      }

      return null
    },

    prewarmUpcomingManagedTracks(currentAudio = null, limit = MANAGED_PLAYBACK_PREFETCH_WINDOW) {
      if (!isIOSDevice()) {
        return
      }

      const maxCandidates = Math.max(0, Number(limit) || 0)
      if (maxCandidates <= 0) {
        return
      }

      const currentTrackId = this.getTrackId(currentAudio || this.currentAudio)
      const playbackList = this.getPlaybackList()
      const playbackQueue = Array.isArray(this.playQueue) ? this.playQueue : []
      const candidatePool = []

      if (playbackQueue.length > 0) {
        candidatePool.push(...playbackQueue)
      }

      if (playbackList.length > 0) {
        if (currentTrackId) {
          const currentIndex = playbackList.findIndex(
            (item) => this.getTrackId(item) === currentTrackId
          )

          if (currentIndex >= 0) {
            if (this.playMode === 'random') {
              candidatePool.push(
                ...playbackList.filter((item) => this.getTrackId(item) !== currentTrackId)
              )
            } else if (this.playMode === 'loop') {
              candidatePool.push(
                ...playbackList.slice(currentIndex + 1),
                ...playbackList.slice(0, currentIndex)
              )
            } else {
              candidatePool.push(...playbackList.slice(currentIndex + 1))
            }
          } else {
            candidatePool.push(...playbackList)
          }
        } else {
          candidatePool.push(...playbackList)
        }
      }

      const seenKeys = new Set()
      const nextCandidates = []

      candidatePool.some((candidate) => {
        if (!candidate || candidate.isLocal || (!candidate.isDownloaded && !candidate.isCloud)) {
          return false
        }

        const preparationKey = getManagedPlaybackPreparationKey(candidate)
        if (!preparationKey || seenKeys.has(preparationKey)) {
          return false
        }

        seenKeys.add(preparationKey)

        if (currentTrackId && this.getTrackId(candidate) === currentTrackId) {
          return false
        }

        nextCandidates.push(candidate)
        return nextCandidates.length >= maxCandidates
      })

      nextCandidates.forEach((candidate) => {
        this.queueManagedTrackPlaybackPreparation(candidate)
      })
    },

    prewarmUpcomingOnlineTracks(currentAudio = null, limit = ONLINE_SOURCE_PREFETCH_WINDOW) {
      if (!shouldUseMobilePlaybackOptimizations()) {
        return
      }

      const maxCandidates = Math.max(0, Number(limit) || 0)
      if (maxCandidates <= 0) {
        return
      }

      const currentTrackId = this.getTrackId(currentAudio || this.currentAudio)
      const seenKeys = new Set()
      const nextCandidates = []

      this.getUpcomingPlaybackCandidates(currentAudio, limit).some((candidate) => {
        if (!candidate || candidate.isLocal || candidate.isDownloaded || candidate.isCloud) {
          return false
        }

        const lookupId = getOnlineTrackLookupId(candidate)
        if (!lookupId || seenKeys.has(lookupId)) {
          return false
        }

        seenKeys.add(lookupId)

        if (currentTrackId && this.getTrackId(candidate) === currentTrackId) {
          return false
        }

        nextCandidates.push(candidate)
        return nextCandidates.length >= maxCandidates
      })

      nextCandidates.forEach((candidate) => {
        this.queueOnlineTrackSourcePrefetch(candidate)
      })
    },

    scheduleManagedPlaybackPrefetch(currentAudio = null, limit = MANAGED_PLAYBACK_PREFETCH_WINDOW) {
      if (!isIOSDevice()) {
        return
      }

      const sessionId = this.playbackSessionId

      if (managedPlaybackPrefetchTimer) {
        clearTimeout(managedPlaybackPrefetchTimer)
        managedPlaybackPrefetchTimer = null
      }

      managedPlaybackPrefetchTimer = setTimeout(() => {
        managedPlaybackPrefetchTimer = null

        if (sessionId !== this.playbackSessionId) {
          return
        }

        this.prewarmUpcomingManagedTracks(currentAudio, limit)
        this.prewarmUpcomingOnlineTracks(currentAudio)
      }, 80)
    },

    async prepareAutoAdvanceCandidates(currentAudio = null) {
      if (!isIOSDevice()) {
        return
      }

      const candidates = this.getUpcomingPlaybackCandidates(
        currentAudio,
        ONLINE_SOURCE_PREFETCH_WINDOW
      )

      if (!candidates.length) {
        return
      }

      const managedCandidates = candidates.filter(
        (candidate) =>
          candidate && !candidate.isLocal && (candidate.isDownloaded || candidate.isCloud)
      )
      const onlineCandidates = candidates.filter(
        (candidate) =>
          candidate && !candidate.isLocal && !candidate.isDownloaded && !candidate.isCloud
      )

      await Promise.allSettled([
        ...managedCandidates.map((candidate) => this.prepareManagedTrackPlayback(candidate)),
        ...onlineCandidates.map((candidate) =>
          this.prepareOnlinePlaybackCacheCandidate(candidate, {
            maxRetries: 1,
            timeoutMs: IOS_AUTO_ADVANCE_CANDIDATE_CACHE_TIMEOUT_MS,
            priority: 'background',
          })
        ),
      ])
    },

    async preCacheAutoAdvanceCandidates(currentAudio = null) {
      if (!isIOSDevice()) {
        return
      }

      const candidates = this.getUpcomingPlaybackCandidates(
        currentAudio,
        IOS_AUTO_ADVANCE_AUDIO_CACHE_WINDOW
      ).filter(
        (candidate) =>
          candidate && !candidate.isLocal && !candidate.isDownloaded && !candidate.isCloud
      )

      if (!candidates.length) {
        return
      }

      await Promise.allSettled(
        candidates.map(async (candidate) => {
          const audioUrl =
            candidate.audioUrl ||
            (await this.prefetchOnlineTrackSource(candidate, { maxRetries: 1 }))

          if (!audioUrl) {
            return null
          }

          candidate.audioUrl = audioUrl

          const playbackCacheRecord = await this.prepareOnlinePlaybackCacheCandidate(candidate, {
            maxRetries: 1,
            timeoutMs: IOS_AUTO_ADVANCE_CANDIDATE_CACHE_TIMEOUT_MS,
            priority: 'background',
          })
          const cacheSourceUrl = playbackCacheRecord?.streamUrl || audioUrl

          // iOS 上 IndexedDB 音频缓存的 blob 对象 URL 无法播放（真机报 NotSupportedError），
          // 服务端 playback-cache 准备照旧，但不再往 IndexedDB 里写音频。
          if (!shouldUseAudioCacheForTrack(candidate)) {
            return null
          }

          return cacheAudioInBackground(candidate, cacheSourceUrl).catch(() => null)
        })
      )
    },

    resetPlaybackFailureState({ keepDownloadFallback = false } = {}) {
      clearPendingAutoAdvanceTimer()
      this.autoAdvanceAttempts = 0
      this.recentFailedTrackIds = []
      this.handledFailureSessionId = 0
      this.pendingBackgroundResume = false
      this.lastPlaybackFailure = null

      if (!keepDownloadFallback) {
        this.downloadFallbackTrackIds = []
      }
    },

    markTrackAsFailed(audio) {
      const trackId = this.getTrackId(audio)

      if (trackId && !this.recentFailedTrackIds.includes(trackId)) {
        this.recentFailedTrackIds = [...this.recentFailedTrackIds, trackId]
      }

      this.autoAdvanceAttempts += 1
      return trackId
    },

    scheduleAutoAdvance(audio, delay = 1200) {
      this.markTrackAsFailed(audio)

      if (this.autoAdvanceAttempts >= MAX_AUTO_ADVANCE_ATTEMPTS) {
        this.stopAudio()
        this.lastPlaybackFailure = createPlaybackFailureRecord(audio, {
          message: '连续播放失败，已停止自动切歌',
        })
        toastWarning('连续播放失败，已停止自动切歌')
        return
      }

      clearPendingAutoAdvanceTimer()
      pendingAutoAdvanceTimer = setTimeout(() => {
        pendingAutoAdvanceTimer = null
        void this.playNext({ fromPlaybackError: true })
      }, delay)
    },

    markPlaybackBlocked(audio, { forceProxyMode = null, fromAutoAdvance = false } = {}) {
      this.isPlaying = false
      clearPendingOnlinePlaybackCacheWarmup()
      this.pendingBackgroundResume = isDocumentHidden()
      this.pendingPlayAudio = audio
        ? {
            ...audio,
            _proxyMode: forceProxyMode,
            _fromAutoAdvance: fromAutoAdvance,
          }
        : null
      updateMediaSessionPlaybackState(this)
    },

    ensureBackgroundResumeOnReturn() {
      if (
        !this.wantsPlayback() ||
        !this.currentAudio ||
        !this.audioElement ||
        this.audioElement.ended ||
        !this.audioElement.paused ||
        this.hasRecentEndedTransition() ||
        this.isPlaybackTransitionActive()
      ) {
        return
      }

      // iOS 在后台被系统挂起时不一定派发 pause 事件，回到前台时按 playbackIntent 兜底恢复
      this.pendingBackgroundResume = true
    },

    recoverInterruptedPlayback({ force = false } = {}) {
      if (!this.wantsPlayback() || !this.currentAudio) {
        this.pendingBackgroundResume = false
        return
      }

      const now = Date.now()
      if (!force && now - this.lastRecoveryAttemptAt < PLAYBACK_RECOVERY_THROTTLE_MS) {
        return
      }

      const shouldResumePendingTrack = Boolean(this.pendingPlayAudio)
      const shouldResumeCurrentTrack =
        this.pendingBackgroundResume &&
        this.audioElement &&
        this.audioElement.paused &&
        !this.audioElement.ended &&
        !this.hasRecentEndedTransition()

      if (this.isPlaybackTransitionActive() && !shouldResumePendingTrack) {
        return
      }

      if (!shouldResumePendingTrack && !shouldResumeCurrentTrack) {
        return
      }

      this.lastRecoveryAttemptAt = now
      this.pendingBackgroundResume = false
      this.resumeAudio({ fromRecovery: true })
    },

    handlePlaybackFailure(
      audio,
      { errorCode = null, reason = '', delay = 1200, force = false } = {}
    ) {
      if (!force && this.handledFailureSessionId === this.playbackSessionId) {
        return
      }

      this.handledFailureSessionId = this.playbackSessionId
      this.isPlaying = false
      clearPendingOnlinePlaybackCacheWarmup()
      clearManagedPlaybackReady(audio)
      clearOnlineSourcePrefetched(audio)
      clearOnlinePlaybackCacheReady(audio)

      const trackId = this.getTrackId(audio)
      const canRetryWithoutAudioCache =
        audio?._playedFromAudioCache && audio?._audioCacheKey && !audio?._audioCacheRetried

      if (canRetryWithoutAudioCache) {
        void deleteAudioCacheEntry(audio._audioCacheKey)
        this.playAudio(
          {
            ...audio,
            _audioCacheRetried: true,
            _skipAudioCache: true,
          },
          {
            preserveFailures: true,
            addToHistory: false,
            startAt: this.currentTime,
            skipAudioCache: true,
          }
        )
        return
      }

      const canRetryWithoutPlaybackCache =
        audio?._playedFromPlaybackCache &&
        !audio?._playbackCacheRetried &&
        audio &&
        !audio.isDownloaded &&
        !audio.isLocal &&
        !audio.isCloud

      if (canRetryWithoutPlaybackCache) {
        const {
          playbackCacheUrl: _staleCacheUrl,
          playbackCacheId: _staleCacheId,
          ...retryAudio
        } = audio
        this.playAudio(
          {
            ...retryAudio,
            _playbackCacheRetried: true,
            _skipPlaybackCache: true,
          },
          {
            preserveFailures: true,
            forceProxyMode: 'stream',
            addToHistory: false,
            startAt: this.currentTime,
            skipAudioCache: true,
            skipPlaybackCache: true,
          }
        )
        return
      }

      const canRetryWithoutDirectSource =
        audio?._directSource &&
        !audio?._directSourceRetried &&
        audio &&
        !audio.isLocal &&
        !audio.isCloud &&
        !audio.isDownloaded

      if (canRetryWithoutDirectSource) {
        const lookupId = getOnlineTrackLookupId(audio)
        if (lookupId) {
          AUDIO_URL_CACHE.delete(lookupId)
          bilibiliApi.clearAudioUrlCache(lookupId)
        }
        this.playAudio(
          {
            ...audio,
            _directSource: false,
            _directSourceRetried: true,
            _skipDirectSource: true,
          },
          {
            preserveFailures: true,
            forceProxyMode: 'stream',
            addToHistory: false,
            startAt: this.currentTime,
          }
        )
        return
      }

      const canTryBufferedProxyFallback =
        !audio?._bufferedProxyRetried &&
        this.canRetryWithBufferedProxy(audio, {
          reason,
          errorCode,
        })

      if (canTryBufferedProxyFallback) {
        const {
          playbackCacheUrl: _staleCacheUrl,
          playbackCacheId: _staleCacheId,
          ...retryAudio
        } = audio
        this.playAudio(
          { ...retryAudio, _bufferedProxyRetried: true },
          { preserveFailures: true, forceProxyMode: 'stream' }
        )
        return
      }

      const canTryDownloadedSourceRefresh =
        audio &&
        audio.isDownloaded &&
        !audio.isLocal &&
        !audio._downloadSourceRetried &&
        (reason === 'audio-error' ||
          reason === 'playback-init-failed' ||
          reason === 'playback-exception' ||
          errorCode === 2 ||
          errorCode === 3 ||
          errorCode === 4)

      if (canTryDownloadedSourceRefresh) {
        this.playAudio(
          {
            ...audio,
            _downloadSourceRetried: true,
          },
          {
            preserveFailures: true,
            refreshDownloadedSource: true,
            addToHistory: false,
            startAt: this.currentTime,
          }
        )
        return
      }

      const canTryDownloadFallback =
        trackId &&
        audio &&
        !audio.isDownloaded &&
        !audio.isLocal &&
        !this.downloadFallbackTrackIds.includes(trackId) &&
        (reason === 'missing-source' || errorCode === 4)

      if (canTryDownloadFallback) {
        this.downloadFallbackTrackIds = [...this.downloadFallbackTrackIds, trackId]
        this.startAutoDownloadAndPlay(audio)
        return
      }

      if (this.wantsPlayback()) {
        this.scheduleAutoAdvance(audio, delay)
        return
      }

      this.markTrackAsFailed(audio)
      this.stopAudio()
      const failureMessage = `"${audio?.title || '当前歌曲'}" 播放失败，请手动重试或切换歌曲`
      this.lastPlaybackFailure = createPlaybackFailureRecord(audio, { message: failureMessage })
      toastWarning(failureMessage)
    },

    clearPlaybackFailure() {
      this.lastPlaybackFailure = null
    },

    async retryLastFailedPlayback() {
      const failure = this.lastPlaybackFailure
      const track = failure?.track
      if (!track) {
        return
      }

      this.lastPlaybackFailure = null
      this.recentFailedTrackIds = removeFailedTrackId(this.recentFailedTrackIds, failure.trackId)
      this.autoAdvanceAttempts = 0
      this.handledFailureSessionId = 0
      this.downloadFallbackTrackIds = removeFailedTrackId(
        this.downloadFallbackTrackIds,
        failure.trackId
      )
      this.playbackIntent = 'playing'
      await this.playAudio(track, { preserveFailures: false, addToHistory: false })
    },

    addToQueue(audio) {
      const playableAudio = promoteTrackWithDownloadedSource(audio)
      if (!playableAudio) {
        return
      }

      const exists = this.playQueue.find((item) => item.id === playableAudio.id)
      if (!exists) {
        this.playQueue.push(playableAudio)
        savePlayQueueToStorage(this.playQueue)
        this.scheduleManagedPlaybackPrefetch(this.currentAudio, 2)
        void this.refreshPlaybackContextDownloadSources().catch(() => {})
      }
    },

    addToQueueNext(audio) {
      const playableAudio = promoteTrackWithDownloadedSource(audio)
      if (!playableAudio) {
        return
      }

      const existsIndex = this.playQueue.findIndex((item) => item.id === playableAudio.id)
      if (existsIndex !== -1) {
        this.playQueue.splice(existsIndex, 1)
      }
      this.playQueue.unshift(playableAudio)
      savePlayQueueToStorage(this.playQueue)
      this.scheduleManagedPlaybackPrefetch(this.currentAudio, 2)
      void this.refreshPlaybackContextDownloadSources().catch(() => {})
    },

    removeFromQueue(index) {
      if (index >= 0 && index < this.playQueue.length) {
        const removed = this.playQueue.splice(index, 1)
        savePlayQueueToStorage(this.playQueue)
        if (removed?.length) {
          toastInfo(`已从队列移除「${removed[0]?.title || '歌曲'}」`)
        }
      }
    },

    moveQueueItem(oldIndex, newIndex) {
      if (
        oldIndex >= 0 &&
        oldIndex < this.playQueue.length &&
        newIndex >= 0 &&
        newIndex < this.playQueue.length &&
        oldIndex !== newIndex
      ) {
        const [item] = this.playQueue.splice(oldIndex, 1)
        this.playQueue.splice(newIndex, 0, item)
        savePlayQueueToStorage(this.playQueue)
      }
    },

    clearQueue() {
      if (!this.playQueue.length) {
        return
      }
      this.playQueue = []
      savePlayQueueToStorage(this.playQueue)
      toastInfo('已清空播放队列')
    },

    persistPlayQueue() {
      savePlayQueueToStorage(this.playQueue)
    },

    recordPlaybackProgress({ force = false, trackId, time, duration } = {}) {
      const resolvedTrackId = trackId ?? this.currentAudio?.id
      if (resolvedTrackId == null) return
      const now = Date.now()
      if (!force && now - lastPlaybackProgressSaveAt < PLAYBACK_PROGRESS_SAVE_INTERVAL_MS) {
        return
      }
      const element = this.audioElement
      const resolvedTime =
        time ??
        (element && Number.isFinite(element.currentTime) ? element.currentTime : this.currentTime)
      const resolvedDuration =
        duration ??
        (element && Number.isFinite(element.duration) && element.duration > 0
          ? element.duration
          : this.duration)
      lastPlaybackProgressSaveAt = now
      this.playbackProgress = setPlaybackProgress(
        { ...this.playbackProgress },
        resolvedTrackId,
        resolvedTime,
        resolvedDuration,
        now
      )
      saveToStorage(PLAYBACK_PROGRESS_STORAGE_KEY, this.playbackProgress)
    },

    clearTrackProgress(trackId) {
      if (trackId == null) return
      const id = String(trackId)
      if (!(id in this.playbackProgress)) return
      const next = { ...this.playbackProgress }
      clearPlaybackProgress(next, id)
      this.playbackProgress = next
      saveToStorage(PLAYBACK_PROGRESS_STORAGE_KEY, this.playbackProgress)
    },

    getTrackResumeTime(track, fallbackDuration = 0) {
      const trackId = this.getTrackId(track)
      if (trackId == null) return null
      return getResumeTime(this.playbackProgress, trackId, fallbackDuration)
    },

    async getAudioUrlWithRetry(bvid, maxRetries = 2) {
      const cachedUrl = getCachedAudioUrl(bvid)
      if (cachedUrl) {
        return cachedUrl
      }

      for (let i = 0; i <= maxRetries; i++) {
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 500 * i))
        }

        const url = await bilibiliApi.getAudioUrl(bvid)
        if (url) {
          setCachedAudioUrl(bvid, url)
          return url
        }
      }
      return null
    },

    async startAutoDownloadAndPlay(audio) {
      try {
        const result = await downloadApi.downloadAudio(audio)

        if (result.success && result.taskId) {
          this.pollDownloadStatus(result.taskId, audio)
        } else {
          this.handlePlaybackFailure(audio, { delay: 1500, force: true })
        }
      } catch (error) {
        this.handlePlaybackFailure(audio, { delay: 1500, force: true })
      }
    },

    async pollDownloadStatus(taskId, audio, maxAttempts = 120) {
      let attempts = 0
      const sessionId = this.playbackSessionId

      const poll = async () => {
        if (sessionId !== this.playbackSessionId) {
          return
        }

        attempts++

        if (attempts > maxAttempts) {
          this.handlePlaybackFailure(audio, { delay: 1000, force: true })
          return
        }

        try {
          const result = await downloadApi.getDownloadStatus(taskId)

          if (sessionId !== this.playbackSessionId) {
            return
          }

          const task = result?.data
          const taskStatus = task?.status

          if (taskStatus === 'completed') {
            audio.isDownloaded = true
            audio.downloadUrl = task?.downloadUrl || audio.downloadUrl || audio.audioUrl
            audio.downloadTaskId = taskId
            setTimeout(() => {
              if (sessionId === this.playbackSessionId) {
                this.playAudio(audio, { preserveFailures: true })
              }
            }, 500)

            return
          } else if (taskStatus === 'failed' || taskStatus === 'cancelled') {
            this.handlePlaybackFailure(audio, { delay: 1000, force: true })
            return
          }
        } catch {
          // 轮询失败时忽略，继续下一轮
        }

        setTimeout(poll, 1000)
      }

      poll()
    },

    async playAudio(audio, options = {}) {
      const {
        preserveFailures = false,
        forceProxyMode = null,
        sourceUrlOverride = null,
        refreshDownloadedSource = false,
        addToHistory = true,
        startAt = null,
        autoPlay = true,
        skipAudioCache = false,
        skipPlaybackCache = false,
        fromAutoAdvance = false,
      } = options
      const sessionId = this.playbackSessionId + 1
      this.playbackSessionId = sessionId
      if (autoPlay) {
        ensurePlaybackAudioSession()
      }
      this.handledFailureSessionId = 0
      this.playbackIntent = autoPlay ? 'playing' : 'paused'
      this.pendingBackgroundResume = false
      this.markPlaybackTransition(fromAutoAdvance ? 'auto-advance' : 'play-audio')
      clearPendingAutoAdvanceTimer()
      clearPendingAudioCacheJob()
      clearPendingOnlinePlaybackCacheWarmup()
      const previousTrack = this.currentAudio
      this.recordPlaybackProgress({ force: true, trackId: previousTrack?.id })
      const preparedAudioElement = this.prepareAudioElement({
        // Safari on iPhone can report normal progress while a reused background
        // element has already lost audible output after repeated auto-advances.
        forceNew: isIOSDevice(),
      })
      revokeActiveAudioCacheObjectUrl()
      this.isPlaying = false
      this.currentTime = 0
      this.duration = 0

      if (!preserveFailures) {
        this.resetPlaybackFailureState()
      }

      const shouldLookupDownloadedSource =
        fromAutoAdvance ||
        refreshDownloadedSource ||
        audio?.isDownloaded ||
        Boolean(audio?.downloadTaskId)
      const playbackAudio = await this.promoteTrackForPlayback(audio, {
        forceLookup: refreshDownloadedSource,
        allowLookup: shouldLookupDownloadedSource,
      })
      if (sessionId !== this.playbackSessionId) {
        return
      }

      const nextAudio = { ...(playbackAudio || audio) }
      const shouldSkipBrowserAudioCache = skipAudioCache || (!isIOSDevice() && fromAutoAdvance)
      if (shouldSkipBrowserAudioCache) {
        nextAudio._skipAudioCache = true
      }
      if (skipPlaybackCache) {
        nextAudio._skipPlaybackCache = true
      }
      const onlineTrackLookupId = getOnlineTrackLookupId(nextAudio)
      const pendingOnlineAudioUrlPromise =
        !sourceUrlOverride &&
        onlineTrackLookupId &&
        !nextAudio.isLocal &&
        !nextAudio.isDownloaded &&
        !nextAudio.isCloud
          ? this.prefetchOnlineTrackSource(nextAudio, { maxRetries: 2 })
          : null
      const { getLyricCache } = await import('../utils/lyricCache')
      if (sessionId !== this.playbackSessionId) {
        return
      }

      const localCache = getLyricCache(nextAudio)
      if (localCache && localCache.title) {
        nextAudio.title = localCache.title
        nextAudio.lyricsCache = localCache.lyrics
        if (!nextAudio.artist && localCache.artist) {
          nextAudio.artist = localCache.artist
        }
      }

      this.currentAudio = nextAudio
      this.pendingPlayAudio = null
      this.lastEndedTrackId = null
      this.lastEndedTime = 0
      this.activeProxyMode = null
      configurePlaybackLifecycleHandlers(this)
      configureMediaSessionHandlers(this)
      updateMediaSessionMetadata(this)
      updateMediaSessionPlaybackState(this)

      if (addToHistory) {
        this.addToHistory(nextAudio)
      }

      try {
        let audioUrl = null
        let needsProxy = false
        const shouldPrepareManagedPlayback =
          isIOSDevice() &&
          !sourceUrlOverride &&
          !refreshDownloadedSource &&
          (nextAudio.isDownloaded || nextAudio.isCloud) &&
          !nextAudio.isLocal

        const isLocalTrack =
          nextAudio.isLocal || (nextAudio.id && nextAudio.id.startsWith('local-'))

        if (shouldPrepareManagedPlayback) {
          const preparedManagedTrack = await this.prepareManagedTrackPlayback(nextAudio)

          if (sessionId !== this.playbackSessionId) {
            return
          }

          if (preparedManagedTrack) {
            Object.assign(nextAudio, preparedManagedTrack)
          }
        }

        if (sourceUrlOverride) {
          audioUrl = sourceUrlOverride
        } else if (isLocalTrack) {
          nextAudio.isLocal = true
          audioUrl = await localMusicService.rebuildLocalAudioUrl(nextAudio)

          if (sessionId !== this.playbackSessionId) {
            return
          }

          if (!audioUrl) {
            toastWarning(`歌曲 "${nextAudio.title}" 文件已丢失，请重新导入本地音乐`)
            this.handlePlaybackFailure(nextAudio, { delay: 500 })
            return
          }

          nextAudio.localFileUrl = audioUrl
        } else if (nextAudio.isCloud) {
          const cloudTrackId = nextAudio.cloudTrackId || nextAudio.id
          audioUrl =
            getCloudMusicStreamUrl(cloudTrackId) ||
            nextAudio.streamUrl ||
            nextAudio.audioUrl ||
            null
        } else if (nextAudio.isDownloaded) {
          const resolvedDownloadedTrack = await this.resolveDownloadedTrackSource(nextAudio, {
            forceLookup: refreshDownloadedSource,
          })

          if (sessionId !== this.playbackSessionId) {
            return
          }

          Object.assign(nextAudio, resolvedDownloadedTrack)
          audioUrl = nextAudio.downloadUrl || nextAudio.audioUrl
        } else {
          audioUrl = pendingOnlineAudioUrlPromise
            ? await pendingOnlineAudioUrlPromise
            : await this.getAudioUrlWithRetry(onlineTrackLookupId || nextAudio.id, 2)

          if (sessionId !== this.playbackSessionId) {
            return
          }

          if (!audioUrl) {
            this.handlePlaybackFailure(nextAudio, { reason: 'missing-source', delay: 1000 })
            return
          }

          let cachedOnlineAudio = null
          if (isIOSDevice() && shouldUseAudioCacheForTrack(nextAudio, { sourceUrlOverride })) {
            cachedOnlineAudio = await getCachedAudioObjectUrl(nextAudio, audioUrl)

            if (sessionId !== this.playbackSessionId) {
              cachedOnlineAudio?.url && revokeAudioCacheObjectUrl(cachedOnlineAudio.url)
              return
            }
          }

          if (cachedOnlineAudio?.url) {
            audioUrl = cachedOnlineAudio.url
            activeAudioCacheObjectUrl = cachedOnlineAudio.url
            nextAudio._playedFromAudioCache = true
            nextAudio._audioCacheKey = cachedOnlineAudio.key
            needsProxy = false
          } else if (
            shouldUseDirectOnlineSource(nextAudio, {
              audioUrl,
              forceProxyMode,
              isMobile: isMobileDevice(),
              isIOS: isIOSDevice(),
            })
          ) {
            // 移动端直连 B 站 CDN：绕开服务器出口带宽上限，失败时回退代理
            nextAudio._directSource = true
            needsProxy = false
          } else if (nextAudio.playbackCacheUrl && !nextAudio._skipPlaybackCache) {
            audioUrl = resolveServerStreamUrl(nextAudio.playbackCacheUrl)
            nextAudio.playbackCacheUrl = audioUrl
            nextAudio._playedFromPlaybackCache = true
            needsProxy = false
          } else {
            const playbackCacheRecord = await this.prepareOnlinePlaybackCache(nextAudio, audioUrl, {
              sessionId,
              timeoutMs: fromAutoAdvance
                ? IOS_AUTO_ADVANCE_PLAYBACK_CACHE_TIMEOUT_MS
                : IOS_PLAYBACK_CACHE_TIMEOUT_MS,
              showPreparingToast: !fromAutoAdvance,
              // 任何情况都不等待服务端转码：prepare 已排队，先用流地址开播，
              // 后台自动切歌时尤其不能轮询等待（iOS 后台定时器会被节流）。
              fastFallback: true,
            })

            if (sessionId !== this.playbackSessionId) {
              return
            }

            if (playbackCacheRecord?.streamUrl) {
              audioUrl = resolveServerStreamUrl(playbackCacheRecord.streamUrl)
              nextAudio.playbackCacheUrl = audioUrl
              nextAudio.playbackCacheId = playbackCacheRecord.cacheId || playbackCacheRecord.id
              nextAudio._playedFromPlaybackCache = true
              needsProxy = false
            } else {
              needsProxy = true
            }
          }
        }

        if (!audioUrl) {
          this.handlePlaybackFailure(nextAudio, {
            reason: 'missing-source',
            delay: 1000,
          })
          return
        }

        this.scheduleManagedPlaybackPrefetch(nextAudio)

        if (audioUrl) {
          const proxyMode = this.getResolvedProxyMode(nextAudio, forceProxyMode)
          const proxyRequestMode = proxyMode === 'buffer' ? 'buffer' : 'auto'
          let finalAudioUrl = needsProxy
            ? getAudioProxyUrl(audioUrl, { mode: proxyRequestMode })
            : audioUrl
          this.activeProxyMode = needsProxy ? proxyMode : null
          nextAudio.androidPlaybackUrl = finalAudioUrl

          if (sessionId !== this.playbackSessionId) {
            return
          }

          let playedFromAudioCache = false
          if (
            !nextAudio._playedFromAudioCache &&
            shouldUseAudioCacheForTrack(nextAudio, { sourceUrlOverride }) &&
            finalAudioUrl
          ) {
            const cachedAudio = await getCachedAudioObjectUrl(nextAudio, finalAudioUrl)

            if (sessionId !== this.playbackSessionId) {
              cachedAudio?.url && revokeAudioCacheObjectUrl(cachedAudio.url)
              return
            }

            if (cachedAudio?.url) {
              finalAudioUrl = cachedAudio.url
              activeAudioCacheObjectUrl = cachedAudio.url
              playedFromAudioCache = true
              nextAudio._playedFromAudioCache = true
              nextAudio._audioCacheKey = cachedAudio.key
            }
          }

          const audioElement = preparedAudioElement
          audioElement.loop = this.shouldUseNativeLoop()
          audioElement.autoplay = Boolean(autoPlay)
          audioElement.defaultMuted = false
          audioElement.muted = false
          audioElement.volume = this.volume
          applyPlaybackRateToElement(audioElement, this.playbackRate)
          if (playedFromAudioCache) {
            audioElement.removeAttribute('crossorigin')
          } else if (nextAudio.isCloud || nextAudio.isDownloaded) {
            audioElement.crossOrigin = 'use-credentials'
          } else {
            audioElement.removeAttribute('crossorigin')
          }
          const explicitStartTime = Number.isFinite(startAt) && startAt > 0 ? startAt : null
          const resumeTime =
            explicitStartTime == null && !fromAutoAdvance && !preserveFailures
              ? this.getTrackResumeTime(nextAudio)
              : null
          const effectiveStartTime = explicitStartTime ?? resumeTime
          const hasStartTime = Number.isFinite(effectiveStartTime) && effectiveStartTime > 0
          if (resumeTime != null && autoPlay) {
            toastInfo(`已从 ${formatResumeTime(resumeTime)} 继续播放`)
          }
          const restoreStartTime = () => {
            if (!hasStartTime || sessionId !== this.playbackSessionId) {
              return
            }

            try {
              const nextTime =
                audioElement.duration && Number.isFinite(audioElement.duration)
                  ? Math.min(effectiveStartTime, Math.max(audioElement.duration - 0.25, 0))
                  : effectiveStartTime

              audioElement.currentTime = Math.max(nextTime, 0)
              this.currentTime = audioElement.currentTime
            } catch {}
          }

          if (hasStartTime) {
            audioElement.addEventListener('loadedmetadata', restoreStartTime, {
              once: true,
            })
          }
          audioElement.src = finalAudioUrl
          audioElement.load()

          if (!autoPlay) {
            return
          }

          const playPromise = audioElement.play()

          if (playPromise !== undefined) {
            playPromise
              .then(() => {
                if (sessionId !== this.playbackSessionId || this.audioElement !== audioElement) {
                  return
                }

                restoreStartTime()
                if (!audioElement.paused) {
                  this.isPlaying = true
                }
                this.clearPlaybackTransition()
                updateMediaSessionPlaybackState(this)
                updateMediaSessionPositionState(this, { force: true })
                if (!playedFromAudioCache) {
                  scheduleAudioCacheWrite({
                    audio: nextAudio,
                    sourceUrl: finalAudioUrl,
                    sessionId,
                    getSessionId: () => this.playbackSessionId,
                  })
                }
                this.scheduleOnlinePlaybackCacheWarmup(nextAudio, audioUrl, {
                  sessionId,
                })
              })
              .catch((error) => {
                if (sessionId !== this.playbackSessionId || this.audioElement !== audioElement) {
                  return
                }

                this.clearPlaybackTransition()
                if (error.name === 'NotAllowedError') {
                  this.markPlaybackBlocked(nextAudio, {
                    forceProxyMode: needsProxy ? proxyMode : null,
                    fromAutoAdvance,
                  })

                  if (!isIOSDevice()) {
                    toastInfo('请点击播放按钮开始播放')
                  }
                } else {
                  this.handlePlaybackFailure(nextAudio, {
                    errorCode: audioElement?.error?.code,
                    reason: 'playback-init-failed',
                    delay: 1200,
                  })
                }
              })
          }
        } else {
          this.isPlaying = false
          this.activeProxyMode = null
          this.clearPlaybackTransition()
          updateMediaSessionPlaybackState(this)
        }
      } catch (error) {
        if (sessionId !== this.playbackSessionId) {
          return
        }

        this.clearPlaybackTransition()
        this.handlePlaybackFailure(nextAudio, {
          reason: 'playback-exception',
          delay: 1000,
        })
      }
    },

    pauseAudio() {
      this.playbackIntent = 'paused'
      this.pendingBackgroundResume = false
      this.pendingPlayAudio = null
      this.lastEndedTrackId = null
      this.lastEndedTime = 0
      this.clearPlaybackTransition()
      clearPendingAutoAdvanceTimer()
      clearPendingOnlinePlaybackCacheWarmup()
      if (this.audioElement) {
        this.audioElement.pause()
        this.isPlaying = false
        updateMediaSessionPlaybackState(this)
      }
    },

    resumeAudio({ fromRecovery = false } = {}) {
      this.playbackIntent = 'playing'

      if (this.pendingPlayAudio) {
        const audio = this.pendingPlayAudio
        this.pendingPlayAudio = null
        const forceProxyMode = audio?._proxyMode || null
        const shouldReuseAudioElement = Boolean(audio?._fromAutoAdvance)
        const nextAudio = { ...audio }
        delete nextAudio._proxyMode
        delete nextAudio._fromAutoAdvance
        this.playAudio(nextAudio, {
          forceProxyMode,
          addToHistory: false,
          preserveFailures: true,
          fromAutoAdvance: shouldReuseAudioElement,
        })
        return
      }

      if (this.hasRecentEndedTransition()) {
        this.pendingBackgroundResume = false
        return
      }

      if (this.audioElement) {
        ensurePlaybackAudioSession()
        this.audioElement.defaultMuted = false
        this.audioElement.muted = false
        this.audioElement.volume = this.volume
        applyPlaybackRateToElement(this.audioElement, this.playbackRate)
        this.audioElement
          .play()
          .then(() => {
            this.isPlaying = true
            updateMediaSessionPlaybackState(this)
            updateMediaSessionPositionState(this, { force: true })
          })
          .catch((error) => {
            this.isPlaying = false
            this.pendingBackgroundResume = fromRecovery && isDocumentHidden()
            updateMediaSessionPlaybackState(this)
          })
      }
    },

    stopAudio() {
      clearPendingAutoAdvanceTimer()
      clearPendingAudioCacheJob()
      clearPendingOnlinePlaybackCacheWarmup()
      this.recordPlaybackProgress({ force: true })
      if (managedPlaybackPrefetchTimer) {
        clearTimeout(managedPlaybackPrefetchTimer)
        managedPlaybackPrefetchTimer = null
      }
      this.playbackSessionId += 1
      this.handledFailureSessionId = 0
      this.activeProxyMode = null
      this.pendingPlayAudio = null
      this.pendingBackgroundResume = false
      this.playbackIntent = 'stopped'
      this.clearPlaybackTransition()
      updateMediaSessionPlaybackState(this)

      if (this.audioElement) {
        if (isIOSDevice()) {
          disposeNativeAudioElement(this.audioElement)
          this.audioElement = null
        } else {
          resetNativeAudioElement(this.audioElement)
        }
        revokeActiveAudioCacheObjectUrl()
        this.isPlaying = false
        this.currentTime = 0
        this.duration = 0
        updateMediaSessionPositionState(this, { force: true })
      }
    },

    updateCurrentTime(time) {
      if (this.audioElement) {
        this.audioElement.currentTime = time
        this.currentTime = time
        this.recordPlaybackProgress({ force: true, time })
        updateMediaSessionPositionState(this, { force: true })
      }
    },

    updateDuration(duration) {
      this.duration = duration
      updateMediaSessionPositionState(this, { force: true })
    },

    updateVolume(volume) {
      this.volume = volume
      saveToStorage(VOLUME_STORAGE_KEY, volume)
      if (this.audioElement) {
        this.audioElement.volume = volume
      }
    },

    setPlaybackRate(rate) {
      this.playbackRate = normalizePlaybackRate(rate)
      saveToStorage(PLAYBACK_RATE_STORAGE_KEY, this.playbackRate)
      applyPlaybackRateToElement(this.audioElement, this.playbackRate)
    },

    hydrateScopedData() {
      this.playHistory = loadScopedFromStorage(PLAY_HISTORY_STORAGE_KEY, [])
      this.favorites = loadScopedFromStorage(FAVORITES_STORAGE_KEY, [])
    },

    async addToHistory(audio) {
      this.playHistory = this.playHistory.filter((item) => item.id !== audio.id)
      this.playHistory.unshift({
        ...audio,
        playTime: new Date().toISOString(),
      })
      if (this.playHistory.length > 50) {
        this.playHistory = this.playHistory.slice(0, 50)
      }
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory)

      if (!hasStoredUserInfo()) {
        return
      }

      userDataApi.addPlayHistory(audio).catch((err) => {})
    },

    async clearPlayHistory() {
      this.playHistory = []
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, [])
      markCollectionCleared('playHistory')

      if (!hasStoredUserInfo()) {
        return
      }

      userDataApi.clearPlayHistory().catch((err) => {})
    },

    async removeFromHistory(audioId) {
      this.playHistory = this.playHistory.filter((item) => item.id !== audioId)
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory)
      markItemDeleted('playHistory', audioId)

      if (!hasStoredUserInfo()) {
        if (this.currentAudio && this.currentAudio.id === audioId) {
          this.stopAudio()
          this.currentAudio = null
        }
        return
      }

      userDataApi.removePlayHistory(audioId).catch((err) => {})

      if (this.currentAudio && this.currentAudio.id === audioId) {
        this.stopAudio()
        this.currentAudio = null
      }
    },

    saveLyricsCache(audioId, lyricsData) {
      const normalizedLyrics = normalizeLyricsLines(lyricsData)
      const index = this.playHistory.findIndex((item) => item.id === audioId)
      if (index !== -1) {
        this.playHistory[index] = {
          ...this.playHistory[index],
          lyricsCache: normalizedLyrics,
        }
        saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory)
      }

      if (this.currentAudio && this.currentAudio.id === audioId) {
        this.currentAudio = {
          ...this.currentAudio,
          lyricsCache: normalizedLyrics,
        }
      }
    },

    getLyricsCache(audioId) {
      const historyItem = this.playHistory.find((item) => item.id === audioId)
      return historyItem?.lyricsCache ? normalizeLyricsLines(historyItem.lyricsCache) : null
    },

    setPlayMode(mode) {
      this.playMode = normalizePlayMode(mode)
      saveToStorage(PLAY_MODE_STORAGE_KEY, this.playMode)
      this.syncNativeLoopMode()
    },

    async playNext(options = {}) {
      const { fromPlaybackError = false, fromNativeEnded = false } = options
      const previousPlaybackIntent = this.playbackIntent
      this.markPlaybackTransition(
        fromNativeEnded ? 'native-ended-next' : fromPlaybackError ? 'failure-next' : 'manual-next'
      )
      clearPendingAutoAdvanceTimer()
      clearPendingOnlinePlaybackCacheWarmup()
      this.pendingBackgroundResume = false
      this.pendingPlayAudio = null
      this.playbackIntent = 'playing'
      const nextPlaybackOptions = {
        preserveFailures: fromPlaybackError,
        fromAutoAdvance: fromNativeEnded || fromPlaybackError,
        skipAudioCache: false,
        skipPlaybackCache: false,
        forceProxyMode: null,
      }

      if (!this.currentAudio) {
        this.clearPlaybackTransition()
        this.playbackIntent = previousPlaybackIntent
        return
      }

      if (fromNativeEnded && isIOSDevice()) {
        // 不阻塞自动切歌：预取/缓存准备在后台进行，避免后台定时器被节流时
        // 等待转码导致「进度条在动但没声音」。
        void this.prepareAutoAdvanceCandidates(this.currentAudio).catch(() => {})
        void this.preCacheAutoAdvanceCandidates(this.currentAudio).catch(() => {})
      }

      if (this.playQueue.length > 0) {
        const failedTrackIds = new Set(this.recentFailedTrackIds)
        let nextAudio = null

        while (this.playQueue.length > 0) {
          const candidate = this.playQueue.shift()
          const candidateId = this.getTrackId(candidate)

          if (!fromPlaybackError || !failedTrackIds.has(candidateId)) {
            nextAudio = candidate
            break
          }
        }

        if (nextAudio) {
          savePlayQueueToStorage(this.playQueue)
          this.syncNativeLoopMode()
          await this.playAudio(nextAudio, nextPlaybackOptions)
          return
        }
      }

      const playbackList = this.getPlaybackList()
      if (playbackList.length === 0) {
        if (fromPlaybackError) {
          this.stopAudio()
          toastWarning('没有可播放的下一首，已停止自动切歌')
        } else if (fromNativeEnded) {
          this.playbackIntent = 'stopped'
          this.pendingBackgroundResume = false
          this.clearPlaybackTransition()
          updateMediaSessionPlaybackState(this)
        } else {
          this.clearPlaybackTransition()
          this.playbackIntent = previousPlaybackIntent
        }
        return
      }

      const currentId = this.getTrackId(this.currentAudio)
      const currentIndex = playbackList.findIndex((item) => this.getTrackId(item) === currentId)
      const failedTrackIds = new Set(fromPlaybackError ? this.recentFailedTrackIds : [])
      const canPlayCandidate = (track) => {
        const trackId = this.getTrackId(track)
        if (!trackId) {
          return false
        }

        if (fromPlaybackError && failedTrackIds.has(trackId)) {
          return false
        }

        return true
      }
      const preferPreparedAutoAdvanceCandidates = (tracks) => {
        if (!isIOSDevice() || (!fromNativeEnded && !fromPlaybackError) || !Array.isArray(tracks)) {
          return tracks
        }

        const preparedTracks = tracks.filter(isTrackPreparedForIOSAutoAdvance)
        return preparedTracks.length > 0 ? preparedTracks : tracks
      }
      let nextAudio = null

      switch (this.playMode) {
        case 'single':
          if (!fromPlaybackError) {
            nextAudio = this.currentAudio
            break
          }

          if (currentIndex !== -1) {
            nextAudio = [
              ...playbackList.slice(currentIndex + 1),
              ...playbackList.slice(0, currentIndex),
            ].find(canPlayCandidate)
          } else {
            nextAudio = playbackList.find(canPlayCandidate)
          }
          break
        case 'random':
          {
            const randomPool = playbackList.filter((track) => {
              const trackId = this.getTrackId(track)
              if (!trackId) {
                return false
              }

              if (trackId === currentId && playbackList.length > 1) {
                return false
              }

              return !fromPlaybackError || !failedTrackIds.has(trackId)
            })

            if (randomPool.length > 0) {
              const selectionPool = preferPreparedAutoAdvanceCandidates(randomPool)
              const randomIndex = Math.floor(Math.random() * selectionPool.length)
              nextAudio = selectionPool[randomIndex]
            }
          }
          break
        case 'loop':
          if (currentIndex !== -1) {
            const loopCandidates = [
              ...playbackList.slice(currentIndex + 1),
              ...playbackList.slice(0, currentIndex),
            ].filter(canPlayCandidate)
            nextAudio =
              preferPreparedAutoAdvanceCandidates(loopCandidates)[0] ||
              (playbackList.length === 1 && canPlayCandidate(this.currentAudio)
                ? this.currentAudio
                : null)
          } else {
            nextAudio = playbackList.find(canPlayCandidate)
          }
          break
        case 'sequence':
        default:
          if (currentIndex !== -1) {
            const sequenceCandidates = playbackList.slice(currentIndex + 1).filter(canPlayCandidate)
            nextAudio = preferPreparedAutoAdvanceCandidates(sequenceCandidates)[0] || null
          } else {
            nextAudio = playbackList.find(canPlayCandidate)
          }
          break
      }

      if (!nextAudio) {
        if (fromPlaybackError) {
          this.stopAudio()
          toastWarning('连续播放失败，已停止自动切歌')
        } else if (fromNativeEnded) {
          this.playbackIntent = 'stopped'
          this.pendingBackgroundResume = false
          this.clearPlaybackTransition()
          updateMediaSessionPlaybackState(this)
        } else {
          this.clearPlaybackTransition()
          this.playbackIntent = previousPlaybackIntent
        }
        return
      }

      await this.playAudio(nextAudio, nextPlaybackOptions)
    },

    async playPrevious() {
      if (!this.currentAudio) return
      const previousPlaybackIntent = this.playbackIntent
      this.markPlaybackTransition('manual-previous')
      this.playbackIntent = 'playing'

      const playbackList = this.getPlaybackList()
      if (playbackList.length === 0) {
        this.clearPlaybackTransition()
        this.playbackIntent = previousPlaybackIntent
        return
      }
      const currentId = this.getTrackId(this.currentAudio)
      const currentIndex = playbackList.findIndex((item) => this.getTrackId(item) === currentId)
      let previousAudio = null

      switch (this.playMode) {
        case 'single':
          previousAudio = this.currentAudio
          break
        case 'random':
          previousAudio = playbackList[Math.floor(Math.random() * playbackList.length)]
          break
        case 'loop':
          if (currentIndex !== -1) {
            const previousTracks = [...playbackList.slice(0, currentIndex)].reverse()
            previousAudio = previousTracks[0] || playbackList[playbackList.length - 1]
          }
          break
        case 'sequence':
        default:
          if (currentIndex !== -1) {
            if (currentIndex > 0) {
              previousAudio = playbackList[currentIndex - 1]
            }
          }
          break
      }

      if (previousAudio) {
        await this.playAudio(previousAudio)
      } else {
        this.clearPlaybackTransition()
        this.playbackIntent = previousPlaybackIntent
      }
    },

    async playSpecific(audio) {
      await this.playAudio(audio)
    },

    setPlaylist(tracks) {
      const nextContext = normalizePlaybackContext(tracks)
      const previousContext = this.playContext
      const sameOrder =
        nextContext.length === previousContext.length &&
        nextContext.every((track, index) => {
          const previous = previousContext[index]
          return track === previous || String(track?.id) === String(previous?.id)
        })
      this.playContext = nextContext
      this.syncNativeLoopMode()
      if (sameOrder) {
        return
      }
      this.scheduleManagedPlaybackPrefetch(null, 2)
      if (!hasSameTrackIds(previousContext, nextContext)) {
        void this.refreshPlaybackContextDownloadSources().catch(() => {})
      }
    },

    setPlayList(tracks) {
      this.setPlaylist(tracks)
    },

    // 排序模式切换时：若当前播放上下文就是同一批曲目，则原地同步为新顺序
    // （避免在列表里按歌名/作者排序后，自动切歌仍按旧顺序）
    syncPlaybackContextOrder(tracks = []) {
      if (!Array.isArray(tracks) || tracks.length === 0) {
        return false
      }
      if (!hasSameTrackIds(this.playContext, tracks)) {
        return false
      }
      this.playContext = normalizePlaybackContext(tracks)
      this.syncNativeLoopMode()
      return true
    },

    setCurrentAudio(audio) {
      this.currentAudio = audio ? { ...audio } : null
      if (this.currentAudio) {
        configurePlaybackLifecycleHandlers(this)
        configureMediaSessionHandlers(this)
        updateMediaSessionMetadata(this)
      }
    },

    async play(options = {}) {
      if (this.currentAudio) {
        await this.playAudio(this.currentAudio, options)
      }
    },

    addToFavorites(audio) {
      if (!this.favoriteIdSet.has(audio.id)) {
        this.favorites.unshift({
          ...audio,
          favoriteTime: new Date().toISOString(),
        })
        saveScopedToStorage(FAVORITES_STORAGE_KEY, this.favorites)

        toastSuccess(`已收藏 ${audio.title}`)

        if (!hasStoredUserInfo()) {
          return
        }

        userDataApi
          .updateFavorites(this.favorites)
          .then(() => {})
          .catch(() => {})
      }
    },

    removeFromFavorites(audioId) {
      const audio = this.favorites.find((item) => item.id === audioId)
      const title = audio?.title || '该歌曲'

      this.favorites = this.favorites.filter((item) => item.id !== audioId)
      saveScopedToStorage(FAVORITES_STORAGE_KEY, this.favorites)
      markItemDeleted('favorites', audioId)

      toastInfo(`已取消收藏: ${title}`)

      if (!hasStoredUserInfo()) {
        return
      }

      userDataApi
        .removeFavorite(audioId)
        .then(() => {})
        .catch(() => {})
    },

    toggleFavorite(audio) {
      if (this.favoriteIdSet.has(audio.id)) {
        this.removeFromFavorites(audio.id)
        return false
      } else {
        this.addToFavorites(audio)
        return true
      }
    },

    isFavorite(audioId) {
      return this.favoriteIdSet.has(audioId)
    },

    clearFavorites() {
      this.favorites = []
      saveScopedToStorage(FAVORITES_STORAGE_KEY, [])
      markCollectionCleared('favorites')

      if (!hasStoredUserInfo()) {
        return
      }

      userDataApi.clearFavorites().catch((err) => {})
    },
  },
})
