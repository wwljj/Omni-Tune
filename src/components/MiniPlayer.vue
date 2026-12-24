<template>
  <div
    class="mini-player"
    :class="{ show: showMiniPlayer }"
    :style="{ left: position.x + 'px', top: position.y + 'px' }"
    ref="miniPlayerRef"
  >
    <div class="mini-content">
      <div class="mini-header" @mousedown="startDrag">
        <h3>迷你播放器</h3>
        <button class="close-btn" @click="$emit('close')" title="关闭" aria-label="关闭">
          <Icon icon="mdi:close" width="18" height="18" />
        </button>
      </div>

      <div class="mini-body">
        <div class="mini-cover-container">
          <div class="mini-cover" :class="{ spinning: isPlaying }">
            <img
              v-if="currentTrack?.cover"
              :src="getProxyUrl(currentTrack?.cover)"
              alt="封面"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
            />
            <div v-else class="default-cover">
              <Icon icon="mdi:music-note" width="40" height="40" />
            </div>
          </div>
        </div>

        <div class="mini-info">
          <HighlightedText class="mini-title" :text="currentTrack?.title || '未播放'" />
          <div class="mini-artist">{{ currentTrack?.artist || '未知艺术家' }}</div>
        </div>

        <div class="mini-progress">
          <div
            ref="progressBarRef"
            class="progress-bar"
            role="slider"
            aria-label="播放进度"
            :aria-valuemin="0"
            :aria-valuemax="Math.round(duration || 0)"
            :aria-valuenow="Math.round(currentTime || 0)"
            @pointerdown="handleProgressPointerDown"
            @mousedown="handleProgressMouseDown"
            @touchstart="handleProgressTouchStart"
          >
            <div class="progress" :style="{ width: progressPercent + '%' }"></div>
          </div>
          <div class="time-display">
            <span>{{ formatTime(currentTime) }}</span>
            <span>{{ formatTime(duration) }}</span>
          </div>
        </div>

        <div class="mini-controls">
          <button
            class="mini-btn"
            @click="prevTrack"
            :disabled="!currentTrack"
            title="上一首"
            aria-label="上一首"
          >
            <Icon icon="mdi:skip-previous" width="24" height="24" />
          </button>
          <button
            class="mini-btn play-btn"
            @click="togglePlay"
            :disabled="!currentTrack"
            title="播放/暂停"
            aria-label="播放/暂停"
          >
            <Icon :icon="isPlaying ? 'mdi:pause' : 'mdi:play'" width="28" height="28" />
          </button>
          <button
            class="mini-btn"
            @click="nextTrack"
            :disabled="!currentTrack"
            title="下一首"
            aria-label="下一首"
          >
            <Icon icon="mdi:skip-next" width="24" height="24" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onUnmounted } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import HighlightedText from './HighlightedText.vue'
import { getProxyUrl } from '../utils/media'

defineProps({
  showMiniPlayer: {
    type: Boolean,
    default: false,
  },
})

const audioStore = useAudioStore()

const miniPlayerRef = ref(null)
const position = ref({ x: window.innerWidth - 340, y: 100 })
const isDragging = ref(false)
const dragStart = ref({ x: 0, y: 0 })

const currentTrack = computed(() => audioStore.currentAudio)
const isPlaying = computed(() => audioStore.isPlaying)
const currentTime = computed(() => audioStore.currentTime)
const duration = computed(() => audioStore.duration)

const progressPercent = computed(() => {
  if (!duration.value || duration.value === 0) return 0
  return (currentTime.value / duration.value) * 100
})

const startDrag = (e) => {
  if (e.target.closest('.close-btn')) return
  isDragging.value = true
  dragStart.value = {
    x: e.clientX - position.value.x,
    y: e.clientY - position.value.y,
  }
  document.addEventListener('mousemove', onDrag)
  document.addEventListener('mouseup', stopDrag)
}

const onDrag = (e) => {
  if (!isDragging.value) return
  const newX = e.clientX - dragStart.value.x
  const newY = e.clientY - dragStart.value.y

  const maxX = window.innerWidth - 320
  const maxY = window.innerHeight - 450

  position.value = {
    x: Math.max(0, Math.min(newX, maxX)),
    y: Math.max(0, Math.min(newY, maxY)),
  }
}

const stopDrag = () => {
  isDragging.value = false
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
}

onUnmounted(() => {
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
  unbindProgressDragListeners()
})

const togglePlay = () => {
  if (isPlaying.value) {
    audioStore.pauseAudio()
  } else {
    audioStore.resumeAudio()
  }
}

const prevTrack = async () => {
  await audioStore.playPrevious()
}

const nextTrack = async () => {
  await audioStore.playNext()
}

const formatTime = (seconds) => {
  if (!seconds || isNaN(seconds)) return '00:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

const progressBarRef = ref(null)
const isDraggingProgress = ref(false)
let shouldResumeAfterProgressDrag = false
let activeProgressPointerId = null
let progressDragListenersBound = false
const DRAG_LISTENER_OPTIONS = { passive: false }
const supportsPointerEvents = typeof window !== 'undefined' && 'PointerEvent' in window

const updateProgressFromEvent = (event) => {
  const progressBar = progressBarRef.value
  const total = Number(duration.value)
  if (!progressBar || !Number.isFinite(total) || total <= 0) {
    return
  }

  const rect = progressBar.getBoundingClientRect()
  if (!rect.width) {
    return
  }

  const touchPoint = event.touches?.[0] || event.changedTouches?.[0]
  const clientX = touchPoint ? touchPoint.clientX : event.clientX
  if (!Number.isFinite(clientX)) {
    return
  }

  const clickX = Math.max(0, Math.min(clientX - rect.left, rect.width))
  const progress = clickX / rect.width
  const newTime = Math.max(0, Math.min(progress * total, total))
  audioStore.updateCurrentTime(newTime)
}

const handleProgressPointerMove = (event) => {
  if (!isDraggingProgress.value) return
  if (activeProgressPointerId !== null && event.pointerId !== activeProgressPointerId) return
  if (event.cancelable) {
    event.preventDefault()
  }
  updateProgressFromEvent(event)
}

const handleProgressTouchOrMouseMove = (event) => {
  if (!isDraggingProgress.value) return
  if (event.cancelable) {
    event.preventDefault()
  }
  updateProgressFromEvent(event)
}

const finishProgressDrag = () => {
  if (!isDraggingProgress.value) return
  isDraggingProgress.value = false
  unbindProgressDragListeners()
  if (shouldResumeAfterProgressDrag) {
    shouldResumeAfterProgressDrag = false
    audioStore.resumeAudio()
  }
}

const handleProgressPointerUp = (event) => {
  if (activeProgressPointerId !== null && event.pointerId !== activeProgressPointerId) return
  activeProgressPointerId = null
  finishProgressDrag()
}

const bindProgressDragListeners = () => {
  if (progressDragListenersBound) return
  progressDragListenersBound = true

  if (supportsPointerEvents) {
    document.addEventListener('pointermove', handleProgressPointerMove, DRAG_LISTENER_OPTIONS)
    document.addEventListener('pointerup', handleProgressPointerUp)
    document.addEventListener('pointercancel', handleProgressPointerUp)
  } else {
    document.addEventListener('mousemove', handleProgressTouchOrMouseMove, DRAG_LISTENER_OPTIONS)
    document.addEventListener('mouseup', finishProgressDrag)
    document.addEventListener('touchmove', handleProgressTouchOrMouseMove, DRAG_LISTENER_OPTIONS)
    document.addEventListener('touchend', finishProgressDrag)
    document.addEventListener('touchcancel', finishProgressDrag)
  }
}

const unbindProgressDragListeners = () => {
  if (!progressDragListenersBound) return
  progressDragListenersBound = false

  document.removeEventListener('pointermove', handleProgressPointerMove, DRAG_LISTENER_OPTIONS)
  document.removeEventListener('pointerup', handleProgressPointerUp)
  document.removeEventListener('pointercancel', handleProgressPointerUp)
  document.removeEventListener('mousemove', handleProgressTouchOrMouseMove, DRAG_LISTENER_OPTIONS)
  document.removeEventListener('mouseup', finishProgressDrag)
  document.removeEventListener('touchmove', handleProgressTouchOrMouseMove, DRAG_LISTENER_OPTIONS)
  document.removeEventListener('touchend', finishProgressDrag)
  document.removeEventListener('touchcancel', finishProgressDrag)
}

const startProgressDrag = (event, pointerId = null) => {
  const total = Number(duration.value)
  if (!Number.isFinite(total) || total <= 0) {
    return
  }
  if (event.cancelable) {
    event.preventDefault()
  }
  shouldResumeAfterProgressDrag = Boolean(isPlaying.value)
  if (shouldResumeAfterProgressDrag) {
    audioStore.pauseAudio()
  }
  isDraggingProgress.value = true
  activeProgressPointerId = pointerId
  updateProgressFromEvent(event)
  bindProgressDragListeners()
}

const handleProgressPointerDown = (event) => {
  if (!supportsPointerEvents) return
  if (event.button != null && event.button !== 0) return
  startProgressDrag(event, event.pointerId ?? null)
}

const handleProgressMouseDown = (event) => {
  if (supportsPointerEvents) return
  startProgressDrag(event)
}

const handleProgressTouchStart = (event) => {
  if (supportsPointerEvents) return
  startProgressDrag(event)
}
</script>

<style scoped>
.mini-player {
  position: fixed;
  width: 320px;
  background: var(--panel-bg);
  backdrop-filter: blur(20px);
  border-radius: 20px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  z-index: 1000;
  border: 1px solid var(--border);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease;
}

.mini-player.show {
  opacity: 1;
  pointer-events: auto;
}

.mini-content {
  display: flex;
  flex-direction: column;
  min-height: 400px;
}

.mini-header {
  padding: 20px;
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: move;
  user-select: none;
}

.mini-header h3 {
  margin: 0;
  font-size: 16px;
  color: var(--text-primary);
  font-weight: 500;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: var(--panel-bg-soft);
  backdrop-filter: blur(20px);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  transform: rotate(90deg);
}

.mini-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  flex: 1;
}

.mini-cover-container {
  display: flex;
  justify-content: center;
  margin: 10px 0;
}

.mini-cover {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  transition: all 0.3s ease;
}

.mini-cover:hover {
  box-shadow: 0 12px 32px rgba(14, 165, 233, 0.6);
}

.mini-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-cover .default-cover {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
}

.mini-cover.spinning {
  animation: spin 10s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.mini-info {
  text-align: center;
  padding: 0 10px;
}

.mini-title {
  font-size: 16px;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
  line-height: 1.3;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mini-artist {
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.2;
}

.mini-progress {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0;
}

.progress-bar {
  height: 6px;
  background: var(--panel-bg-soft);
  backdrop-filter: blur(20px);
  border: 1px solid var(--surface-2);
  border-radius: 3px;
  overflow: hidden;
  cursor: pointer;
  touch-action: none;
  transition: all 0.2s ease;
}

.progress-bar:hover {
  background: var(--bg-tertiary);
}

.progress {
  height: 100%;
  background: linear-gradient(90deg, var(--primary), var(--primary-light));
  border-radius: 3px;
  transition: width 0.1s ease;
  position: relative;
}

.progress::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 15px;
  height: 100%;
  background: linear-gradient(90deg, transparent, var(--surface-strong));
  animation: shine 2s infinite;
}

@keyframes shine {
  0% {
    transform: translateX(-15px);
  }
  100% {
    transform: translateX(60px);
  }
}

.time-display {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
  font-family: monospace;
}

.mini-controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 15px;
  margin-top: 10px;
}

.mini-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: var(--panel-bg-soft);
  backdrop-filter: blur(20px);
  border: 1px solid var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
}

.mini-btn::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  border-radius: 50%;
  background: var(--surface-3);
  transform: translate(-50%, -50%);
  transition: all 0.3s ease;
}

.mini-btn:hover:not(:disabled) {
  background: var(--primary);
  color: white;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.4);
}

.mini-btn:hover:not(:disabled)::before {
  width: 80px;
  height: 80px;
}

.mini-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mini-btn.play-btn {
  width: 56px;
  height: 56px;
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.mini-btn.play-btn:hover:not(:disabled) {
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.6);
}

@media (max-width: 768px) {
  .mini-player {
    width: 280px;
  }

  .mini-cover {
    width: 100px;
    height: 100px;
  }

  .mini-title {
    font-size: 14px;
  }

  .mini-artist {
    font-size: 12px;
  }

  .mini-btn {
    width: 36px;
    height: 36px;
  }

  .mini-btn.play-btn {
    width: 48px;
    height: 48px;
  }
}
</style>
