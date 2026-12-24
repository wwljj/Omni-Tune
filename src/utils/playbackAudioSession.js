// iOS Safari 16.4+ 的 AudioSession API：声明成 playback，系统才不会把网页音频
// 当成普通音效、在锁屏/切后台后很快回收。必须在用户手势内、音频开始前调用。
// 可用 ?audioSession=0 或 localStorage omnitune_disable_audio_session=1 关闭。

const AUDIO_SESSION_DISABLE_STORAGE_KEY = 'omnitune_disable_audio_session'

const isAudioSessionDisabledByConfig = () => {
  if (typeof window === 'undefined') {
    return false
  }
  try {
    const params = new URLSearchParams(window.location.search)
    const paramValue = params.get('audioSession')
    if (paramValue === '0' || paramValue === 'off' || paramValue === 'false') {
      return true
    }
    if (window.localStorage?.getItem(AUDIO_SESSION_DISABLE_STORAGE_KEY) === '1') {
      return true
    }
  } catch {}
  return false
}

export const getAudioSessionState = () => {
  const supported = typeof navigator !== 'undefined' && 'audioSession' in navigator
  let type = null
  if (supported) {
    try {
      type = navigator.audioSession.type
    } catch {}
  }
  return {
    supported,
    type,
    disabledByConfig: isAudioSessionDisabledByConfig(),
  }
}

export const ensurePlaybackAudioSession = () => {
  const state = getAudioSessionState()
  if (!state.supported || state.disabledByConfig) {
    return false
  }
  if (state.type === 'playback') {
    return true
  }
  try {
    navigator.audioSession.type = 'playback'
    return true
  } catch {
    return false
  }
}
