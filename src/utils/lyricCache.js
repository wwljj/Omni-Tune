import { normalizeLyricsLines } from './lyrics'
import {
  readScheduledStorageRaw,
  scheduleStorageJSONWrite,
  scheduleStorageRemove,
} from './storageScheduler'

const CACHE_KEY = 'music_lyric_cache'
const STORE_VERSION = 2
const DURATION_MATCH_WINDOW_MS = 5000
const TITLE_MATCH_MIN_SCORE = 90
const MAX_SYNC_CACHE_ENTRIES = 200
const MAX_SYNC_LYRIC_LINES_PER_ENTRY = 800
const MAX_SYNC_TEXT_LENGTH = 500
const ENTRY_SIGNATURE_CACHE = new WeakMap()
let cachedLyricStore = null

const createEmptyStore = () => ({
  version: STORE_VERSION,
  entries: {},
})

const isPlainObject = (value) =>
  value != null && typeof value === 'object' && !Array.isArray(value)

const normalizeTrackId = (value) => {
  if (value == null || value === '') {
    return ''
  }

  return String(value).trim()
}

const normalizeDurationMs = (value) => {
  const parsed = Number(value)

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0
  }

  return parsed > 3600 ? Math.round(parsed) : Math.round(parsed * 1000)
}

const normalizeMatchToken = (value = '') =>
  String(value)
    .toLowerCase()
    .replace(/\u3000/g, ' ')
    .replace(/[【】\[\]()（）<>《》「」『』'"`]/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const collectUniqueStrings = (values = []) => {
  const result = []
  const seen = new Set()

  values.forEach((value) => {
    const text = String(value || '').trim()
    if (!text) {
      return
    }

    const token = normalizeMatchToken(text)
    if (!token || seen.has(token)) {
      return
    }

    seen.add(token)
    result.push(text)
  })

  return result
}

const resolveTrackTitle = (track = {}, fallbackTitle = '') =>
  String(
    fallbackTitle ||
      track?.title ||
      track?.name ||
      track?.song ||
      track?.cleanTitle ||
      ''
  ).trim()

const resolveTrackArtist = (track = {}) =>
  String(track?.artist || track?.author || track?.singer || track?.uploader || '')
    .trim()

const resolveTrackDurationMs = (track = {}) =>
  normalizeDurationMs(
    track?.durationMs ??
      track?.duration ??
      track?.length ??
      track?.time ??
      track?.songDuration
  )

const buildTrackDescriptor = (trackOrId, fallbackTitle = '') => {
  if (isPlainObject(trackOrId)) {
    const trackId = normalizeTrackId(
      trackOrId.cacheKey ??
        trackOrId.id ??
        trackOrId.bvid ??
        trackOrId.audioId ??
        trackOrId.cloudTrackId
    )
    const title = resolveTrackTitle(trackOrId, fallbackTitle)
    const artist = resolveTrackArtist(trackOrId)
    const durationMs = resolveTrackDurationMs(trackOrId)
    const titleAliases = collectUniqueStrings([
      title,
      trackOrId.title,
      trackOrId.name,
      trackOrId.song,
      trackOrId.cleanTitle,
    ])
    const artistAliases = collectUniqueStrings([
      artist,
      trackOrId.artist,
      trackOrId.author,
      trackOrId.singer,
      trackOrId.uploader,
    ])

    return {
      trackId,
      title,
      artist,
      durationMs,
      titleAliases,
      artistAliases,
      titleKey: normalizeMatchToken(title),
      artistKey: normalizeMatchToken(artist),
    }
  }

  const trackId = normalizeTrackId(trackOrId)
  const title = String(fallbackTitle || '').trim()

  return {
    trackId,
    title,
    artist: '',
    durationMs: 0,
    titleAliases: collectUniqueStrings([title]),
    artistAliases: [],
    titleKey: normalizeMatchToken(title),
    artistKey: '',
  }
}

const normalizeEntry = (entry = {}, fallbackKey = '') => {
  const normalizedLyrics = normalizeLyricsLines(entry?.lyrics)
  const titleAliases = collectUniqueStrings([
    entry?.title,
    ...(Array.isArray(entry?.titleAliases) ? entry.titleAliases : []),
  ])
  const artistAliases = collectUniqueStrings([
    entry?.artist,
    ...(Array.isArray(entry?.artistAliases) ? entry.artistAliases : []),
  ])
  const trackIds = collectUniqueStrings([
    ...(Array.isArray(entry?.trackIds) ? entry.trackIds : []),
    entry?.trackId,
    fallbackKey,
  ])

  return {
    title: String(entry?.title || titleAliases[0] || '未命名歌词').trim(),
    artist: String(entry?.artist || artistAliases[0] || '').trim(),
    durationMs: normalizeDurationMs(entry?.durationMs ?? entry?.duration),
    lyrics: normalizedLyrics,
    time: Number(entry?.time) || 0,
    titleAliases,
    artistAliases,
    trackIds,
  }
}

const limitSyncText = (value = '') =>
  String(value || '').trim().slice(0, MAX_SYNC_TEXT_LENGTH)

const normalizeLyricsForSync = (lyrics = []) =>
  normalizeLyricsLines(lyrics)
    .slice(0, MAX_SYNC_LYRIC_LINES_PER_ENTRY)
    .map((line) => ({
      time: Math.max(0, Math.round(Number(line?.time) || 0)),
      text: limitSyncText(line?.text),
      translation: limitSyncText(line?.translation),
      romanized: limitSyncText(line?.romanized),
    }))
    .filter((line) => line.text)

export const normalizeLyricCacheSyncItem = (item = {}) => {
  const id = normalizeTrackId(
    item?.id ?? item?.cacheKey ?? item?.bvid ?? item?.trackId
  )

  if (!id) {
    return null
  }

  const normalizedEntry = normalizeEntry(
    {
      ...item,
      trackIds: collectUniqueStrings([
        ...(Array.isArray(item?.trackIds) ? item.trackIds : []),
        item?.trackId,
        id,
      ]),
    },
    id
  )
  const lyrics = normalizeLyricsForSync(normalizedEntry.lyrics)

  if (lyrics.length === 0) {
    return null
  }

  return {
    id,
    title: String(normalizedEntry.title || '未命名歌词').trim(),
    artist: String(normalizedEntry.artist || '').trim(),
    durationMs: normalizedEntry.durationMs,
    lyrics,
    time: Number(normalizedEntry.time) || 0,
    titleAliases: normalizedEntry.titleAliases,
    artistAliases: normalizedEntry.artistAliases,
    trackIds: normalizedEntry.trackIds,
  }
}

const normalizeStoreShape = (parsed) => {
  if (!isPlainObject(parsed)) {
    return createEmptyStore()
  }

  if (parsed.version === STORE_VERSION && isPlainObject(parsed.entries)) {
    const entries = {}

    Object.entries(parsed.entries).forEach(([cacheKey, value]) => {
      if (!isPlainObject(value)) {
        return
      }

      entries[cacheKey] = normalizeEntry(value, cacheKey)
    })

    return {
      version: STORE_VERSION,
      entries,
    }
  }

  const legacyEntries = {}

  Object.entries(parsed).forEach(([cacheKey, value]) => {
    if (!isPlainObject(value) || !('lyrics' in value)) {
      return
    }

    legacyEntries[cacheKey] = normalizeEntry(
      {
        ...value,
        trackIds: [cacheKey],
      },
      cacheKey
    )
  })

  return {
    version: STORE_VERSION,
    entries: legacyEntries,
  }
}

const readLyricCacheStore = () => {
  if (cachedLyricStore) {
    return cachedLyricStore
  }

  try {
    const pendingValue = readScheduledStorageRaw(CACHE_KEY)
    const raw =
      (pendingValue !== undefined ? pendingValue : localStorage.getItem(CACHE_KEY)) ||
      '{}'
    cachedLyricStore = normalizeStoreShape(JSON.parse(raw))
    return cachedLyricStore
  } catch {
    cachedLyricStore = createEmptyStore()
    return cachedLyricStore
  }
}

const writeLyricCacheStore = (cache) => {
  cachedLyricStore = cache
  scheduleStorageJSONWrite(CACHE_KEY, cache)
}

const buildLyricPreview = (lyrics = []) => {
  const previewLines = []
  const seenTexts = new Set()

  lyrics.forEach((line) => {
    const text = String(line?.text || '').trim()
    if (!text || seenTexts.has(text)) {
      return
    }

    seenTexts.add(text)
    previewLines.push(text)
  })

  return previewLines.slice(0, 2).join(' / ')
}

const getEntryTitleKeys = (entry = {}) =>
  collectUniqueStrings([entry?.title, ...(entry?.titleAliases || [])]).map((value) =>
    normalizeMatchToken(value)
  )

const getEntryArtistKeys = (entry = {}) =>
  collectUniqueStrings([entry?.artist, ...(entry?.artistAliases || [])]).map((value) =>
    normalizeMatchToken(value)
  )

const getDurationDelta = (entry = {}, descriptor = {}) => {
  const entryDuration = normalizeDurationMs(entry?.durationMs)
  const descriptorDuration = normalizeDurationMs(descriptor?.durationMs)

  if (!entryDuration || !descriptorDuration) {
    return null
  }

  return Math.abs(entryDuration - descriptorDuration)
}

const scoreEntryMatch = (entry = {}, descriptor = {}) => {
  if (!descriptor?.titleKey) {
    return Number.NEGATIVE_INFINITY
  }

  const titleKeys = getEntryTitleKeys(entry)
  if (!titleKeys.includes(descriptor.titleKey)) {
    return Number.NEGATIVE_INFINITY
  }

  const artistKeys = getEntryArtistKeys(entry)
  const hasEntryArtist = artistKeys.length > 0
  const hasDescriptorArtist = Boolean(descriptor.artistKey)
  const hasArtistMatch =
    hasDescriptorArtist && artistKeys.includes(descriptor.artistKey)
  const durationDelta = getDurationDelta(entry, descriptor)

  let score = 100

  if (hasArtistMatch) {
    score += 40
  } else if (hasDescriptorArtist && hasEntryArtist) {
    score -= 15
  } else {
    score += 4
  }

  if (durationDelta != null) {
    if (durationDelta <= DURATION_MATCH_WINDOW_MS) {
      score += 15 - Math.min(Math.floor(durationDelta / 1000), 10)
    } else {
      score -= 12
    }
  }

  if (normalizeMatchToken(entry?.title) === descriptor.titleKey) {
    score += 6
  }

  return score
}

const findBestMatchingEntry = (store, descriptor, { allowTitleMatch = true } = {}) => {
  if (!store || !descriptor) {
    return null
  }

  if (descriptor.trackId) {
    const directMatch = Object.entries(store.entries).find(([, entry]) =>
      (entry?.trackIds || []).includes(descriptor.trackId)
    )

    if (directMatch) {
      return {
        cacheKey: directMatch[0],
        entry: directMatch[1],
      }
    }
  }

  if (!allowTitleMatch || !descriptor.titleKey) {
    return null
  }

  let bestMatch = null

  Object.entries(store.entries).forEach(([cacheKey, entry]) => {
    const score = scoreEntryMatch(entry, descriptor)

    if (!Number.isFinite(score) || score < TITLE_MATCH_MIN_SCORE) {
      return
    }

    if (
      !bestMatch ||
      score > bestMatch.score ||
      (score === bestMatch.score && (entry?.time || 0) > (bestMatch.entry?.time || 0))
    ) {
      bestMatch = {
        cacheKey,
        entry,
        score,
      }
    }
  })

  return bestMatch
}

const createLyricLineSignature = (line = {}) =>
  [
    Math.max(0, Math.round(Number(line?.time) || 0)),
    String(line?.text || ''),
    String(line?.translation || ''),
    String(line?.romanized || ''),
  ].join('\u0001')

const createEntryContentSignature = (entry = {}) => {
  if (!isPlainObject(entry)) {
    return ''
  }

  const cachedSignature = ENTRY_SIGNATURE_CACHE.get(entry)
  if (cachedSignature) {
    return cachedSignature
  }

  const signature = [
    String(entry?.title || ''),
    String(entry?.artist || ''),
    String(normalizeDurationMs(entry?.durationMs)),
    String(Number(entry?.time) || 0),
    collectUniqueStrings(entry?.titleAliases || []).join('\u0002'),
    collectUniqueStrings(entry?.artistAliases || []).join('\u0002'),
    collectUniqueStrings(entry?.trackIds || []).join('\u0002'),
    normalizeLyricsLines(entry?.lyrics).map(createLyricLineSignature).join('\u0003'),
  ].join('\u0004')

  ENTRY_SIGNATURE_CACHE.set(entry, signature)
  return signature
}

const isSameEntryContent = (left = {}, right = {}) =>
  createEntryContentSignature(left) === createEntryContentSignature(right)

const createCacheKey = (descriptor = {}) => {
  if (descriptor.trackId) {
    return descriptor.trackId
  }

  return `lyric_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

const mergeEntryWithDescriptor = (
  entry = {},
  descriptor = {},
  lyrics = null,
  { touchTime = false } = {}
) => {
  const normalizedEntry = normalizeEntry(entry)
  const titleAliases = collectUniqueStrings([
    ...normalizedEntry.titleAliases,
    ...descriptor.titleAliases,
  ])
  const artistAliases = collectUniqueStrings([
    ...normalizedEntry.artistAliases,
    ...descriptor.artistAliases,
  ])
  const trackIds = collectUniqueStrings([
    ...normalizedEntry.trackIds,
    descriptor.trackId,
  ])

  return normalizeEntry({
    ...normalizedEntry,
    title:
      descriptor.title || normalizedEntry.title || titleAliases[0] || '未命名歌词',
    artist: descriptor.artist || normalizedEntry.artist || artistAliases[0] || '',
    durationMs: descriptor.durationMs || normalizedEntry.durationMs || 0,
    lyrics: lyrics == null ? normalizedEntry.lyrics : lyrics,
    time: touchTime ? Date.now() : normalizedEntry.time,
    titleAliases,
    artistAliases,
    trackIds,
  })
}

export function saveLyricCache(trackOrId, titleOrLyrics, lyricsArg) {
  const overrideTitle = arguments.length >= 3 ? titleOrLyrics : ''
  const lyrics = arguments.length >= 3 ? lyricsArg : titleOrLyrics
  const normalizedLyrics = normalizeLyricsLines(lyrics)

  if (normalizedLyrics.length === 0) {
    return null
  }

  const descriptor = buildTrackDescriptor(trackOrId, overrideTitle)
  const cache = readLyricCacheStore()
  const matched = findBestMatchingEntry(cache, descriptor)
  const cacheKey = matched?.cacheKey || createCacheKey(descriptor)

  cache.entries[cacheKey] = mergeEntryWithDescriptor(
    matched?.entry || cache.entries[cacheKey],
    descriptor,
    normalizedLyrics,
    { touchTime: true }
  )
  writeLyricCacheStore(cache)

  return {
    cacheKey,
    ...cache.entries[cacheKey],
  }
}

export function getLyricCache(trackOrId, fallbackTitle = '') {
  const cache = readLyricCacheStore()
  const descriptor = buildTrackDescriptor(trackOrId, fallbackTitle)
  const matched = findBestMatchingEntry(cache, descriptor, {
    allowTitleMatch: isPlainObject(trackOrId),
  })

  if (!matched?.entry?.lyrics?.length) {
    return null
  }

  const normalizedEntry = mergeEntryWithDescriptor(matched.entry, descriptor)
  if (!isSameEntryContent(matched.entry, normalizedEntry)) {
    cache.entries[matched.cacheKey] = normalizedEntry
    writeLyricCacheStore(cache)
  }

  return {
    cacheKey: matched.cacheKey,
    ...normalizedEntry,
  }
}

export function hasLyricCache(trackOrId, fallbackTitle = '') {
  const cache = readLyricCacheStore()
  const descriptor = buildTrackDescriptor(trackOrId, fallbackTitle)
  return Boolean(
    findBestMatchingEntry(cache, descriptor, {
      allowTitleMatch: isPlainObject(trackOrId),
    })
  )
}

export function removeLyricCache(trackOrId, fallbackTitle = '') {
  const cache = readLyricCacheStore()
  const directKey = normalizeTrackId(trackOrId)

  if (directKey && cache.entries[directKey]) {
    delete cache.entries[directKey]
    writeLyricCacheStore(cache)
    return true
  }

  const descriptor = buildTrackDescriptor(trackOrId, fallbackTitle)
  const matched = findBestMatchingEntry(cache, descriptor)

  if (!matched?.cacheKey) {
    return false
  }

  delete cache.entries[matched.cacheKey]
  writeLyricCacheStore(cache)
  return true
}

export function clearLyricCache() {
  cachedLyricStore = createEmptyStore()
  scheduleStorageRemove(CACHE_KEY)
}

export function getLyricCacheCount() {
  const cache = readLyricCacheStore()
  return Object.keys(cache.entries).length
}

export function getLyricCacheEntries() {
  const cache = readLyricCacheStore()

  return Object.entries(cache.entries)
    .map(([cacheKey, data]) => {
      const normalizedData = normalizeEntry(data, cacheKey)

      return {
        bvid: cacheKey,
        title: normalizedData.title || '未命名歌词',
        artist: normalizedData.artist || '',
        time: Number(normalizedData.time) || 0,
        lineCount: normalizedData.lyrics.length,
        preview: buildLyricPreview(normalizedData.lyrics),
      }
    })
    .sort((a, b) => b.time - a.time)
}

export function getLyricCachesForSync() {
  const cache = readLyricCacheStore()

  return Object.entries(cache.entries)
    .map(([cacheKey, data]) =>
      normalizeLyricCacheSyncItem({
        ...data,
        id: cacheKey,
      })
    )
    .filter(Boolean)
    .sort((a, b) => (Number(b.time) || 0) - (Number(a.time) || 0))
    .slice(0, MAX_SYNC_CACHE_ENTRIES)
}

export function writeLyricCachesFromSync(items = []) {
  const entries = {}

  ;(Array.isArray(items) ? items : [])
    .map(normalizeLyricCacheSyncItem)
    .filter(Boolean)
    .sort((a, b) => (Number(b.time) || 0) - (Number(a.time) || 0))
    .slice(0, MAX_SYNC_CACHE_ENTRIES)
    .forEach((item) => {
      entries[item.id] = normalizeEntry(
        {
          ...item,
          trackIds: item.trackIds,
        },
        item.id
      )
    })

  writeLyricCacheStore({
    version: STORE_VERSION,
    entries,
  })
}

export function removeLyricCaches(cacheKeyList = []) {
  if (!Array.isArray(cacheKeyList) || cacheKeyList.length === 0) {
    return 0
  }

  const cache = readLyricCacheStore()
  let removedCount = 0

  cacheKeyList.forEach((cacheKey) => {
    const normalizedKey = normalizeTrackId(cacheKey)

    if (!normalizedKey || !(normalizedKey in cache.entries)) {
      return
    }

    delete cache.entries[normalizedKey]
    removedCount += 1
  })

  writeLyricCacheStore(cache)
  return removedCount
}
