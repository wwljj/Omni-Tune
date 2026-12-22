import { SoundTouchNode } from '@soundtouchjs/audio-worklet'
import processorUrl from '@soundtouchjs/audio-worklet/processor?url'
import { KARAOKE_PRESETS } from '../constants/karaokePresets'

class KaraokeEngine {
  constructor() {
    this.context = null
    this.workletContext = null
    this.workletReady = false
    this.workletRegistrationPromise = null
    this.currentElement = null
    this.source = null
    this.soundTouchNode = null
    this.pitchSemitones = 0
    this.pitchSupported = false
    this.levels = { ...KARAOKE_PRESETS.original }
    this.vocalGain = null
    this.accompanimentGain = null
    this.dryGain = null
    this.ambienceSend = null
    this.ambienceGain = null
    this.delay = null
    this.feedbackGain = null
    this.connectedNodes = []
  }

  getAudioContextClass() {
    if (typeof window === 'undefined') {
      return null
    }

    return window.AudioContext || window.webkitAudioContext || null
  }

  async ensureContext() {
    const AudioContextClass = this.getAudioContextClass()
    if (!AudioContextClass) {
      return null
    }

    if (!this.context) {
      this.context = new AudioContextClass()
    }

    if (this.context.state === 'suspended') {
      try {
        await this.context.resume()
      } catch {
        return this.context
      }
    }

    return this.context
  }

  rememberNode(node) {
    this.connectedNodes.push(node)
    return node
  }

  disconnectCurrentGraph({ preserveSource = false } = {}) {
    this.connectedNodes.forEach((node) => {
      try {
        node.disconnect()
      } catch {
      }
    })
    this.connectedNodes = []

    if (!preserveSource) {
      this.source = null
      this.currentElement = null
    }

    this.soundTouchNode = null
    this.pitchSupported = false
    this.vocalGain = null
    this.accompanimentGain = null
    this.dryGain = null
    this.ambienceSend = null
    this.ambienceGain = null
    this.delay = null
    this.feedbackGain = null
  }

  async ensurePitchProcessor(context) {
    if (!context?.audioWorklet) {
      return false
    }

    if (this.workletContext !== context) {
      this.workletContext = context
      this.workletReady = false
      this.workletRegistrationPromise = null
    }

    if (this.workletReady) {
      return true
    }

    if (!this.workletRegistrationPromise) {
      this.workletRegistrationPromise = SoundTouchNode.register(
        context,
        processorUrl
      )
        .then(() => {
          this.workletReady = true
          return true
        })
        .catch(() => {
          this.workletReady = false
          return false
        })
        .finally(() => {
          this.workletRegistrationPromise = null
        })
    }

    return this.workletRegistrationPromise
  }

  applyPitchSemitones() {
    if (!this.soundTouchNode?.pitchSemitones || !this.context) {
      return
    }

    const now = this.context.currentTime
    this.soundTouchNode.playbackRate.setValueAtTime(1, now)
    this.soundTouchNode.pitch.setValueAtTime(1, now)
    this.soundTouchNode.pitchSemitones.setTargetAtTime(
      this.pitchSemitones,
      now,
      0.02
    )
  }

  setPitchSemitones(value = 0) {
    const previousValue = this.pitchSemitones
    this.pitchSemitones = Number.isFinite(value) ? value : 0

    if (
      this.currentElement &&
      this.source &&
      (previousValue === 0) !== (this.pitchSemitones === 0)
    ) {
      void this.rebuildGraph()
      return this.pitchSupported
    }

    this.applyPitchSemitones()
    return this.pitchSupported
  }

  connectStereoMix(splitter, context) {
    const vocalMerger = this.rememberNode(context.createChannelMerger(2))
    const accompanimentMerger = this.rememberNode(context.createChannelMerger(2))

    const vocalLeftFromLeft = this.rememberNode(context.createGain())
    vocalLeftFromLeft.gain.value = 0.5
    const vocalLeftFromRight = this.rememberNode(context.createGain())
    vocalLeftFromRight.gain.value = 0.5
    const vocalRightFromLeft = this.rememberNode(context.createGain())
    vocalRightFromLeft.gain.value = 0.5
    const vocalRightFromRight = this.rememberNode(context.createGain())
    vocalRightFromRight.gain.value = 0.5

    splitter.connect(vocalLeftFromLeft, 0)
    splitter.connect(vocalLeftFromRight, 1)
    splitter.connect(vocalRightFromLeft, 0)
    splitter.connect(vocalRightFromRight, 1)

    vocalLeftFromLeft.connect(vocalMerger, 0, 0)
    vocalLeftFromRight.connect(vocalMerger, 0, 0)
    vocalRightFromLeft.connect(vocalMerger, 0, 1)
    vocalRightFromRight.connect(vocalMerger, 0, 1)

    const accompanimentLeftFromLeft = this.rememberNode(context.createGain())
    accompanimentLeftFromLeft.gain.value = 0.5
    const accompanimentLeftFromRight = this.rememberNode(context.createGain())
    accompanimentLeftFromRight.gain.value = -0.5
    const accompanimentRightFromLeft = this.rememberNode(context.createGain())
    accompanimentRightFromLeft.gain.value = -0.5
    const accompanimentRightFromRight = this.rememberNode(context.createGain())
    accompanimentRightFromRight.gain.value = 0.5

    splitter.connect(accompanimentLeftFromLeft, 0)
    splitter.connect(accompanimentLeftFromRight, 1)
    splitter.connect(accompanimentRightFromLeft, 0)
    splitter.connect(accompanimentRightFromRight, 1)

    accompanimentLeftFromLeft.connect(accompanimentMerger, 0, 0)
    accompanimentLeftFromRight.connect(accompanimentMerger, 0, 0)
    accompanimentRightFromLeft.connect(accompanimentMerger, 0, 1)
    accompanimentRightFromRight.connect(accompanimentMerger, 0, 1)

    this.vocalGain = this.rememberNode(context.createGain())
    this.accompanimentGain = this.rememberNode(context.createGain())
    this.dryGain = this.rememberNode(context.createGain())
    this.ambienceSend = this.rememberNode(context.createGain())
    this.delay = this.rememberNode(context.createDelay(0.35))
    this.feedbackGain = this.rememberNode(context.createGain())
    this.ambienceGain = this.rememberNode(context.createGain())

    vocalMerger.connect(this.vocalGain)
    accompanimentMerger.connect(this.accompanimentGain)
    this.vocalGain.connect(this.dryGain)
    this.accompanimentGain.connect(this.dryGain)
    this.dryGain.connect(context.destination)

    this.vocalGain.connect(this.ambienceSend)
    this.accompanimentGain.connect(this.ambienceSend)
    this.ambienceSend.connect(this.delay)
    this.delay.connect(this.ambienceGain)
    this.ambienceGain.connect(context.destination)
    this.delay.connect(this.feedbackGain)
    this.feedbackGain.connect(this.delay)
  }

  async buildGraph() {
    if (!this.context || !this.source) {
      return { success: false, reason: 'missing-source-node' }
    }

    if (!this.connectedNodes.includes(this.source)) {
      this.connectedNodes.push(this.source)
    }

    const shouldUsePitchProcessor =
      this.pitchSemitones !== 0 && (await this.ensurePitchProcessor(this.context))
    const splitter = this.rememberNode(this.context.createChannelSplitter(2))

    if (shouldUsePitchProcessor) {
      this.soundTouchNode = this.rememberNode(new SoundTouchNode(this.context))
      this.pitchSupported = true
      this.source.connect(this.soundTouchNode)
      this.soundTouchNode.connect(splitter)
    } else {
      this.pitchSupported = false
      this.source.connect(splitter)
    }

    if (this.currentElement) {
      if ('preservesPitch' in this.currentElement) {
        this.currentElement.preservesPitch = false
      }
      if ('mozPreservesPitch' in this.currentElement) {
        this.currentElement.mozPreservesPitch = false
      }
      if ('webkitPreservesPitch' in this.currentElement) {
        this.currentElement.webkitPreservesPitch = false
      }
    }

    this.connectStereoMix(splitter, this.context)
    this.applyLevels(this.levels)
    this.applyPitchSemitones()
    return { success: true, pitchSupported: this.pitchSupported }
  }

  async rebuildGraph() {
    if (!this.context || !this.source || !this.currentElement) {
      return { success: false, reason: 'missing-active-element' }
    }

    this.disconnectCurrentGraph({ preserveSource: true })
    return this.buildGraph()
  }

  async attach(mediaElement) {
    if (!mediaElement) {
      return { success: false, reason: 'missing-media-element' }
    }

    const context = await this.ensureContext()
    if (!context) {
      return { success: false, reason: 'unsupported' }
    }

    if (this.currentElement === mediaElement && this.source) {
      this.applyLevels(this.levels)
      this.applyPitchSemitones()
      return { success: true, pitchSupported: this.pitchSupported }
    }

    this.disconnectCurrentGraph()

    try {
      this.currentElement = mediaElement
      this.source = this.rememberNode(context.createMediaElementSource(mediaElement))
      return this.buildGraph()
    } catch (error) {
      this.disconnectCurrentGraph()
      return { success: false, reason: error.message || 'attach-failed' }
    }
  }

  applyLevels(levels = {}) {
    this.levels = {
      ...this.levels,
      ...levels,
    }

    if (!this.context) {
      return
    }

    const now = this.context.currentTime

    if (this.vocalGain) {
      this.vocalGain.gain.setTargetAtTime(this.levels.vocal, now, 0.02)
    }

    if (this.accompanimentGain) {
      this.accompanimentGain.gain.setTargetAtTime(
        this.levels.accompaniment,
        now,
        0.02
      )
    }

    if (this.delay) {
      this.delay.delayTime.setTargetAtTime(
        0.06 + this.levels.ambience * 0.05,
        now,
        0.02
      )
    }

    if (this.feedbackGain) {
      this.feedbackGain.gain.setTargetAtTime(
        0.015 + this.levels.ambience * 0.12,
        now,
        0.02
      )
    }

    if (this.ambienceSend) {
      this.ambienceSend.gain.setTargetAtTime(
        0.004 + this.levels.ambience * 0.08,
        now,
        0.02
      )
    }

    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(
        0.01 + this.levels.ambience * 0.08,
        now,
        0.02
      )
    }

    if (this.dryGain) {
      this.dryGain.gain.setTargetAtTime(
        this.levels.output || 1,
        now,
        0.02
      )
    }
  }

  applyPreset(presetName) {
    const preset = KARAOKE_PRESETS[presetName] || KARAOKE_PRESETS.original
    this.applyLevels(preset)
    return preset
  }

  reset() {
    this.applyPreset('original')
    this.setPitchSemitones(0)
  }
}

const karaokeEngine = new KaraokeEngine()

export { KARAOKE_PRESETS }
export default karaokeEngine
