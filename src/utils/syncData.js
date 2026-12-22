import {
  readScheduledStorageRaw,
  scheduleStorageJSONWrite,
  scheduleStorageRemove,
} from './storageScheduler'
import { getStoredUserId } from './userInfoStorage'
import {
  getLyricCachesForSync,
  normalizeLyricCacheSyncItem,
  writeLyricCachesFromSync,
} from './lyricCache'

export const PLAY_HISTORY_STORAGE_KEY = 'bili-audio-play-history'
export const PLAYLISTS_STORAGE_KEY = 'bili-audio-playlists'
export const FAVORITES_STORAGE_KEY = 'bili-audio-favorites'
export const DOWNLOADS_STORAGE_KEY = 'bili-audio-downloads'
export const SYNC_META_STORAGE_KEY = 'bili-audio-sync-meta'
export const GUEST_SYNC_SCOPE = 'guest'

const DOWNLOAD_STATUS_PRIORITY = {
  completed: 5,
  downloading: 4,
  waiting: 3,
  failed: 2,
  cancelled: 1,
}

const SYNC_COLLECTION_KEYS = [
  'playHistory',
  'playlists',
  'favorites',
  'downloads',
  'lyricCaches',
]

const SCOPED_SYNC_STORAGE_KEYS = [
  PLAY_HISTORY_STORAGE_KEY,
  PLAYLISTS_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  DOWNLOADS_STORAGE_KEY,
  SYNC_META_STORAGE_KEY,
]
const SCOPED_STORAGE_PARSE_CACHE = new Map()
let hasCheckedLegacySyncStorage = false

const toArray = (value) => (Array.isArray(value) ? value : [])

const createCollectionRecord = (factory) =>
  SYNC_COLLECTION_KEYS.reduce((record, key) => {
    record[key] = factory(key)
    return record
  }, {})

const safeParseArray = (rawValue) => {
  if (!rawValue) {
    return []
  }

  try {
    const parsed = JSON.parse(rawValue)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const safeParseObject = (rawValue) => {
  if (!rawValue) {
    return {}
  }

  try {
    const parsed = JSON.parse(rawValue)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {}
  } catch {
    return {}
  }
}

const parseStoredUserInfo = (userInfo) => {
  if (!userInfo) {
    return null
  }

  if (typeof userInfo === 'object') {
    return userInfo
  }

  try {
    return JSON.parse(userInfo)
  } catch {
    return null
  }
}

export const getCurrentSyncUserId = () => {
  const userId = getStoredUserId()
  return userId || null
}

export const getSyncScope = (userId = getCurrentSyncUserId()) =>
  userId == null || userId === '' ? GUEST_SYNC_SCOPE : String(userId)

export const getScopedStorageKey = (
  baseKey,
  userId = getCurrentSyncUserId()
) => `${baseKey}::${getSyncScope(userId)}`

const migrateLegacySyncStorage = (userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  if (hasCheckedLegacySyncStorage) {
    return
  }

  const hasLegacyData = SCOPED_SYNC_STORAGE_KEYS.some((key) =>
    localStorage.getItem(key)
  )

  if (!hasLegacyData) {
    hasCheckedLegacySyncStorage = true
    return
  }

  SCOPED_SYNC_STORAGE_KEYS.forEach((baseKey) => {
    const scopedKey = getScopedStorageKey(baseKey, userId)

    if (localStorage.getItem(scopedKey) == null) {
      const legacyValue = localStorage.getItem(baseKey)
      if (legacyValue != null) {
        localStorage.setItem(scopedKey, legacyValue)
      }
    }

    localStorage.removeItem(baseKey)
  })

  hasCheckedLegacySyncStorage = true
}

const readScopedRawValue = (baseKey, userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return null
  }

  const scopedKey = getScopedStorageKey(baseKey, userId)
  const pendingValue = readScheduledStorageRaw(scopedKey)
  if (pendingValue !== undefined) {
    return pendingValue
  }

  migrateLegacySyncStorage(userId)

  const scheduledValue = readScheduledStorageRaw(scopedKey)
  if (scheduledValue !== undefined) {
    return scheduledValue
  }

  return localStorage.getItem(scopedKey)
}

export const readScopedStorageItem = (
  baseKey,
  fallback = null,
  userId = getCurrentSyncUserId()
) => {
  const scopedKey = getScopedStorageKey(baseKey, userId)
  const rawValue = readScopedRawValue(baseKey, userId)

  if (rawValue == null) {
    SCOPED_STORAGE_PARSE_CACHE.delete(scopedKey)
    return fallback
  }

  const cachedEntry = SCOPED_STORAGE_PARSE_CACHE.get(scopedKey)
  if (cachedEntry && cachedEntry.rawValue === rawValue) {
    return cachedEntry.value
  }

  try {
    const parsedValue = JSON.parse(rawValue)
    SCOPED_STORAGE_PARSE_CACHE.set(scopedKey, {
      rawValue,
      value: parsedValue,
    })
    return parsedValue
  } catch {
    SCOPED_STORAGE_PARSE_CACHE.delete(scopedKey)
    return fallback
  }
}

export const writeScopedStorageItem = (
  baseKey,
  value,
  userId = getCurrentSyncUserId()
) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  migrateLegacySyncStorage(userId)
  const scopedKey = getScopedStorageKey(baseKey, userId)
  SCOPED_STORAGE_PARSE_CACHE.delete(scopedKey)
  scheduleStorageJSONWrite(scopedKey, value)
}

export const removeScopedStorageItem = (
  baseKey,
  userId = getCurrentSyncUserId()
) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  const scopedKey = getScopedStorageKey(baseKey, userId)
  SCOPED_STORAGE_PARSE_CACHE.delete(scopedKey)
  scheduleStorageRemove(scopedKey)
}

export const clearScopedSyncStorage = (userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  SCOPED_SYNC_STORAGE_KEYS.forEach((baseKey) => {
    removeScopedStorageItem(baseKey, userId)
  })
}

const parseTimestamp = (...values) => {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }

    if (typeof value === 'string' && value.trim()) {
      const parsed = Date.parse(value)
      if (!Number.isNaN(parsed)) {
        return parsed
      }
    }
  }

  return 0
}

const toIsoTimestamp = (value) => {
  const timestamp = parseTimestamp(value)
  return timestamp ? new Date(timestamp).toISOString() : null
}

const getLatestIsoTimestamp = (...values) => {
  const latest = values.reduce((currentLatest, value) => {
    const timestamp = parseTimestamp(value)
    return timestamp > currentLatest ? timestamp : currentLatest
  }, 0)

  return latest ? new Date(latest).toISOString() : null
}

const normalizeDeletionMap = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  return Object.entries(value).reduce((record, [id, deletedAt]) => {
    const normalizedTimestamp = toIsoTimestamp(deletedAt)
    if (normalizedTimestamp) {
      record[String(id)] = normalizedTimestamp
    }

    return record
  }, {})
}

export const normalizeSyncMeta = (syncMeta = {}) => ({
  deletions: createCollectionRecord((key) =>
    normalizeDeletionMap(syncMeta?.deletions?.[key])
  ),
  clearedAt: createCollectionRecord((key) =>
    toIsoTimestamp(syncMeta?.clearedAt?.[key])
  ),
})

const normalizeTrack = (track = {}) => {
  const id = track?.id ?? track?.audioId ?? track?.bvid
  if (id == null || id === '') {
    return null
  }

  return {
    ...track,
    id: String(id),
  }
}

const sanitizeTrackForSync = (track = {}) => {
  const normalizedTrack = normalizeTrack(track)
  if (!normalizedTrack) {
    return null
  }

  const { lyricsCache, ...rest } = normalizedTrack
  return rest
}

const normalizeDownload = (download = {}) => {
  const id = download?.id
  if (id == null || id === '') {
    return null
  }

  return {
    ...download,
    id: String(id),
  }
}

const normalizeLyricCache = (cache = {}) => normalizeLyricCacheSyncItem(cache)

const buildOrderedIds = (first = [], second = []) => {
  const ids = []
  const seen = new Set()

  ;[...first, ...second].forEach((item) => {
    const id = item?.id
    if (!id || seen.has(id)) {
      return
    }

    seen.add(id)
    ids.push(id)
  })

  return ids
}

const mergeItemsByLatest = (
  localItems,
  remoteItems,
  {
    normalizeItem = (item) => item,
    getId = (item) => item?.id,
    getTimestamp = () => 0,
    mergeOnTie = null,
    sortItems = null,
    limit = Infinity,
  } = {}
) => {
  const mergedMap = new Map()
  const normalizedLocal = toArray(localItems).map(normalizeItem).filter(Boolean)
  const normalizedRemote = toArray(remoteItems)
    .map(normalizeItem)
    .filter(Boolean)

  const upsert = (candidate) => {
    const id = getId(candidate)
    if (!id) {
      return
    }

    const existing = mergedMap.get(id)
    if (!existing) {
      mergedMap.set(id, candidate)
      return
    }

    const existingTimestamp = getTimestamp(existing)
    const candidateTimestamp = getTimestamp(candidate)

    if (candidateTimestamp > existingTimestamp) {
      mergedMap.set(id, candidate)
      return
    }

    if (candidateTimestamp === existingTimestamp) {
      mergedMap.set(
        id,
        typeof mergeOnTie === 'function'
          ? mergeOnTie(existing, candidate)
          : candidate
      )
    }
  }

  normalizedRemote.forEach(upsert)
  normalizedLocal.forEach(upsert)

  const orderedIds = buildOrderedIds(normalizedLocal, normalizedRemote)
  let mergedItems = orderedIds.map((id) => mergedMap.get(id)).filter(Boolean)

  if (typeof sortItems === 'function') {
    mergedItems = [...mergedItems].sort(sortItems)
  }

  return Number.isFinite(limit) ? mergedItems.slice(0, limit) : mergedItems
}

const getHistoryTimestamp = (item = {}) =>
  parseTimestamp(item.playTime, item.playedAt, item.updatedAt, item.createdAt)

const getFavoriteTimestamp = (item = {}) =>
  parseTimestamp(
    item.favoriteTime,
    item.updatedAt,
    item.createdAt,
    item.playTime
  )

const getTrackTimestamp = (item = {}) =>
  parseTimestamp(
    item.updatedAt,
    item.favoriteTime,
    item.playTime,
    item.createdAt
  )

const getDownloadTimestamp = (item = {}) =>
  parseTimestamp(
    item.completedAt,
    item.updatedAt,
    item.createdAt,
    item.startedAt
  )

const getLyricCacheTimestamp = (item = {}) =>
  parseTimestamp(item.time, item.updatedAt, item.createdAt)

const mergeTrackLists = (localTracks = [], remoteTracks = []) =>
  mergeItemsByLatest(localTracks, remoteTracks, {
    normalizeItem: normalizeTrack,
    getId: (item) => item.id,
    getTimestamp: getTrackTimestamp,
  })

const normalizePlaylist = (playlist = {}) => {
  const id = playlist?.id ?? playlist?._id
  if (id == null || id === '') {
    return null
  }

  return {
    ...playlist,
    id: String(id),
    tracks: mergeTrackLists(playlist.tracks, []),
  }
}

const sanitizePlaylistForSync = (playlist = {}) => {
  const normalizedPlaylist = normalizePlaylist(playlist)
  if (!normalizedPlaylist) {
    return null
  }

  return {
    ...normalizedPlaylist,
    tracks: mergeTrackLists(
      toArray(normalizedPlaylist.tracks).map(sanitizeTrackForSync),
      []
    ),
  }
}

const getPlaylistTimestamp = (playlist = {}) =>
  parseTimestamp(playlist.updatedAt, playlist.createdAt)

const mergePlaylistPair = (localPlaylist, remotePlaylist) => {
  if (!localPlaylist) {
    return remotePlaylist
  }

  if (!remotePlaylist) {
    return localPlaylist
  }

  const localTimestamp = getPlaylistTimestamp(localPlaylist)
  const remoteTimestamp = getPlaylistTimestamp(remotePlaylist)
  const preferredPlaylist =
    localTimestamp >= remoteTimestamp ? localPlaylist : remotePlaylist
  const fallbackPlaylist =
    preferredPlaylist === localPlaylist ? remotePlaylist : localPlaylist
  const tracks =
    localTimestamp === remoteTimestamp
      ? mergeTrackLists(localPlaylist.tracks, remotePlaylist.tracks)
      : mergeTrackLists(preferredPlaylist.tracks, [])

  return normalizePlaylist({
    ...fallbackPlaylist,
    ...preferredPlaylist,
    createdAt:
      preferredPlaylist.createdAt ||
      fallbackPlaylist.createdAt ||
      preferredPlaylist.updatedAt ||
      fallbackPlaylist.updatedAt,
    updatedAt:
      preferredPlaylist.updatedAt ||
      fallbackPlaylist.updatedAt ||
      preferredPlaylist.createdAt ||
      fallbackPlaylist.createdAt,
    tracks,
  })
}

export const mergePlayHistory = (localHistory = [], remoteHistory = []) =>
  mergeItemsByLatest(localHistory, remoteHistory, {
    normalizeItem: normalizeTrack,
    getId: (item) => item.id,
    getTimestamp: getHistoryTimestamp,
    sortItems: (left, right) =>
      getHistoryTimestamp(right) - getHistoryTimestamp(left),
    limit: 50,
  })

export const mergeFavorites = (localFavorites = [], remoteFavorites = []) =>
  mergeItemsByLatest(localFavorites, remoteFavorites, {
    normalizeItem: normalizeTrack,
    getId: (item) => item.id,
    getTimestamp: getFavoriteTimestamp,
    sortItems: (left, right) =>
      getFavoriteTimestamp(right) - getFavoriteTimestamp(left),
  })

export const mergeDownloads = (localDownloads = [], remoteDownloads = []) =>
  mergeItemsByLatest(localDownloads, remoteDownloads, {
    normalizeItem: normalizeDownload,
    getId: (item) => item.id,
    getTimestamp: getDownloadTimestamp,
    mergeOnTie: (existing, candidate) => {
      const existingPriority = DOWNLOAD_STATUS_PRIORITY[existing.status] || 0
      const candidatePriority = DOWNLOAD_STATUS_PRIORITY[candidate.status] || 0

      if (candidatePriority > existingPriority) {
        return candidate
      }

      return existingPriority > candidatePriority ? existing : candidate
    },
    sortItems: (left, right) =>
      getDownloadTimestamp(right) - getDownloadTimestamp(left),
  })

export const mergeLyricCaches = (localCaches = [], remoteCaches = []) =>
  mergeItemsByLatest(localCaches, remoteCaches, {
    normalizeItem: normalizeLyricCache,
    getId: (item) => item.id,
    getTimestamp: getLyricCacheTimestamp,
    sortItems: (left, right) =>
      getLyricCacheTimestamp(right) - getLyricCacheTimestamp(left),
    limit: 200,
  })

export const mergePlaylists = (localPlaylists = [], remotePlaylists = []) => {
  const normalizedLocal = toArray(localPlaylists)
    .map(normalizePlaylist)
    .filter(Boolean)
  const normalizedRemote = toArray(remotePlaylists)
    .map(normalizePlaylist)
    .filter(Boolean)

  const localMap = new Map(
    normalizedLocal.map((playlist) => [playlist.id, playlist])
  )
  const remoteMap = new Map(
    normalizedRemote.map((playlist) => [playlist.id, playlist])
  )

  return buildOrderedIds(normalizedLocal, normalizedRemote)
    .map((id) => mergePlaylistPair(localMap.get(id), remoteMap.get(id)))
    .filter(Boolean)
}

export const createPlaylistRecord = (name) => {
  const now = new Date().toISOString()

  return {
    id: Date.now().toString(),
    name: String(name || '').trim(),
    tracks: [],
    createdAt: now,
    updatedAt: now,
  }
}

export const touchPlaylist = (playlist = {}, changes = {}) => {
  const now = new Date().toISOString()

  return normalizePlaylist({
    ...playlist,
    ...changes,
    createdAt: playlist.createdAt || changes.createdAt || now,
    updatedAt: now,
  })
}

const normalizeCollectionItems = {
  playHistory: (items) => toArray(items).map(normalizeTrack).filter(Boolean),
  playlists: (items) => toArray(items).map(normalizePlaylist).filter(Boolean),
  favorites: (items) => toArray(items).map(normalizeTrack).filter(Boolean),
  downloads: (items) => toArray(items).map(normalizeDownload).filter(Boolean),
  lyricCaches: (items) =>
    toArray(items).map(normalizeLyricCache).filter(Boolean),
}

const collectionTimestampGetters = {
  playHistory: getHistoryTimestamp,
  playlists: getPlaylistTimestamp,
  favorites: getFavoriteTimestamp,
  downloads: getDownloadTimestamp,
  lyricCaches: getLyricCacheTimestamp,
}

export const normalizeSyncStateData = (state = {}) => ({
  playHistory: normalizeCollectionItems.playHistory(state.playHistory),
  playlists: normalizeCollectionItems.playlists(state.playlists),
  favorites: normalizeCollectionItems.favorites(state.favorites),
  downloads: normalizeCollectionItems.downloads(state.downloads),
  lyricCaches: normalizeCollectionItems.lyricCaches(state.lyricCaches),
  syncMeta: normalizeSyncMeta(state.syncMeta),
})

const filterDeletedItems = (items, collectionKey, syncMeta) => {
  const getTimestamp = collectionTimestampGetters[collectionKey]
  const clearedAt = parseTimestamp(syncMeta?.clearedAt?.[collectionKey])
  const deletions = syncMeta?.deletions?.[collectionKey] || {}

  return toArray(items).filter((item) => {
    const itemId = item?.id
    if (!itemId) {
      return false
    }

    const itemTimestamp = getTimestamp(item)
    if (clearedAt && itemTimestamp <= clearedAt) {
      return false
    }

    const deletedAt = parseTimestamp(deletions[itemId])
    if (deletedAt && itemTimestamp <= deletedAt) {
      return false
    }

    return true
  })
}

export const mergeSyncMeta = (localMeta = {}, remoteMeta = {}) => {
  const normalizedLocal = normalizeSyncMeta(localMeta)
  const normalizedRemote = normalizeSyncMeta(remoteMeta)

  return {
    deletions: createCollectionRecord((key) => {
      const localDeletions = normalizedLocal.deletions[key]
      const remoteDeletions = normalizedRemote.deletions[key]

      return Object.keys({ ...remoteDeletions, ...localDeletions }).reduce(
        (record, id) => {
          const latestTimestamp = getLatestIsoTimestamp(
            localDeletions[id],
            remoteDeletions[id]
          )

          if (latestTimestamp) {
            record[id] = latestTimestamp
          }

          return record
        },
        {}
      )
    }),
    clearedAt: createCollectionRecord((key) =>
      getLatestIsoTimestamp(
        normalizedLocal.clearedAt[key],
        normalizedRemote.clearedAt[key]
      )
    ),
  }
}

const compactSyncMeta = (state = {}) => {
  const normalizedState = normalizeSyncStateData(state)
  const nextMeta = normalizeSyncMeta(normalizedState.syncMeta)

  SYNC_COLLECTION_KEYS.forEach((collectionKey) => {
    const getTimestamp = collectionTimestampGetters[collectionKey]
    const itemTimestamps = new Map(
      normalizedState[collectionKey].map((item) => [item.id, getTimestamp(item)])
    )
    const clearedAt = parseTimestamp(nextMeta.clearedAt[collectionKey])

    nextMeta.deletions[collectionKey] = Object.entries(
      nextMeta.deletions[collectionKey]
    ).reduce((record, [id, deletedAt]) => {
      const deletedAtTimestamp = parseTimestamp(deletedAt)
      if (!deletedAtTimestamp) {
        return record
      }

      if (clearedAt && deletedAtTimestamp <= clearedAt) {
        return record
      }

      const itemTimestamp = itemTimestamps.get(String(id)) || 0
      if (itemTimestamp > deletedAtTimestamp) {
        return record
      }

      record[String(id)] = new Date(deletedAtTimestamp).toISOString()
      return record
    }, {})
  })

  return {
    ...normalizedState,
    syncMeta: nextMeta,
  }
}

const applySyncMetaToState = (state = {}) => {
  const normalizedState = compactSyncMeta(state)
  const syncMeta = normalizeSyncMeta(normalizedState.syncMeta)

  return {
    ...normalizedState,
    playHistory: filterDeletedItems(
      normalizedState.playHistory,
      'playHistory',
      syncMeta
    ),
    playlists: filterDeletedItems(
      normalizedState.playlists,
      'playlists',
      syncMeta
    ),
    favorites: filterDeletedItems(
      normalizedState.favorites,
      'favorites',
      syncMeta
    ),
    downloads: filterDeletedItems(
      normalizedState.downloads,
      'downloads',
      syncMeta
    ),
    syncMeta,
  }
}

export const getSyncState = (userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return applySyncMetaToState({})
  }

  return applySyncMetaToState({
    playHistory: safeParseArray(readScopedRawValue(PLAY_HISTORY_STORAGE_KEY, userId)),
    playlists: safeParseArray(readScopedRawValue(PLAYLISTS_STORAGE_KEY, userId)),
    favorites: safeParseArray(readScopedRawValue(FAVORITES_STORAGE_KEY, userId)),
    downloads: safeParseArray(readScopedRawValue(DOWNLOADS_STORAGE_KEY, userId)),
    lyricCaches: getLyricCachesForSync(),
    syncMeta: safeParseObject(readScopedRawValue(SYNC_META_STORAGE_KEY, userId)),
  })
}

export const writeSyncState = (state = {}, userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  const normalizedState = applySyncMetaToState(state)

  writeScopedStorageItem(PLAY_HISTORY_STORAGE_KEY, normalizedState.playHistory, userId)
  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, normalizedState.playlists, userId)
  writeScopedStorageItem(FAVORITES_STORAGE_KEY, normalizedState.favorites, userId)
  writeScopedStorageItem(DOWNLOADS_STORAGE_KEY, normalizedState.downloads, userId)
  writeLyricCachesFromSync(normalizedState.lyricCaches)
  writeScopedStorageItem(SYNC_META_STORAGE_KEY, normalizedState.syncMeta, userId)
}

export const mergeSyncState = (localState = {}, remoteState = {}) => {
  const normalizedLocal = normalizeSyncStateData(localState)
  const normalizedRemote = normalizeSyncStateData(remoteState)
  const syncMeta = mergeSyncMeta(
    normalizedLocal.syncMeta,
    normalizedRemote.syncMeta
  )

  return applySyncMetaToState({
    playHistory: mergePlayHistory(
      normalizedLocal.playHistory,
      normalizedRemote.playHistory
    ),
    playlists: mergePlaylists(normalizedLocal.playlists, normalizedRemote.playlists),
    favorites: mergeFavorites(normalizedLocal.favorites, normalizedRemote.favorites),
    downloads: mergeDownloads(normalizedLocal.downloads, normalizedRemote.downloads),
    lyricCaches: mergeLyricCaches(
      normalizedLocal.lyricCaches,
      normalizedRemote.lyricCaches
    ),
    syncMeta,
  })
}

export const getSyncPayload = (state = {}) => {
  const normalizedState = applySyncMetaToState(state)

  return {
    playHistory: normalizedState.playHistory
      .map(sanitizeTrackForSync)
      .filter(Boolean),
    playlists: normalizedState.playlists
      .map(sanitizePlaylistForSync)
      .filter(Boolean),
    favorites: normalizedState.favorites
      .map(sanitizeTrackForSync)
      .filter(Boolean),
    downloads: normalizedState.downloads.map(normalizeDownload).filter(Boolean),
    lyricCaches: normalizedState.lyricCaches
      .map(normalizeLyricCache)
      .filter(Boolean),
    syncMeta: normalizedState.syncMeta,
  }
}

const updateStoredSyncMeta = (mutator) => {
  const currentState = getSyncState()
  const nextState = normalizeSyncStateData(currentState)

  mutator(nextState)
  writeSyncState(nextState)

  return nextState
}

export const markItemDeleted = (
  collectionKey,
  itemId,
  deletedAt = new Date().toISOString()
) => {
  if (!SYNC_COLLECTION_KEYS.includes(collectionKey) || itemId == null || itemId === '') {
    return getSyncState()
  }

  return updateStoredSyncMeta((state) => {
    const itemKey = String(itemId)
    const latestDeletedAt = getLatestIsoTimestamp(
      state.syncMeta.deletions[collectionKey][itemKey],
      deletedAt
    )

    if (latestDeletedAt) {
      state.syncMeta.deletions[collectionKey][itemKey] = latestDeletedAt
    }
  })
}

export const markCollectionCleared = (
  collectionKey,
  clearedAt = new Date().toISOString()
) => {
  if (!SYNC_COLLECTION_KEYS.includes(collectionKey)) {
    return getSyncState()
  }

  return updateStoredSyncMeta((state) => {
    const latestClearedAt = getLatestIsoTimestamp(
      state.syncMeta.clearedAt[collectionKey],
      clearedAt
    )

    if (latestClearedAt) {
      state.syncMeta.clearedAt[collectionKey] = latestClearedAt
      state.syncMeta.deletions[collectionKey] = {}
    }
  })
}

export const serializeSyncState = (state = {}) =>
  JSON.stringify(getSyncPayload(state))
