const toText = (value) => (value == null ? '' : String(value).trim())

const stripDownloadedPrefix = (value = '') => {
  const text = toText(value)
  return text.startsWith('downloaded_') ? text.slice('downloaded_'.length) : text
}

const normalizeText = (value = '') =>
  toText(value)
    .toLowerCase()
    .replace(/\u3000/g, ' ')
    .replace(/[【】\[\]()（）<>《》「」『』'"`]/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const getTrackTokens = (track = {}) =>
  [
    track.bvid,
    track.audioId,
    stripDownloadedPrefix(track.id),
    track.cloudTrackId,
    track.id,
  ]
    .map(toText)
    .filter(Boolean)

export const getTrackContentKey = (track = {}) => {
  const title = normalizeText(track.title || track.name)
  const artist = normalizeText(
    track.artist || track.author || track.uploader || track.singer
  )
  const duration = Math.round(Number(track.duration || track.durationMs) || 0)

  return title ? `${title}::${artist}::${duration}` : ''
}

export const isSameTrack = (left = {}, right = {}) => {
  if (!left || !right) {
    return false
  }

  const leftTokens = new Set(getTrackTokens(left))
  const rightTokens = getTrackTokens(right)

  if (rightTokens.some((token) => leftTokens.has(token))) {
    return true
  }

  const leftContentKey = getTrackContentKey(left)
  const rightContentKey = getTrackContentKey(right)

  return Boolean(leftContentKey && leftContentKey === rightContentKey)
}

export const hasSameTrack = (tracks = [], candidate = {}) =>
  Array.isArray(tracks) && tracks.some((track) => isSameTrack(track, candidate))
