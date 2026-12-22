import { cleanTitle } from './cleanTitle'

const HTML_ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
}
const HIGHLIGHT_SEGMENTS_CACHE = new Map()
const HIGHLIGHT_SEGMENTS_CACHE_MAX_ENTRIES = 120

export const stripHtmlTags = (value = '') => {
  return String(value).replace(/<[^>]*>/g, ' ')
}

export const decodeHtmlEntities = (value = '') => {
  return String(value).replace(
    /&(amp|lt|gt|quot|#39|apos|nbsp);/gi,
    (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] || entity
  )
}

export const normalizeDisplayText = (value = '') => {
  return decodeHtmlEntities(stripHtmlTags(value))
    .replace(/\s+/g, ' ')
    .trim()
}

export const normalizeTitle = (value, fallback = '未知标题') => {
  return normalizeDisplayText(value) || fallback
}

export const cleanTrackTitle = (value, fallback = '未知标题') => {
  const normalized = normalizeDisplayText(value)
  return cleanTitle(normalized) || normalized || fallback
}

export const normalizeArtist = (value, fallback = '未知作者') => {
  return normalizeDisplayText(value) || fallback
}

export const escapeRegExp = (value = '') => {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export const splitTextByKeyword = (text, keyword) => {
  const normalizedText = normalizeDisplayText(text)
  const normalizedKeyword = normalizeDisplayText(keyword)
  const cacheKey = `${normalizedText}::${normalizedKeyword}`

  if (HIGHLIGHT_SEGMENTS_CACHE.has(cacheKey)) {
    return HIGHLIGHT_SEGMENTS_CACHE.get(cacheKey)
  }

  let segments
  if (!normalizedKeyword) {
    segments = [{ text: normalizedText, highlight: false }]
  } else {
    const regex = new RegExp(`(${escapeRegExp(normalizedKeyword)})`, 'gi')
    segments = normalizedText
      .split(regex)
      .filter(Boolean)
      .map((part) => ({
        text: part,
        highlight: part.toLowerCase() === normalizedKeyword.toLowerCase(),
      }))
  }

  HIGHLIGHT_SEGMENTS_CACHE.set(cacheKey, segments)

  while (HIGHLIGHT_SEGMENTS_CACHE.size > HIGHLIGHT_SEGMENTS_CACHE_MAX_ENTRIES) {
    const oldestKey = HIGHLIGHT_SEGMENTS_CACHE.keys().next().value
    if (!oldestKey) {
      break
    }

    HIGHLIGHT_SEGMENTS_CACHE.delete(oldestKey)
  }

  return segments
}

export const getTrackBvid = (track = {}) => {
  const candidates = [track.bvid, track.id, track.audioId]

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.startsWith('BV')) {
      return candidate
    }
  }

  return null
}

export const getTrackLink = (track = {}) => {
  const bvid = getTrackBvid(track)
  return bvid ? `https://www.bilibili.com/video/${bvid}` : null
}

export const normalizeTrack = (track = {}, options = {}) => {
  const {
    cleanTitleText = false,
    fallbackTitle = '未知标题',
    fallbackArtist = '未知作者',
  } = options

  const rawId = track.id ?? track.audioId ?? track.bvid ?? ''
  const title = cleanTitleText
    ? cleanTrackTitle(track.title, fallbackTitle)
    : normalizeTitle(track.title, fallbackTitle)

  return {
    ...track,
    id: rawId !== '' ? String(rawId) : `track-${Date.now()}`,
    bvid: getTrackBvid(track),
    title,
    artist: normalizeArtist(
      track.artist ?? track.author ?? track.uploader,
      fallbackArtist
    ),
    cover: normalizeDisplayText(track.cover ?? track.pic ?? ''),
  }
}
