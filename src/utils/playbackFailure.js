const INTERNAL_FIELD_PREFIX = '_'

/**
 * 去掉播放过程中挂在曲目上的内部临时字段（_audioCacheRetried 等），
 * 避免把重试状态带进下一次播放或持久化。
 */
export const stripRuntimePlaybackFlags = (audio) => {
  if (!audio || typeof audio !== 'object') {
    return null
  }

  const clean = { ...audio }
  for (const key of Object.keys(clean)) {
    if (key.startsWith(INTERNAL_FIELD_PREFIX)) {
      delete clean[key]
    }
  }
  return clean
}

/**
 * 生成播放失败记录，供 PlayerBar 展示「一键重试」。
 */
export const createPlaybackFailureRecord = (
  audio,
  { message = '', at = Date.now(), trackId = null } = {}
) => {
  const track = stripRuntimePlaybackFlags(audio)
  const resolvedId = trackId != null ? String(trackId) : track?.id != null ? String(track.id) : null
  if (!track || !resolvedId) {
    return null
  }

  return {
    track,
    trackId: resolvedId,
    message: message || `"${track.title || '当前歌曲'}" 播放失败`,
    at: Number.isFinite(at) ? at : Date.now(),
  }
}

export const removeFailedTrackId = (failedIds, trackId) => {
  if (!Array.isArray(failedIds)) {
    return []
  }
  if (trackId == null) {
    return [...failedIds]
  }
  const target = String(trackId)
  return failedIds.filter((id) => String(id) !== target)
}
