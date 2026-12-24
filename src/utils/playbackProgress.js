export const PLAYBACK_PROGRESS_STORAGE_KEY = 'bili-audio-progress'

// 少于这个秒数不值得续播，直接从头开始
export const MIN_RESUME_SECONDS = 5
// 距离结尾太近视为已听完，不再续播
export const RESUME_END_GAP_SECONDS = 5
// 最多记住多少首歌的进度
export const MAX_PROGRESS_ENTRIES = 60

export const sanitizeProgressMap = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {}
  }
  const result = {}
  Object.keys(raw).forEach((trackId) => {
    const entry = raw[trackId]
    if (!entry || typeof entry !== 'object') return
    const time = Number(entry.t)
    if (!Number.isFinite(time) || time < 0) return
    const duration = Number(entry.d)
    result[String(trackId)] = {
      t: time,
      d: Number.isFinite(duration) && duration > 0 ? duration : 0,
      at: Number(entry.at) || 0,
    }
  })
  return result
}

const pruneProgressMap = (map) => {
  const ids = Object.keys(map)
  if (ids.length <= MAX_PROGRESS_ENTRIES) return map
  ids
    .sort((a, b) => (map[a].at || 0) - (map[b].at || 0))
    .slice(0, ids.length - MAX_PROGRESS_ENTRIES)
    .forEach((id) => {
      delete map[id]
    })
  return map
}

export const shouldResumeProgress = (entry, fallbackDuration = 0) => {
  if (!entry) return false
  if (!Number.isFinite(entry.t) || entry.t < MIN_RESUME_SECONDS) return false
  const duration = Number.isFinite(entry.d) && entry.d > 0 ? entry.d : fallbackDuration
  if (Number.isFinite(duration) && duration > 0 && entry.t >= duration - RESUME_END_GAP_SECONDS) {
    return false
  }
  return true
}

export const getResumeTime = (map, trackId, fallbackDuration = 0) => {
  if (!map || trackId == null) return null
  const entry = map[String(trackId)]
  if (!shouldResumeProgress(entry, fallbackDuration)) return null
  return entry.t
}

export const setPlaybackProgress = (map, trackId, time, duration, now = Date.now()) => {
  const safeMap = map && typeof map === 'object' ? map : {}
  if (trackId == null) return safeMap
  const id = String(trackId)
  const t = Number(time)
  const d = Number(duration)
  const fallback = Number.isFinite(d) && d > 0 ? d : 0
  const candidate = { t: Number.isFinite(t) && t > 0 ? t : 0, d: fallback, at: now }
  if (!shouldResumeProgress(candidate, fallback)) {
    delete safeMap[id]
    return safeMap
  }
  safeMap[id] = candidate
  pruneProgressMap(safeMap)
  return safeMap
}

export const clearPlaybackProgress = (map, trackId) => {
  const safeMap = map && typeof map === 'object' ? map : {}
  if (trackId != null) {
    delete safeMap[String(trackId)]
  }
  return safeMap
}

export const formatResumeTime = (seconds) => {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0))
  const minutes = Math.floor(safe / 60)
  const rest = String(safe % 60).padStart(2, '0')
  return `${minutes}:${rest}`
}
