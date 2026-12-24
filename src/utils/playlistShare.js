// 歌单分享：把单个歌单打包成可复制的文本（JSON），或从文本导入为本地新歌单
export const PLAYLIST_SHARE_APP = 'omni-tune-playlist'
export const PLAYLIST_SHARE_SCHEMA_VERSION = 1

// 分享时只保留播放所需的轻量字段，避免把缓存/临时地址写进分享文本
const SHARE_TRACK_FIELDS = [
  'bvid',
  'audioId',
  'title',
  'artist',
  'cover',
  'duration',
  'url',
  'source',
  'provider',
  'isCloud',
  'cloudPath',
  'cloudTrackId',
  'isLocal',
  'localId',
]

const pickShareTrack = (track = {}) => {
  const id = track?.id ?? track?.audioId ?? track?.bvid
  if (id == null || id === '') {
    return null
  }

  const picked = { id: String(id) }
  SHARE_TRACK_FIELDS.forEach((field) => {
    const value = track[field]
    if (value !== undefined && value !== null && value !== '') {
      picked[field] = value
    }
  })

  return picked
}

export const buildPlaylistSharePayload = (playlist = {}) => ({
  app: PLAYLIST_SHARE_APP,
  schemaVersion: PLAYLIST_SHARE_SCHEMA_VERSION,
  exportedAt: new Date().toISOString(),
  playlist: {
    name: String(playlist?.name || '').trim() || '未命名歌单',
    description: String(playlist?.description || '').trim(),
    cover: String(playlist?.cover || '').trim(),
    tracks: (Array.isArray(playlist?.tracks) ? playlist.tracks : [])
      .map(pickShareTrack)
      .filter(Boolean),
  },
})

export const serializePlaylistShare = (payload) => JSON.stringify(payload)

export const parsePlaylistShareText = (text = '') => {
  if (!text || typeof text !== 'string') {
    return { ok: false, error: '分享内容为空' }
  }

  const trimmed = text.trim()
  let parsed
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return { ok: false, error: '不是有效的歌单分享文本' }
  }

  if (!parsed || typeof parsed !== 'object' || parsed.app !== PLAYLIST_SHARE_APP) {
    return { ok: false, error: '不是 Omni-Tune 的歌单分享文本' }
  }

  const playlist = parsed.playlist
  if (!playlist || typeof playlist !== 'object' || !Array.isArray(playlist.tracks)) {
    return { ok: false, error: '歌单分享内容缺少曲目列表' }
  }

  return { ok: true, payload: parsed }
}

export const summarizePlaylistSharePayload = (payload) => ({
  name: String(payload?.playlist?.name || '').trim() || '未命名歌单',
  description: String(payload?.playlist?.description || '').trim(),
  cover: String(payload?.playlist?.cover || '').trim(),
  trackCount: Array.isArray(payload?.playlist?.tracks) ? payload.playlist.tracks.length : 0,
})

const makeUniquePlaylistName = (baseName, existingPlaylists = []) => {
  const usedNames = new Set(
    (Array.isArray(existingPlaylists) ? existingPlaylists : [])
      .map((playlist) => String(playlist?.name || '').trim())
      .filter(Boolean)
  )
  const base = String(baseName || '').trim() || '未命名歌单'
  if (!usedNames.has(base)) {
    return base
  }

  let suffix = 2
  while (usedNames.has(`${base} (${suffix})`)) {
    suffix += 1
  }

  return `${base} (${suffix})`
}

const makeUniquePlaylistId = (existingPlaylists = []) => {
  const usedIds = new Set(
    (Array.isArray(existingPlaylists) ? existingPlaylists : []).map((playlist) =>
      String(playlist?.id ?? playlist?._id ?? '')
    )
  )
  let candidate = String(Date.now())
  while (usedIds.has(candidate)) {
    candidate = String(Number(candidate) + 1)
  }
  return candidate
}

export const createPlaylistFromSharePayload = (payload, existingPlaylists = []) => {
  const summary = summarizePlaylistSharePayload(payload)
  const now = new Date().toISOString()
  const tracks = (payload?.playlist?.tracks || []).map(pickShareTrack).filter(Boolean)

  return {
    id: makeUniquePlaylistId(existingPlaylists),
    name: makeUniquePlaylistName(summary.name, existingPlaylists),
    description: summary.description,
    cover: summary.cover,
    tracks,
    createdAt: now,
    updatedAt: now,
  }
}

// 校验/规范化用户手填的歌单封面地址（只接受 http/https/data 或空字符串）
export const normalizePlaylistCover = (value = '') => {
  const text = String(value || '').trim()
  if (!text) return ''
  if (/^https?:\/\//i.test(text) || /^data:image\//i.test(text)) {
    return text
  }
  return ''
}

export const normalizePlaylistDescription = (value = '', { maxLength = 300 } = {}) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
