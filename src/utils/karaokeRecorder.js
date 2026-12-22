import {
  calculateRms,
  clamp,
  createPitchDetector,
  getAudioContextClass,
  getWebAudioSupportState,
  requestMicrophoneStream,
} from './audioUtils'

const getRecorderUnavailableMessage = ({
  requireRecording = false,
  error = null,
} = {}) => {
  const supportState = getWebAudioSupportState()

  if (error?.name === 'NotAllowedError') {
    return '麦克风权限被拒绝，请在浏览器或系统设置里允许访问后再试'
  }

  if (error?.name === 'NotFoundError') {
    return '没有检测到可用的麦克风设备，请先连接麦克风后再试'
  }

  if (error?.name === 'NotReadableError') {
    return '麦克风正被其他应用占用，请关闭占用后再试'
  }

  if (error?.name === 'SecurityError') {
    return '当前页面不是安全环境，麦克风需要 HTTPS 或 localhost 才能启用'
  }

  if (!supportState.hasAudioContext) {
    return '当前浏览器不支持 K歌音频处理'
  }

  if (!supportState.secureContext && !supportState.hasGetUserMedia) {
    return '当前页面不是安全环境，麦克风需要 HTTPS 或 localhost 才能启用'
  }

  if (!supportState.hasGetUserMedia) {
    return '当前浏览器不支持麦克风输入'
  }

  if (requireRecording && !supportState.hasMediaRecorder) {
    return '麦克风和返听可以使用，但当前浏览器不支持直接录音'
  }

  return '当前设备浏览器暂不支持麦克风录制'
}

const getSupportedRecordingMimeType = () => {
  if (typeof MediaRecorder === 'undefined') {
    return ''
  }

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/mp4;codecs=mp4a.40.2',
  ]

  return (
    candidates.find(
      (candidate) =>
        typeof MediaRecorder.isTypeSupported === 'function' &&
        MediaRecorder.isTypeSupported(candidate)
    ) || ''
  )
}

export const isKaraokeRecorderSupported = () => {
  const supportState = getWebAudioSupportState()
  return Boolean(supportState.hasGetUserMedia && supportState.hasAudioContext)
}

class KaraokeRecorder {
  constructor() {
    this.context = null
    this.stream = null
    this.source = null
    this.inputGainNode = null
    this.highpassNode = null
    this.presenceNode = null
    this.compressorNode = null
    this.monitorDryGainNode = null
    this.monitorWetSendNode = null
    this.monitorDelayNode = null
    this.monitorFeedbackNode = null
    this.monitorWetGainNode = null
    this.recordDestination = null
    this.analyserNode = null
    this.analyserBuffer = null
    this.mediaRecorder = null
    this.recordingChunks = []
    this.recordingStopPromise = null
    this.monitorMode = 'off'
    this.monitorLevel = 0.8
    this.micLevel = 1
    this.recordingStartTime = 0
    this.mimeType = ''
    this.pitchDetector = createPitchDetector()
  }

  canRecord() {
    return Boolean(
      this.recordDestination?.stream && getWebAudioSupportState().hasMediaRecorder
    )
  }

  async ensureReady({ micLevel = this.micLevel, monitorLevel = this.monitorLevel, monitorMode = this.monitorMode } = {}) {
    if (!isKaraokeRecorderSupported()) {
      return {
        success: false,
        message: getRecorderUnavailableMessage(),
      }
    }

    if (!this.stream) {
      const requestResult = await requestMicrophoneStream()

      if (!requestResult.success || !requestResult.stream) {
        return {
          success: false,
          message: getRecorderUnavailableMessage({ error: requestResult.error }),
        }
      }

      this.stream = requestResult.stream
    }

    if (!this.context) {
      const AudioContextClass = getAudioContextClass()
      this.context = new AudioContextClass()
    }

    if (this.context.state === 'suspended') {
      try {
        await this.context.resume()
      } catch {
      }
    }

    if (!this.source) {
      this.source = this.context.createMediaStreamSource(this.stream)
      this.inputGainNode = this.context.createGain()
      this.highpassNode = this.context.createBiquadFilter()
      this.highpassNode.type = 'highpass'
      this.highpassNode.frequency.value = 90
      this.presenceNode = this.context.createBiquadFilter()
      this.presenceNode.type = 'highshelf'
      this.presenceNode.frequency.value = 3200
      this.presenceNode.gain.value = 3.4
      this.compressorNode = this.context.createDynamicsCompressor()
      this.compressorNode.threshold.value = -20
      this.compressorNode.knee.value = 10
      this.compressorNode.ratio.value = 2.5
      this.compressorNode.attack.value = 0.002
      this.compressorNode.release.value = 0.16
      this.monitorDryGainNode = this.context.createGain()
      this.monitorWetSendNode = this.context.createGain()
      this.monitorDelayNode = this.context.createDelay(0.25)
      this.monitorDelayNode.delayTime.value = 0.045
      this.monitorFeedbackNode = this.context.createGain()
      this.monitorFeedbackNode.gain.value = 0.12
      this.monitorWetGainNode = this.context.createGain()
      this.recordDestination = this.context.createMediaStreamDestination()
      this.analyserNode = this.context.createAnalyser()
      this.analyserNode.fftSize = 2048
      this.analyserNode.smoothingTimeConstant = 0.72
      this.analyserBuffer = new Float32Array(this.analyserNode.fftSize)

      this.source.connect(this.inputGainNode)
      this.inputGainNode.connect(this.highpassNode)
      this.highpassNode.connect(this.presenceNode)
      this.presenceNode.connect(this.compressorNode)
      this.compressorNode.connect(this.recordDestination)
      this.compressorNode.connect(this.analyserNode)

      this.compressorNode.connect(this.monitorDryGainNode)
      this.monitorDryGainNode.connect(this.context.destination)

      this.compressorNode.connect(this.monitorWetSendNode)
      this.monitorWetSendNode.connect(this.monitorDelayNode)
      this.monitorDelayNode.connect(this.monitorWetGainNode)
      this.monitorWetGainNode.connect(this.context.destination)
      this.monitorDelayNode.connect(this.monitorFeedbackNode)
      this.monitorFeedbackNode.connect(this.monitorDelayNode)
    }

    this.setMicLevel(micLevel)
    this.setMonitorLevel(monitorLevel)
    this.setMonitorMode(monitorMode)
    return { success: true }
  }

  setMicLevel(level = 1) {
    this.micLevel = clamp(level, 0, 2)
    if (!this.context || !this.inputGainNode) {
      return
    }

    this.inputGainNode.gain.setTargetAtTime(
      this.micLevel,
      this.context.currentTime,
      0.02
    )
  }

  setMonitorLevel(level = 0.8) {
    this.monitorLevel = clamp(level, 0, 1.8)
    this.applyMonitorMode()
  }

  setMonitorMode(mode = 'off') {
    this.monitorMode = mode
    this.applyMonitorMode()
  }

  applyMonitorMode() {
    if (!this.context || !this.monitorDryGainNode || !this.monitorWetGainNode) {
      return
    }

    const now = this.context.currentTime
    let dryLevel = 0
    let wetSendLevel = 0
    let wetLevel = 0

    if (this.monitorMode === 'clean') {
      dryLevel = this.monitorLevel
    } else if (this.monitorMode === 'stage') {
      dryLevel = this.monitorLevel * 0.92
      wetSendLevel = this.monitorLevel * 0.26
      wetLevel = this.monitorLevel * 0.28
    }

    this.monitorDryGainNode.gain.setTargetAtTime(dryLevel, now, 0.02)
    this.monitorWetSendNode.gain.setTargetAtTime(wetSendLevel, now, 0.02)
    this.monitorWetGainNode.gain.setTargetAtTime(wetLevel, now, 0.02)
  }

  buildMediaRecorder() {
    if (!this.canRecord()) {
      throw new Error(getRecorderUnavailableMessage({ requireRecording: true }))
    }

    this.mimeType = getSupportedRecordingMimeType()

    if (!this.recordDestination?.stream) {
      throw new Error('录音目标未准备好')
    }

    return this.mimeType
      ? new MediaRecorder(this.recordDestination.stream, {
          mimeType: this.mimeType,
        })
      : new MediaRecorder(this.recordDestination.stream)
  }

  async start({ startTime = 0 } = {}) {
    const readyResult = await this.ensureReady()
    if (!readyResult.success) {
      return readyResult
    }

    try {
      this.cleanupRecorder(false)
      this.pitchDetector.reset()
      this.recordingChunks = []
      this.recordingStartTime = Math.max(startTime, 0)
      const mediaRecorder = this.buildMediaRecorder()

      this.recordingStopPromise = new Promise((resolve, reject) => {
        mediaRecorder.addEventListener('dataavailable', (event) => {
          if (event.data?.size) {
            this.recordingChunks.push(event.data)
          }
        })

        mediaRecorder.addEventListener('error', (event) => {
          reject(event.error || new Error('录制失败'))
        })

        mediaRecorder.addEventListener(
          'stop',
          () => {
            const blob = new Blob(this.recordingChunks, {
              type: this.mimeType || mediaRecorder.mimeType || 'audio/webm',
            })

            resolve({
              blob,
              mimeType: blob.type,
              startTime: this.recordingStartTime,
              duration: blob.size > 0 ? null : 0,
            })
          },
          { once: true }
        )
      })

      this.mediaRecorder = mediaRecorder
      this.mediaRecorder.start(200)
      return {
        success: true,
        mimeType: this.mimeType || this.mediaRecorder.mimeType || 'audio/webm',
      }
    } catch (error) {
      this.cleanupRecorder(false)
      return {
        success: false,
        message: error?.message || '录制初始化失败',
      }
    }
  }

  pause() {
    if (this.mediaRecorder?.state === 'recording') {
      this.mediaRecorder.pause()
    }
  }

  resume() {
    if (this.mediaRecorder?.state === 'paused') {
      this.mediaRecorder.resume()
    }
  }

  async stop() {
    if (!this.mediaRecorder) {
      return {
        success: false,
        message: '当前没有正在录制的内容',
      }
    }

    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop()
    }

    try {
      const result = await this.recordingStopPromise
      this.cleanupRecorder(false)
      if (!result.blob?.size) {
        return {
          success: false,
          message: '录到的内容为空，请重试',
        }
      }

      return {
        success: true,
        ...result,
      }
    } catch (error) {
      this.cleanupRecorder(false)
      return {
        success: false,
        message: error?.message || '录制失败',
      }
    }
  }

  getLiveMetrics() {
    if (!this.context || !this.analyserNode || !this.analyserBuffer) {
      return {
        level: 0,
        pitch: 0,
        voiced: false,
      }
    }

    this.analyserNode.getFloatTimeDomainData(this.analyserBuffer)
    const level = calculateRms(this.analyserBuffer)
    const detectedPitch = this.pitchDetector.process(
      this.analyserBuffer,
      this.context.sampleRate
    )

    return {
      level,
      pitch: detectedPitch.frequency || 0,
      rawPitch: detectedPitch.rawFrequency || 0,
      probability: detectedPitch.probability || 0,
      voiced: level >= 0.01 && detectedPitch.voiced,
    }
  }

  cleanupRecorder(resetStartTime = true) {
    this.recordingChunks = []
    this.recordingStopPromise = null
    this.mediaRecorder = null
    this.pitchDetector.reset()
    if (resetStartTime) {
      this.recordingStartTime = 0
    }
  }

  async destroy() {
    if (this.mediaRecorder?.state && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop()
      } catch {
      }
    }

    this.cleanupRecorder()

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop())
      this.stream = null
    }

    if (this.context?.close) {
      try {
        await this.context.close()
      } catch {
      }
    }

    this.context = null
    this.source = null
    this.inputGainNode = null
    this.highpassNode = null
    this.presenceNode = null
    this.compressorNode = null
    this.monitorDryGainNode = null
    this.monitorWetSendNode = null
    this.monitorDelayNode = null
    this.monitorFeedbackNode = null
    this.monitorWetGainNode = null
    this.recordDestination = null
    this.analyserNode = null
    this.analyserBuffer = null
  }
}

export default KaraokeRecorder
