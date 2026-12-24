export const TRACK_SORT_OPTIONS = [
  { value: 'default', label: '默认顺序' },
  { value: 'title', label: '按歌名' },
  { value: 'artist', label: '按作者' },
  { value: 'duration', label: '按时长' },
]

export const normalizeTrackSort = (sort) =>
  TRACK_SORT_OPTIONS.some((option) => option.value === sort) ? sort : 'default'

export const sortTracks = (tracks, sort) => {
  const list = Array.isArray(tracks) ? tracks.slice() : []
  const normalizedSort = normalizeTrackSort(sort)
  if (normalizedSort === 'title') {
    list.sort((a, b) =>
      String(a?.title || '').localeCompare(String(b?.title || ''), 'zh-CN', {
        numeric: true,
      })
    )
  } else if (normalizedSort === 'artist') {
    list.sort((a, b) =>
      String(a?.artist || '').localeCompare(String(b?.artist || ''), 'zh-CN', {
        numeric: true,
      })
    )
  } else if (normalizedSort === 'duration') {
    list.sort((a, b) => (Number(a?.duration) || 0) - (Number(b?.duration) || 0))
  }
  return list
}

export const hasSameTrackIds = (leftTracks, rightTracks) => {
  const normalize = (tracks) =>
    (Array.isArray(tracks) ? tracks : [])
      .map((track) => String(track?.id ?? '').trim())
      .filter(Boolean)
      .sort()
  const left = normalize(leftTracks)
  const right = normalize(rightTracks)
  if (left.length === 0 || left.length !== right.length) {
    return false
  }
  return left.every((id, index) => id === right[index])
}

export const shuffleTracks = (tracks) => {
  const list = Array.isArray(tracks) ? tracks.slice() : []
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  return list
}
