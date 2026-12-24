// 设置数据导入/导出：把用户本地数据（历史、歌单、收藏、下载记录、播放队列、主题与偏好）打包成 JSON，或从 JSON 恢复
import {
  getSyncState,
  writeSyncState,
  mergeSyncState,
  normalizeSyncStateData,
  normalizeSyncMeta,
  getCurrentSyncUserId,
  getScopedStorageKey,
  PLAY_HISTORY_STORAGE_KEY,
  PLAYLISTS_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  DOWNLOADS_STORAGE_KEY,
} from './syncData.js'

export const BACKUP_APP_ID = 'omni-tune'
export const BACKUP_SCHEMA_VERSION = 1

const PREF_STORAGE_KEYS = [
  'bili-audio-play-queue',
  'bili-audio-progress',
  'theme-mode',
  'theme',
  'theme-follow-cover',
  'lyrics-offset-ms',
  'lyrics-show-translation',
  'bili-audio-volume',
  'bili-audio-play-mode',
  'bili-audio-playback-rate',
]

const SEARCH_HISTORY_STORAGE_KEY = 'search-history'
const SEARCH_HISTORY_LIMIT = 20

const normalizeSearchHistory = (value) => {
  const list = Array.isArray(value) ? value : []
  const seen = new Set()
  const result = []
  list.forEach((item) => {
    const text = String(item ?? '').trim()
    if (!text || seen.has(text)) return
    seen.add(text)
    result.push(text)
  })
  return result.slice(0, SEARCH_HISTORY_LIMIT)
}

const readSearchHistory = (userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') return []
  const raw = localStorage.getItem(getScopedStorageKey(SEARCH_HISTORY_STORAGE_KEY, userId))
  if (raw == null) return []
  try {
    return normalizeSearchHistory(JSON.parse(raw))
  } catch {
    return []
  }
}

const writeSearchHistory = (list, userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(
      getScopedStorageKey(SEARCH_HISTORY_STORAGE_KEY, userId),
      JSON.stringify(normalizeSearchHistory(list))
    )
  } catch {
    // 忽略写入失败（配额或隐私模式）
  }
}

const safeRead = (key, fallback = null) => {
  if (typeof localStorage === 'undefined') return fallback
  const raw = localStorage.getItem(key)
  if (raw == null) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export const buildBackupPayload = () => {
  const state = getSyncState()
  const preferences = {}
  PREF_STORAGE_KEYS.forEach((key) => {
    const value = safeRead(key, null)
    if (value != null) preferences[key] = value
  })

  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      playHistory: state.playHistory || [],
      playlists: state.playlists || [],
      favorites: state.favorites || [],
      downloads: state.downloads || [],
      lyricCaches: state.lyricCaches || [],
      searchHistory: readSearchHistory(),
    },
    preferences,
  }
}

export const serializeBackupPayload = (payload = buildBackupPayload()) =>
  JSON.stringify(payload, null, 2)

export const parseBackupText = (text = '') => {
  if (!text || typeof text !== 'string') {
    return { ok: false, error: '文件内容为空' }
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: '不是有效的 JSON 文件' }
  }
  if (!parsed || typeof parsed !== 'object' || parsed.app !== BACKUP_APP_ID) {
    return { ok: false, error: '不是 Omni-Tune 导出的备份文件' }
  }
  if (!parsed.data || typeof parsed.data !== 'object') {
    return { ok: false, error: '备份文件缺少 data 字段' }
  }
  return { ok: true, payload: parsed }
}

export const summarizeBackupPayload = (payload) => {
  const data = payload?.data || {}
  const preferences = payload?.preferences || {}
  return {
    playHistory: Array.isArray(data.playHistory) ? data.playHistory.length : 0,
    playlists: Array.isArray(data.playlists) ? data.playlists.length : 0,
    favorites: Array.isArray(data.favorites) ? data.favorites.length : 0,
    downloads: Array.isArray(data.downloads) ? data.downloads.length : 0,
    searchHistory: Array.isArray(data.searchHistory) ? data.searchHistory.length : 0,
    playQueue: Array.isArray(preferences['bili-audio-play-queue'])
      ? preferences['bili-audio-play-queue'].length
      : 0,
    exportedAt: payload?.exportedAt || '',
  }
}

export const applyBackupPayload = (payload, { userId, mode = 'replace' } = {}) => {
  if (typeof localStorage === 'undefined') {
    return { ok: false, error: '当前环境不支持本地存储' }
  }
  const incomingState = normalizeSyncStateData({
    syncMeta: normalizeSyncMeta({}),
    playHistory: payload?.data?.playHistory,
    playlists: payload?.data?.playlists,
    favorites: payload?.data?.favorites,
    downloads: payload?.data?.downloads,
    lyricCaches: payload?.data?.lyricCaches,
  })

  const normalizedState =
    mode === 'merge'
      ? mergeSyncState(normalizeSyncStateData(getSyncState(userId)), incomingState, userId)
      : incomingState

  writeSyncState(normalizedState, userId)

  const incomingSearchHistory = normalizeSearchHistory(payload?.data?.searchHistory)
  if (incomingSearchHistory.length > 0) {
    const nextSearchHistory =
      mode === 'merge'
        ? normalizeSearchHistory([...readSearchHistory(userId), ...incomingSearchHistory])
        : incomingSearchHistory
    writeSearchHistory(nextSearchHistory, userId)
  }

  const preferences = payload?.preferences || {}
  PREF_STORAGE_KEYS.forEach((key) => {
    if (!(key in preferences)) return
    const value = preferences[key]
    if (value == null) return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // 忽略写入失败（配额或隐私模式）
    }
  })

  return {
    ok: true,
    mode,
    summary: summarizeBackupPayload(payload),
    syncKeys: [
      PLAY_HISTORY_STORAGE_KEY,
      PLAYLISTS_STORAGE_KEY,
      FAVORITES_STORAGE_KEY,
      DOWNLOADS_STORAGE_KEY,
    ],
  }
}
