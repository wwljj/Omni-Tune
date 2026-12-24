export const LYRIC_OFFSET_STORAGE_KEY = 'lyrics-offset-ms'
export const MAX_LYRIC_OFFSET_MS = 5000
export const LYRIC_OFFSET_STEP_MS = 100

export const clampLyricOffset = (value) => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) {
    return 0
  }
  return Math.min(MAX_LYRIC_OFFSET_MS, Math.max(-MAX_LYRIC_OFFSET_MS, Math.round(numeric)))
}

export const loadLyricOffsetMs = (storage = globalThis.localStorage) => {
  try {
    return clampLyricOffset(storage?.getItem?.(LYRIC_OFFSET_STORAGE_KEY))
  } catch {
    return 0
  }
}

export const saveLyricOffsetMs = (value, storage = globalThis.localStorage) => {
  const next = clampLyricOffset(value)
  try {
    storage?.setItem?.(LYRIC_OFFSET_STORAGE_KEY, String(next))
  } catch {
    // 忽略存储失败（隐私模式等）
  }
  return next
}

export const formatLyricOffset = (offsetMs) => {
  const seconds = clampLyricOffset(offsetMs) / 1000
  const sign = seconds > 0 ? '+' : ''
  return `${sign}${seconds.toFixed(1)}s`
}
