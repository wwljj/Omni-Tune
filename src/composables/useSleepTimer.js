import { ref, computed, watch } from 'vue'
import { toastInfo } from '../utils/toast'

const SLEEP_MINUTE_OPTIONS = [30, 60, 90]

const sleepMode = ref('off')
const sleepMinutes = ref(0)
const sleepUntil = ref(0)
const sleepRemainingMs = ref(0)
const sleepTrackId = ref(null)

let tickTimer = null
let boundStore = null
let watchersBound = false

const clearTick = () => {
  if (tickTimer) {
    clearInterval(tickTimer)
    tickTimer = null
  }
}

const resetTimerState = () => {
  clearTick()
  sleepMode.value = 'off'
  sleepMinutes.value = 0
  sleepUntil.value = 0
  sleepRemainingMs.value = 0
  sleepTrackId.value = null
  if (boundStore) {
    boundStore.sleepStopAfterTrackId = null
  }
}

const finishTimer = (message, { pause = true } = {}) => {
  const store = boundStore
  resetTimerState()
  if (store && pause) {
    store.pauseAudio()
  }
  if (message) {
    toastInfo(message)
  }
}

const tick = () => {
  if (sleepMode.value !== 'minutes' || !sleepUntil.value) {
    clearTick()
    return
  }

  const remaining = sleepUntil.value - Date.now()
  sleepRemainingMs.value = Math.max(0, remaining)
  if (remaining <= 0) {
    finishTimer('睡眠定时结束，已暂停播放')
  }
}

const startMinuteTimer = (minutes) => {
  const store = boundStore
  if (!store) {
    return
  }

  const normalized = Math.max(1, Math.round(Number(minutes) || 0))
  if (!normalized) {
    return
  }

  clearTick()
  sleepMode.value = 'minutes'
  sleepMinutes.value = normalized
  sleepUntil.value = Date.now() + normalized * 60 * 1000
  sleepRemainingMs.value = normalized * 60 * 1000
  sleepTrackId.value = null
  store.sleepStopAfterTrackId = null
  tickTimer = setInterval(tick, 1000)
  toastInfo(`睡眠定时已设为 ${normalized} 分钟后暂停播放`)
}

const startTrackEndTimer = () => {
  const store = boundStore
  if (!store) {
    return
  }

  const track = store.currentAudio
  if (!track?.id) {
    toastInfo('请先播放一首歌曲')
    return
  }

  clearTick()
  sleepMode.value = 'track'
  sleepMinutes.value = 0
  sleepUntil.value = 0
  sleepRemainingMs.value = 0
  sleepTrackId.value = track.id
  store.sleepStopAfterTrackId = track.id
  toastInfo('将在当前歌曲播完后暂停播放')
}

const stopSleepTimer = ({ silent = false } = {}) => {
  const wasActive = sleepMode.value !== 'off'
  resetTimerState()
  if (wasActive && !silent) {
    toastInfo('已关闭睡眠定时')
  }
}

const formatRemaining = (ms) => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function useSleepTimer(audioStore) {
  boundStore = audioStore

  if (!watchersBound) {
    watchersBound = true

    watch(
      () => audioStore.endedEventNonce,
      () => {
        if (sleepMode.value === 'track') {
          finishTimer('已播完当前歌曲，睡眠定时结束', { pause: false })
        }
      }
    )

    watch(
      () => audioStore.currentAudio?.id,
      (nextId) => {
        if (sleepMode.value === 'track' && nextId && nextId !== sleepTrackId.value) {
          sleepTrackId.value = nextId
          audioStore.sleepStopAfterTrackId = nextId
        }
      }
    )
  }

  const sleepStatusLabel = computed(() => {
    if (sleepMode.value === 'minutes') {
      return `${sleepMinutes.value} 分钟后暂停 · 剩余 ${formatRemaining(sleepRemainingMs.value)}`
    }
    if (sleepMode.value === 'track') {
      return '当前歌曲播完后暂停'
    }
    return ''
  })

  return {
    sleepMode,
    sleepMinutes,
    sleepRemainingMs,
    sleepTrackId,
    sleepOptions: SLEEP_MINUTE_OPTIONS,
    sleepStatusLabel,
    startMinuteTimer,
    startTrackEndTimer,
    stopSleepTimer,
  }
}
