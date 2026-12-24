// 是否允许把 IndexedDB 音频缓存当作播放源（以及写入背景缓存）。
// 真机诊断日志显示：iOS Safari 对 IndexedDB 里取出的 Blob 生成的对象 URL 调用 play()
// 会立刻抛 NotSupportedError，然后才回退到 playback-cache stream，白等一次失败重试；
// 因此 iOS 上禁用 IndexedDB 音频缓存，首播统一走 playback-cache stream / 代理流。
export const shouldUseAudioCacheForTrack = (
  audio = {},
  { sourceUrlOverride = null, isIOS = false } = {}
) =>
  Boolean(
    audio &&
    !sourceUrlOverride &&
    !audio.isLocal &&
    !audio._skipAudioCache &&
    !audio._audioCacheRetried &&
    !isIOS
  )
