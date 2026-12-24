export const PLAYBACK_CACHE_READY_STORAGE_KEY = 'omni-tune-playback-cache-ready'
export const PLAYBACK_CACHE_READY_MAX_ENTRIES = 128
export const PLAYBACK_CACHE_READY_TTL_MS = 30 * 60 * 1000

const getDefaultStorage = () => {
  try {
    if (typeof sessionStorage === 'undefined') {
      return null
    }
    return sessionStorage
  } catch {
    return null
  }
}

const sanitizeEntry = (value) => {
  if (!value || typeof value !== 'object') {
    return null
  }
  const timestamp = Number(value.timestamp)
  const record = value.record
  if (!Number.isFinite(timestamp) || !record || typeof record !== 'object') {
    return null
  }
  if (!record.streamUrl || typeof record.streamUrl !== 'string') {
    return null
  }
  return { timestamp, record }
}

export const prunePlaybackCacheReadyEntries = (
  entries,
  {
    ttlMs = PLAYBACK_CACHE_READY_TTL_MS,
    now = Date.now(),
    maxEntries = PLAYBACK_CACHE_READY_MAX_ENTRIES,
  } = {}
) => {
  const valid = []
  if (Array.isArray(entries)) {
    entries.forEach((item) => {
      if (!Array.isArray(item) || item.length < 2 || !item[0]) return
      const sanitized = sanitizeEntry(item[1])
      if (!sanitized) return
      if (now - sanitized.timestamp > ttlMs) return
      valid.push([item[0], sanitized])
    })
  } else if (entries && typeof entries.forEach === 'function') {
    entries.forEach((entry, key) => {
      if (!key) return
      const sanitized = sanitizeEntry(entry)
      if (!sanitized) return
      if (now - sanitized.timestamp > ttlMs) return
      valid.push([key, sanitized])
    })
  }
  valid.sort((a, b) => a[1].timestamp - b[1].timestamp)
  return valid.slice(Math.max(0, valid.length - maxEntries))
}

export const loadPlaybackCacheReadyEntries = ({
  storage = getDefaultStorage(),
  ttlMs = PLAYBACK_CACHE_READY_TTL_MS,
  now = Date.now(),
} = {}) => {
  if (!storage) return []
  try {
    const raw = storage.getItem(PLAYBACK_CACHE_READY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return prunePlaybackCacheReadyEntries(parsed, { ttlMs, now })
  } catch {
    return []
  }
}

export const savePlaybackCacheReadyEntries = (
  entries,
  { storage = getDefaultStorage(), ttlMs = PLAYBACK_CACHE_READY_TTL_MS, now = Date.now() } = {}
) => {
  if (!storage) return
  try {
    const pruned = prunePlaybackCacheReadyEntries(entries, { ttlMs, now })
    if (pruned.length === 0) {
      storage.removeItem(PLAYBACK_CACHE_READY_STORAGE_KEY)
      return
    }
    storage.setItem(PLAYBACK_CACHE_READY_STORAGE_KEY, JSON.stringify(pruned))
  } catch {
    // 存储失败（配额/隐私模式）时忽略，内存缓存仍生效
  }
}

export const hydratePlaybackCacheReadyMap = (map, options = {}) => {
  if (!map) return 0
  const entries = loadPlaybackCacheReadyEntries(options)
  entries.forEach(([key, entry]) => {
    map.set(key, entry)
  })
  return entries.length
}
