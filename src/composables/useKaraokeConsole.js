import { reactive } from 'vue'
import KaraokeRecorder, {
  isKaraokeRecorderSupported,
} from '../utils/karaokeRecorder'
import { KARAOKE_PRESETS } from '../constants/karaokePresets'

const clamp = (value, min, max) => {
  return Math.min(Math.max(value, min), max)
}

const state = reactive({
  vocalLevel: KARAOKE_PRESETS.karaoke.vocal,
  accompanimentLevel: KARAOKE_PRESETS.karaoke.accompaniment,
  ambienceLevel: KARAOKE_PRESETS.karaoke.ambience,
  micLevel: 1,
  monitorLevel: 0.9,
  hearSelf: false,
  micReady: false,
  recordingSupported: true,
  recorderPreparing: false,
  recorderMessage: '',
})

let recorder = null

const getMonitorMode = () => {
  return state.hearSelf ? 'stage' : 'off'
}

const applyRecorderLevels = () => {
  if (!recorder) {
    return
  }

  recorder.setMicLevel(state.micLevel)
  recorder.setMonitorLevel(state.monitorLevel)
  recorder.setMonitorMode(getMonitorMode())
}

const createRecorderIfNeeded = () => {
  if (!recorder) {
    recorder = new KaraokeRecorder()
  }

  return recorder
}

const openMicrophone = async () => {
  state.recorderPreparing = true

  try {
    const activeRecorder = createRecorderIfNeeded()
    const result = await activeRecorder.ensureReady({
      micLevel: state.micLevel,
      monitorLevel: state.monitorLevel,
      monitorMode: getMonitorMode(),
    })

    if (!result.success) {
      state.micReady = false
      state.recorderMessage = result.message || '麦克风准备失败'
      return {
        success: false,
        message: state.recorderMessage,
      }
    }

    state.micReady = true
    state.recordingSupported = activeRecorder.canRecord()
    state.recorderMessage = state.recordingSupported
      ? getMonitorMode() === 'off'
        ? '麦克风已就绪，当前是只录不返听。'
        : '麦克风和耳返已就绪。'
      : getMonitorMode() === 'off'
        ? '麦克风已就绪，当前浏览器只能开麦，暂不支持直接录音。'
        : '麦克风和耳返已就绪，当前浏览器暂不支持直接录音。'

    applyRecorderLevels()

    return {
      success: true,
      message: state.recorderMessage,
    }
  } catch (error) {
    state.micReady = false
    state.recordingSupported = false
    state.recorderMessage =
      error?.message || '麦克风权限未开启，请允许访问麦克风后再试'
    return {
      success: false,
      message: state.recorderMessage,
    }
  } finally {
    state.recorderPreparing = false
  }
}

const closeMicrophone = async () => {
  if (recorder) {
    try {
      await recorder.destroy()
    } catch {
    }
  }

  recorder = null
  state.micReady = false
  state.recordingSupported = true
  state.recorderPreparing = false
  state.recorderMessage = '麦克风已关闭。'
}

const setVocalLevel = (value) => {
  state.vocalLevel = clamp(Number(value) || 0, 0, 1.6)
}

const setAccompanimentLevel = (value) => {
  state.accompanimentLevel = clamp(Number(value) || 0, 0, 2.4)
}

const setAmbienceLevel = (value) => {
  state.ambienceLevel = clamp(Number(value) || 0, 0, 0.35)
}

const setMicLevel = (value) => {
  state.micLevel = clamp(Number(value) || 0, 0.4, 1.8)
  if (recorder) {
    recorder.setMicLevel(state.micLevel)
  }
}

const setMonitorLevel = (value) => {
  state.monitorLevel = clamp(Number(value) || 0, 0, 1.4)
  if (recorder) {
    recorder.setMonitorLevel(state.monitorLevel)
  }
}

const setHearSelf = (value) => {
  state.hearSelf = Boolean(value)
  if (recorder) {
    recorder.setMonitorMode(getMonitorMode())
    recorder.setMonitorLevel(state.monitorLevel)
  }

  if (state.micReady) {
    state.recorderMessage = state.hearSelf
      ? state.recordingSupported
        ? '耳返已开启，现在可以直接跟唱并听到自己的歌声。'
        : '耳返已开启，现在可以听到自己的歌声。'
      : '耳返已关闭，当前是只录不返听。'
  }
}

const getRecorderInstance = () => recorder
const getLiveMetrics = () => recorder?.getLiveMetrics?.() || null

export const useKaraokeConsole = () => {
  return {
    state,
    openMicrophone,
    closeMicrophone,
    setVocalLevel,
    setAccompanimentLevel,
    setAmbienceLevel,
    setMicLevel,
    setMonitorLevel,
    setHearSelf,
    getRecorderInstance,
    getLiveMetrics,
    isSupported: isKaraokeRecorderSupported,
  }
}

export default useKaraokeConsole
