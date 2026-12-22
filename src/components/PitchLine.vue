<template>
  <section class="pitch-line-card"
           :class="{ empty: !hasTemplateNotes }">
    <div ref="canvasHost"
         class="pitch-line-canvas-host">
      <canvas ref="canvasRef"
              class="pitch-line-canvas"></canvas>
    </div>
    <div v-if="!hasTemplateNotes"
         class="pitch-line-empty">
      音准模板准备中
    </div>
    <div class="pitch-line-score">
      {{ displayRealtimeScore }}
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { frequencyToMidi } from '../utils/scoreUtils'

const props = defineProps({
  templateData: {
    type: Object,
    default: null,
  },
  currentTimeMs: {
    type: Number,
    default: 0,
  },
  isPlaying: {
    type: Boolean,
    default: false,
  },
  liveSamples: {
    type: Array,
    default: () => [],
  },
  realtimeScore: {
    type: Number,
    default: 0,
  },
  averageScore: {
    type: Number,
    default: 0,
  },
  pitchScore: {
    type: Number,
    default: 0,
  },
  rhythmScore: {
    type: Number,
    default: 0,
  },
  leadMs: {
    type: Number,
    default: 1800,
  },
  visibleWindowMs: {
    type: Number,
    default: 7600,
  },
  canvasHeight: {
    type: Number,
    default: 72,
  },
})

const canvasRef = ref(null)
const canvasHost = ref(null)
let resizeObserver = null
let frameToken = 0
let animationToken = 0
let syncedTimeMs = 0
let syncedAt = 0
let displayTimeMs = 0

const displayRealtimeScore = computed(() => {
  return `${Math.round(Math.max(props.realtimeScore || 0, 0))}分`
})

const displayAverageScore = computed(() => {
  return `${Math.round(Math.max(props.averageScore || 0, 0))}分`
})

const hasTemplateNotes = computed(() => {
  return (
    Array.isArray(props.templateData?.notes) &&
    props.templateData.notes.length > 0
  )
})

const syncPlaybackTime = (timeMs = props.currentTimeMs) => {
  syncedTimeMs = Math.max(Number(timeMs) || 0, 0)
  syncedAt = performance.now()
  displayTimeMs = syncedTimeMs
}

const updateDisplayTime = () => {
  if (!props.isPlaying) {
    displayTimeMs = syncedTimeMs
    return
  }

  const elapsed = Math.max(performance.now() - syncedAt, 0)
  displayTimeMs = syncedTimeMs + elapsed
}

const getWindowConfig = () => {
  const visibleDuration = Math.max(props.visibleWindowMs, 1000)
  const leadDuration = Math.min(
    Math.max(props.leadMs, 400),
    visibleDuration * 0.45
  )
  const start = Math.max(displayTimeMs - leadDuration, 0)
  return {
    start,
    end: start + visibleDuration,
    duration: visibleDuration,
    markerTime: displayTimeMs,
  }
}

const getVisibleNotes = (windowConfig) => {
  const notes = props.templateData?.notes || []
  return notes.filter((note) => {
    const noteStart = Number(note.start ?? 0)
    const noteDuration = Math.max(Number(note.duration ?? 0), 0)
    const noteEnd = noteStart + noteDuration

    return noteEnd >= windowConfig.start && noteStart <= windowConfig.end
  })
}

const getVisibleSamples = (windowConfig) => {
  return (props.liveSamples || []).filter((sample) => {
    const time = Number(sample?.timeMs ?? -1)
    return time >= windowConfig.start - 220 && time <= windowConfig.end + 220
  })
}

const getPitchRange = (notes, samples) => {
  const midiValues = []

  notes.forEach((note) => {
    if (Number.isFinite(note?.targetMidi)) {
      midiValues.push(Number(note.targetMidi))
      return
    }

    const midi = frequencyToMidi(Number(note?.targetPitch))
    if (Number.isFinite(midi)) {
      midiValues.push(midi)
    }
  })

  samples.forEach((sample) => {
    const midi = frequencyToMidi(Number(sample?.frequency))
    if (Number.isFinite(midi)) {
      midiValues.push(midi)
    }
  })

  if (midiValues.length === 0) {
    return {
      minMidi: 48,
      maxMidi: 72,
    }
  }

  const minMidi = Math.floor(Math.min(...midiValues)) - 2
  const maxMidi = Math.ceil(Math.max(...midiValues)) + 2

  return {
    minMidi,
    maxMidi: Math.max(maxMidi, minMidi + 12),
  }
}

const mapTimeToX = (timeMs, windowConfig, width, paddingX) => {
  return (
    paddingX +
    ((timeMs - windowConfig.start) / windowConfig.duration) *
      (width - paddingX * 2)
  )
}

const mapMidiToY = (midi, range, height, paddingTop, paddingBottom) => {
  const availableHeight = height - paddingTop - paddingBottom
  const normalized =
    (midi - range.minMidi) / Math.max(range.maxMidi - range.minMidi, 1)
  return height - paddingBottom - normalized * availableHeight
}

const roundedRect = (context, x, y, width, height, radius) => {
  const safeRadius = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + safeRadius, y)
  context.arcTo(x + width, y, x + width, y + height, safeRadius)
  context.arcTo(x + width, y + height, x, y + height, safeRadius)
  context.arcTo(x, y + height, x, y, safeRadius)
  context.arcTo(x, y, x + width, y, safeRadius)
  context.closePath()
}

const drawPitchGrid = (
  context,
  width,
  height,
  range,
  paddingX,
  paddingTop,
  paddingBottom
) => {
  context.save()
  context.strokeStyle = 'rgba(148, 163, 184, 0.10)'
  context.lineWidth = 1

  const laneCount = Math.max(Math.ceil(range.maxMidi - range.minMidi), 6)
  for (let index = 0; index <= laneCount; index += 1) {
    const midi =
      range.minMidi + ((range.maxMidi - range.minMidi) / laneCount) * index
    const y = mapMidiToY(midi, range, height, paddingTop, paddingBottom)
    context.beginPath()
    context.moveTo(paddingX, y)
    context.lineTo(width - paddingX, y)
    context.stroke()
  }

  const columnCount = 8
  for (let index = 0; index <= columnCount; index += 1) {
    const x = paddingX + ((width - paddingX * 2) / columnCount) * index
    context.beginPath()
    context.moveTo(x, paddingTop)
    context.lineTo(x, height - paddingBottom)
    context.stroke()
  }

  context.restore()
}

const drawStandardNotes = (
  context,
  notes,
  windowConfig,
  range,
  width,
  height,
  paddingX,
  paddingTop,
  paddingBottom
) => {
  context.save()

  notes.forEach((note) => {
    const noteStart = Number(note.start ?? 0)
    const noteDuration = Math.max(Number(note.duration ?? 0), 120)
    const noteEnd = noteStart + noteDuration
    const noteMidi = Number.isFinite(note.targetMidi)
      ? Number(note.targetMidi)
      : frequencyToMidi(Number(note.targetPitch))

    if (!Number.isFinite(noteMidi)) {
      return
    }

    const x = mapTimeToX(noteStart, windowConfig, width, paddingX)
    const endX = mapTimeToX(noteEnd, windowConfig, width, paddingX)
    const y = mapMidiToY(noteMidi, range, height, paddingTop, paddingBottom)
    const barWidth = Math.max(endX - x, 18)
    const barHeight = 5

    context.fillStyle = 'rgba(156, 163, 175, 0.92)'
    context.strokeStyle = 'rgba(229, 231, 235, 0.12)'
    roundedRect(context, x, y - barHeight / 2, barWidth, barHeight, 3)
    context.fill()
    context.stroke()
  })

  context.restore()
}

const drawCurrentMarker = (
  context,
  windowConfig,
  width,
  height,
  paddingX,
  paddingTop,
  paddingBottom
) => {
  const markerX = mapTimeToX(
    windowConfig.markerTime,
    windowConfig,
    width,
    paddingX
  )

  context.save()
  const markerGradient = context.createLinearGradient(
    0,
    paddingTop,
    0,
    height - paddingBottom
  )
  markerGradient.addColorStop(0, 'rgba(96, 165, 250, 0)')
  markerGradient.addColorStop(0.18, 'rgba(96, 165, 250, 0.78)')
  markerGradient.addColorStop(0.82, 'rgba(14, 165, 233, 0.82)')
  markerGradient.addColorStop(1, 'rgba(96, 165, 250, 0)')
  context.strokeStyle = markerGradient
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(markerX, paddingTop)
  context.lineTo(markerX, height - paddingBottom)
  context.stroke()

  context.fillStyle = 'rgba(56, 189, 248, 0.9)'
  context.beginPath()
  context.arc(markerX, height - paddingBottom + 5, 4, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

const drawUserTrace = (
  context,
  samples,
  windowConfig,
  range,
  width,
  height,
  paddingX,
  paddingTop,
  paddingBottom
) => {
  if (!samples.length) {
    return
  }

  const buildSegments = () => {
    const segments = []
    let currentSegment = []

    samples.forEach((sample) => {
      const frequency = Number(sample?.frequency ?? 0)
      const timeMs = Number(sample?.timeMs ?? 0)
      const voiced = Boolean(sample?.voiced && frequency > 0)
      const gap =
        currentSegment.length > 0
          ? timeMs - currentSegment[currentSegment.length - 1].timeMs
          : 0

      if (!voiced) {
        if (currentSegment.length > 1) {
          segments.push(currentSegment)
        }
        currentSegment = []
        return
      }

      const midi = frequencyToMidi(frequency)
      if (!Number.isFinite(midi)) {
        return
      }

      const point = {
        timeMs,
        x: mapTimeToX(timeMs, windowConfig, width, paddingX),
        y: mapMidiToY(midi, range, height, paddingTop, paddingBottom),
      }

      if (gap > 260 && currentSegment.length > 1) {
        segments.push(currentSegment)
        currentSegment = [point]
      } else {
        currentSegment.push(point)
      }
    })

    if (currentSegment.length > 1) {
      segments.push(currentSegment)
    }

    return segments
  }

  const segments = buildSegments()
  if (!segments.length) {
    return
  }

  context.save()
  const traceGradient = context.createLinearGradient(0, 0, width, 0)
  traceGradient.addColorStop(0, 'rgba(56, 189, 248, 0.96)')
  traceGradient.addColorStop(0.55, 'rgba(59, 130, 246, 0.96)')
  traceGradient.addColorStop(1, 'rgba(96, 165, 250, 0.96)')
  context.strokeStyle = traceGradient
  context.lineWidth = 3.2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.shadowColor = 'rgba(59, 130, 246, 0.24)'
  context.shadowBlur = 8

  segments.forEach((segment) => {
    context.beginPath()
    context.moveTo(segment[0].x, segment[0].y)

    for (let index = 1; index < segment.length; index += 1) {
      const previous = segment[index - 1]
      const current = segment[index]
      const controlX = (previous.x + current.x) / 2
      context.quadraticCurveTo(
        previous.x,
        previous.y,
        controlX,
        (previous.y + current.y) / 2
      )
    }

    const last = segment[segment.length - 1]
    context.lineTo(last.x, last.y)
    context.stroke()
  })

  const latestSegment = segments[segments.length - 1]
  const latestPoint = latestSegment
    ? latestSegment[latestSegment.length - 1]
    : null
  if (latestPoint) {
    context.fillStyle = '#60a5fa'
    context.beginPath()
    context.arc(latestPoint.x, latestPoint.y, 4.5, 0, Math.PI * 2)
    context.fill()
  }

  context.restore()
}

const drawScoreBands = (context, width, height, paddingX, paddingTop) => {
  const bandY = paddingTop - 8
  const bandHeight = 4

  context.save()
  const scoreGradient = context.createLinearGradient(
    paddingX,
    0,
    width - paddingX,
    0
  )
  scoreGradient.addColorStop(0, 'rgba(244, 63, 94, 0.18)')
  scoreGradient.addColorStop(0.45, 'rgba(251, 191, 36, 0.18)')
  scoreGradient.addColorStop(1, 'rgba(56, 189, 248, 0.18)')
  context.fillStyle = scoreGradient
  roundedRect(context, paddingX, bandY, width - paddingX * 2, bandHeight, 999)
  context.fill()
  context.restore()
}

const render = () => {
  const canvas = canvasRef.value
  const host = canvasHost.value
  if (!canvas || !host) {
    return
  }

  const hostWidth = Math.max(host.clientWidth, 280)
  const hostHeight = Math.max(props.canvasHeight, 132)
  const ratio = window.devicePixelRatio || 1
  const width = Math.round(hostWidth * ratio)
  const height = Math.round(hostHeight * ratio)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
    canvas.style.width = `${hostWidth}px`
    canvas.style.height = `${hostHeight}px`
  }

  const context = canvas.getContext('2d')
  if (!context) {
    return
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, hostWidth, hostHeight)

  const paddingX = 10
  const paddingTop = 10
  const paddingBottom = 10
  const windowConfig = getWindowConfig()
  const visibleNotes = getVisibleNotes(windowConfig)
  const visibleSamples = getVisibleSamples(windowConfig)
  const pitchRange = getPitchRange(visibleNotes, visibleSamples)

  const background = context.createLinearGradient(0, 0, 0, hostHeight)
  background.addColorStop(0, 'rgba(14, 23, 38, 0.96)')
  background.addColorStop(1, 'rgba(9, 14, 24, 0.98)')
  context.fillStyle = background
  context.fillRect(0, 0, hostWidth, hostHeight)

  drawPitchGrid(
    context,
    hostWidth,
    hostHeight,
    pitchRange,
    paddingX,
    paddingTop,
    paddingBottom
  )
  drawStandardNotes(
    context,
    visibleNotes,
    windowConfig,
    pitchRange,
    hostWidth,
    hostHeight,
    paddingX,
    paddingTop,
    paddingBottom
  )
  drawUserTrace(
    context,
    visibleSamples,
    windowConfig,
    pitchRange,
    hostWidth,
    hostHeight,
    paddingX,
    paddingTop,
    paddingBottom
  )
  drawCurrentMarker(
    context,
    windowConfig,
    hostWidth,
    hostHeight,
    paddingX,
    paddingTop,
    paddingBottom
  )
}

const scheduleRender = () => {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    return
  }

  if (frameToken) {
    cancelAnimationFrame(frameToken)
  }

  frameToken = requestAnimationFrame(() => {
    frameToken = 0
    render()
  })
}

const stopAnimationLoop = () => {
  if (animationToken) {
    cancelAnimationFrame(animationToken)
    animationToken = 0
  }
}

const startAnimationLoop = () => {
  stopAnimationLoop()

  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    return
  }

  const tick = () => {
    updateDisplayTime()
    render()
    animationToken = requestAnimationFrame(tick)
  }

  animationToken = requestAnimationFrame(tick)
}

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    syncPlaybackTime(props.currentTimeMs)
    startAnimationLoop()
    scheduleRender()
    return
  }

  if (frameToken) {
    cancelAnimationFrame(frameToken)
    frameToken = 0
  }

  stopAnimationLoop()
}

watch(
  () => [
    props.templateData,
    props.liveSamples,
    props.realtimeScore,
    props.averageScore,
    props.pitchScore,
    props.rhythmScore,
  ],
  () => {
    scheduleRender()
  },
  { deep: true, immediate: true }
)

watch(
  () => props.currentTimeMs,
  (value) => {
    syncPlaybackTime(value)
  },
  { immediate: true }
)

watch(
  () => props.isPlaying,
  () => {
    syncPlaybackTime(props.currentTimeMs)
    scheduleRender()
  }
)

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined' && canvasHost.value) {
    resizeObserver = new ResizeObserver(() => {
      scheduleRender()
    })
    resizeObserver.observe(canvasHost.value)
  }

  syncPlaybackTime(props.currentTimeMs)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  startAnimationLoop()
  scheduleRender()
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)

  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }

  if (frameToken) {
    cancelAnimationFrame(frameToken)
    frameToken = 0
  }

  stopAnimationLoop()
})
</script>

<style scoped>
.pitch-line-card {
  width: 100%;
  margin: 0;
  position: relative;
  padding: 0;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(24, 24, 24, 0.92);
  box-shadow: 0 16px 38px rgba(2, 6, 23, 0.32);
  backdrop-filter: blur(14px);
  overflow: hidden;
}

.pitch-line-card.empty {
  border-color: rgba(148, 163, 184, 0.08);
}

.pitch-line-canvas-host {
  width: 100%;
  min-height: 72px;
}

.pitch-line-canvas {
  display: block;
  width: 100%;
  height: 72px;
}

.pitch-line-score {
  position: absolute;
  top: 50%;
  right: 14px;
  transform: translateY(-50%);
  color: #ef4444;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.pitch-line-empty {
  position: absolute;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(226, 232, 240, 0.46);
  font-size: 12px;
  letter-spacing: 0.08em;
  pointer-events: none;
}

@media (max-width: 1100px) {
  .pitch-line-card {
    width: 100%;
  }
}

@media (max-width: 768px) {
  .pitch-line-card {
    border-radius: 14px;
    box-shadow: 0 10px 24px rgba(2, 6, 23, 0.24);
    backdrop-filter: blur(8px);
  }

  .pitch-line-canvas-host,
  .pitch-line-canvas {
    min-height: 64px !important;
    height: 64px !important;
  }

  .pitch-line-score {
    right: 10px;
    font-size: 14px;
  }

  .pitch-line-empty {
    left: 12px;
    font-size: 11px;
  }
}
</style>
