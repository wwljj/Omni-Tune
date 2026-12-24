const DB_NAME = 'omni-tune-audio-cache'
const DB_VERSION = 2
const TRACK_STORE = 'tracks'
const MAX_CACHE_BYTES = 512 * 1024 * 1024
const MAX_ENTRY_BYTES = 220 * 1024 * 1024
const CACHE_READ_TIMEOUT_MS = 350

let databasePromise = null

const isBrowser = () => typeof window !== 'undefined' && typeof indexedDB !== 'undefined'

const toSafeString = (value) => (value == null || value === '' ? '' : String(value).trim())

const collectUniqueStrings = (values = []) => {
  const result = []
  const seen = new Set()

  values.forEach((value) => {
    const text = toSafeString(value)
    if (!text || seen.has(text)) {
      return
    }

    seen.add(text)
    result.push(text)
  })

  return result
}

const stripDownloadedPrefix = (value = '') => {
  const text = toSafeString(value)
  return text.startsWith('downloaded_') ? text.slice('downloaded_'.length) : text
}

const hashString = (value = '') => {
  let hash = 5381
  const text = String(value)

  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 33) ^ text.charCodeAt(index)
  }

  return (hash >>> 0).toString(36)
}

const resolveSourceUrl = (sourceUrl = '') => {
  const rawUrl = toSafeString(sourceUrl)
  if (!rawUrl || /^(blob|data|file):/i.test(rawUrl)) {
    return ''
  }

  try {
    return new URL(rawUrl, window.location.origin).toString()
  } catch {
    return ''
  }
}

const createTitleKey = (track = {}) => {
  const title = toSafeString(track.title || track.name).toLowerCase()
  const artist = toSafeString(
    track.artist || track.author || track.uploader || track.singer
  ).toLowerCase()
  const duration = Math.round(Number(track.duration || track.durationMs) || 0)

  if (!title) {
    return ''
  }

  return hashString(`${title}::${artist}::${duration}`)
}

const createSourceHash = (sourceUrl = '') => {
  const normalizedUrl = resolveSourceUrl(sourceUrl)
  return normalizedUrl ? hashString(normalizedUrl) : ''
}

const getStableTrackTokens = (track = {}) =>
  collectUniqueStrings([
    track.bvid,
    track.audioId,
    stripDownloadedPrefix(track.id),
    track.cloudTrackId,
    track.id,
  ])

export const getAudioCacheKeys = (track = {}, sourceUrl = '') => {
  if (!track || track.isLocal) {
    return []
  }

  const keys = []
  const stableTokens = getStableTrackTokens(track)

  if (track.isCloud) {
    const cloudId = toSafeString(track.cloudTrackId || track.id)
    if (cloudId) {
      keys.push(`cloud:${cloudId}`)
    }
  } else {
    stableTokens.forEach((token) => {
      keys.push(`track:${token}`)
    })

    if (!stableTokens.length) {
      const titleKey = createTitleKey(track)
      if (titleKey) {
        keys.push(`title:${titleKey}`)
      }
    }
  }

  if (track.isDownloaded) {
    collectUniqueStrings([track.downloadTaskId, track.audioId, track.id]).forEach((token) => {
      keys.push(`download:${token}`)
    })
  } else if (!track.isCloud) {
    collectUniqueStrings([track.bvid, track.audioId, track.id]).forEach((token) => {
      keys.push(`online:${token}`)
    })
  }

  const sourceHash = createSourceHash(sourceUrl)
  if (sourceHash) {
    keys.push(`url:${sourceHash}`)
  }

  return collectUniqueStrings(keys)
}

export const isAudioCacheSupported = () =>
  isBrowser() &&
  typeof fetch === 'function' &&
  typeof URL !== 'undefined' &&
  typeof URL.createObjectURL === 'function'

export const getAudioCacheKey = (track = {}, sourceUrl = '') => {
  return getAudioCacheKeys(track, sourceUrl)[0] || ''
}

const openDatabase = () => {
  if (!isAudioCacheSupported()) {
    return Promise.reject(new Error('Audio cache is not supported'))
  }

  if (databasePromise) {
    return databasePromise
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      const store = db.objectStoreNames.contains(TRACK_STORE)
        ? request.transaction.objectStore(TRACK_STORE)
        : db.createObjectStore(TRACK_STORE, { keyPath: 'key' })

      if (!store.indexNames.contains('lastAccessed')) {
        store.createIndex('lastAccessed', 'lastAccessed')
      }

      if (!store.indexNames.contains('trackId')) {
        store.createIndex('trackId', 'trackId')
      }

      if (!store.indexNames.contains('stableId')) {
        store.createIndex('stableId', 'stableId')
      }

      if (!store.indexNames.contains('titleKey')) {
        store.createIndex('titleKey', 'titleKey')
      }

      if (!store.indexNames.contains('sourceHash')) {
        store.createIndex('sourceHash', 'sourceHash')
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Audio cache database open failed'))
  })

  return databasePromise
}

const requestToPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const withTimeout = (promise, timeoutMs, fallbackValue = null) =>
  Promise.race([
    promise,
    new Promise((resolve) => {
      setTimeout(() => resolve(fallbackValue), timeoutMs)
    }),
  ])

const getStore = async (mode = 'readonly') => {
  const db = await openDatabase()
  return db.transaction(TRACK_STORE, mode).objectStore(TRACK_STORE)
}

const getEntry = async (key) => {
  if (!key) {
    return null
  }

  const store = await getStore('readonly')
  return (await requestToPromise(store.get(key))) || null
}

const getEntryByIndex = async (indexName, value) => {
  if (!indexName || !value) {
    return null
  }

  try {
    const store = await getStore('readonly')
    if (!store.indexNames.contains(indexName)) {
      return null
    }

    return (await requestToPromise(store.index(indexName).get(value))) || null
  } catch {
    return null
  }
}

const getEntryByKeys = async (keys = []) => {
  for (const key of keys) {
    const entry = await getEntry(key)
    if (entry) {
      return entry
    }
  }

  return null
}

const getEntryByTrackMetadata = async (track = {}, sourceUrl = '') => {
  const stableTokens = getStableTrackTokens(track)
  for (const token of stableTokens) {
    const entry =
      (await getEntryByIndex('stableId', token)) || (await getEntryByIndex('trackId', token))
    if (entry) {
      return entry
    }
  }

  const titleKey = createTitleKey(track)
  if (titleKey) {
    const entry = await getEntryByIndex('titleKey', titleKey)
    if (entry) {
      return entry
    }
  }

  const sourceHash = createSourceHash(sourceUrl)
  return sourceHash ? await getEntryByIndex('sourceHash', sourceHash) : null
}

const findExistingCacheEntry = async (track = {}, sourceUrl = '') => {
  const directEntry = await getEntryByKeys(getAudioCacheKeys(track, sourceUrl))
  if (directEntry) {
    return directEntry
  }

  return getEntryByTrackMetadata(track, sourceUrl)
}

const putEntry = async (entry) => {
  const store = await getStore('readwrite')
  await requestToPromise(store.put(entry))
}

export const deleteAudioCacheEntry = async (key) => {
  if (!key) {
    return false
  }

  try {
    const store = await getStore('readwrite')
    await requestToPromise(store.delete(key))
    return true
  } catch {
    return false
  }
}

const getAllEntries = async () => {
  try {
    const store = await getStore('readonly')
    return (await requestToPromise(store.getAll())) || []
  } catch {
    return []
  }
}

const isLikelyAudioResponse = (contentType = '') => {
  const normalizedType = String(contentType || '').toLowerCase()
  if (!normalizedType) {
    return true
  }

  return (
    normalizedType.startsWith('audio/') ||
    normalizedType.includes('mpegurl') ||
    normalizedType.includes('mp4') ||
    normalizedType.includes('octet-stream')
  )
}

const shouldSkipBackgroundCacheForConnection = () => {
  const connection =
    typeof navigator !== 'undefined'
      ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
      : null

  if (!connection) {
    return false
  }

  return (
    connection.saveData ||
    connection.effectiveType === 'slow-2g' ||
    connection.effectiveType === '2g'
  )
}

const enforceCacheLimit = async (incomingSize = 0) => {
  const entries = await getAllEntries()
  let totalBytes = entries.reduce((total, entry) => total + (Number(entry?.size) || 0), 0)

  if (totalBytes + incomingSize <= MAX_CACHE_BYTES) {
    return
  }

  const removableEntries = entries
    .filter((entry) => entry?.key)
    .sort(
      (left, right) =>
        (Number(left.lastAccessed) || Number(left.createdAt) || 0) -
        (Number(right.lastAccessed) || Number(right.createdAt) || 0)
    )

  for (const entry of removableEntries) {
    if (totalBytes + incomingSize <= MAX_CACHE_BYTES) {
      break
    }

    await deleteAudioCacheEntry(entry.key)
    totalBytes -= Number(entry.size) || 0
  }
}

export const getCachedAudioObjectUrl = async (track = {}, sourceUrl = '') => {
  const key = getAudioCacheKey(track, sourceUrl)
  if (!key) {
    return null
  }

  try {
    const entry = await withTimeout(
      findExistingCacheEntry(track, sourceUrl),
      CACHE_READ_TIMEOUT_MS,
      null
    )
    if (!entry?.blob || !entry?.size) {
      return null
    }

    const blob =
      entry.blob instanceof Blob
        ? entry.blob
        : new Blob([entry.blob], { type: entry.contentType || 'audio/mpeg' })
    const url = URL.createObjectURL(blob)

    void putEntry({
      ...entry,
      lastAccessed: Date.now(),
    }).catch(() => {})

    return {
      key: entry.key || key,
      url,
      size: entry.size,
      contentType: entry.contentType || blob.type || 'audio/mpeg',
    }
  } catch {
    return null
  }
}

export const revokeAudioCacheObjectUrl = (url) => {
  if (!url || !String(url).startsWith('blob:')) {
    return
  }

  try {
    URL.revokeObjectURL(url)
  } catch {}
}

export const cacheAudioInBackground = async (
  track = {},
  sourceUrl = '',
  { signal = null } = {}
) => {
  const normalizedUrl = resolveSourceUrl(sourceUrl)
  const key = getAudioCacheKey(track, normalizedUrl)

  if (!key || !normalizedUrl || !isAudioCacheSupported()) {
    return { cached: false, reason: 'unsupported' }
  }

  if (shouldSkipBackgroundCacheForConnection()) {
    return { cached: false, key, reason: 'network-limited' }
  }

  if (await findExistingCacheEntry(track, normalizedUrl)) {
    return { cached: true, key, reason: 'exists' }
  }

  const response = await fetch(normalizedUrl, {
    credentials: 'include',
    signal,
    headers: {
      Accept: 'audio/*,*/*;q=0.8',
    },
  })

  if (!response.ok) {
    return { cached: false, key, reason: 'bad-response' }
  }

  const contentType = response.headers.get('content-type') || ''
  if (!isLikelyAudioResponse(contentType)) {
    return { cached: false, key, reason: 'not-audio' }
  }

  const contentLength = Number(response.headers.get('content-length') || 0)
  if (contentLength > MAX_ENTRY_BYTES) {
    return { cached: false, key, reason: 'too-large' }
  }

  const blob = await response.blob()
  if (!blob.size || blob.size > MAX_ENTRY_BYTES) {
    return { cached: false, key, reason: 'too-large' }
  }

  await enforceCacheLimit(blob.size)

  const now = Date.now()
  const stableId = getStableTrackTokens(track)[0] || ''
  await putEntry({
    key,
    blob,
    size: blob.size,
    contentType: blob.type || contentType || 'audio/mpeg',
    sourceUrl: normalizedUrl,
    sourceHash: createSourceHash(normalizedUrl),
    title: toSafeString(track.title),
    artist: toSafeString(track.artist || track.author || track.uploader),
    titleKey: createTitleKey(track),
    stableId,
    trackId: toSafeString(track.id || track.audioId || track.bvid || stableId),
    createdAt: now,
    lastAccessed: now,
  })

  await enforceCacheLimit()

  return { cached: true, key, size: blob.size }
}

export const clearAudioCache = async () => {
  try {
    const store = await getStore('readwrite')
    await requestToPromise(store.clear())
    return true
  } catch {
    return false
  }
}

export const getCachedAudioCacheTokens = async () => {
  const entries = await getAllEntries()
  const tokens = new Set()
  const fields = ['stableId', 'trackId', 'titleKey', 'key']

  entries.forEach((entry) => {
    if (!entry) return
    fields.forEach((field) => {
      const value = toSafeString(entry[field])
      if (value) tokens.add(value)
    })
  })

  return tokens
}

export const getAudioCacheStats = async () => {
  const entries = await getAllEntries()
  return entries.reduce(
    (stats, entry) => ({
      count: stats.count + 1,
      size: stats.size + (Number(entry?.size) || 0),
      maxSize: MAX_CACHE_BYTES,
    }),
    {
      count: 0,
      size: 0,
      maxSize: MAX_CACHE_BYTES,
    }
  )
}
