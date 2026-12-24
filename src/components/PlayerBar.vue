<template>
  <div>
    <!-- 迷你悬浮按钮 -->
    <transition name="mini-button-fade">
      <button
        v-if="isHidden"
        class="mini-player-button"
        :class="{ playing: isPlaying }"
        type="button"
        title="展开播放器"
        aria-label="展开播放器"
        @click="showPlayer"
      >
        <span class="mini-pulse"></span>
        <span class="mini-cover" :class="{ spinning: isPlaying }">
          <img
            v-if="currentTrack && currentTrack.cover"
            :src="getProxyUrl(currentTrack.cover)"
            alt="封面"
            loading="lazy"
            referrerPolicy="no-referrer"
            decoding="async"
          />
          <Icon v-else icon="mdi:music-note" width="24" height="24" />
        </span>
        <Icon class="mini-expand-icon" icon="mdi:chevron-up" width="16" height="16" />
      </button>
    </transition>

    <!-- 主播放器 -->
    <transition name="player-slide">
      <div v-if="!isHidden" class="player-bar">
        <div v-if="lastPlaybackFailure" class="playback-failure-bar" role="status">
          <Icon icon="mdi:alert-circle-outline" width="18" height="18" />
          <span class="playback-failure-text">{{ lastPlaybackFailure.message }}</span>
          <button
            class="playback-retry-btn"
            type="button"
            aria-label="重试播放"
            @click="retryPlayback"
          >
            <Icon icon="mdi:refresh" width="14" height="14" />
            <span>重试</span>
          </button>
          <button
            class="playback-failure-close"
            type="button"
            aria-label="关闭播放失败提示"
            title="关闭"
            @click="dismissPlaybackFailure"
          >
            <Icon icon="mdi:close" width="14" height="14" />
          </button>
        </div>
        <div class="player-content">
          <!-- 歌曲信息 -->
          <div
            class="song-info"
            v-if="currentTrack"
            @click="$emit('open-history-panel')"
            title="点击查看播放历史"
          >
            <div
              class="cover-container"
              :class="{ spinning: isPlaying }"
              @click.stop="$emit('toggle-song-detail')"
              title="点击查看歌曲详情"
            >
              <img
                v-if="currentTrack.cover"
                :src="getProxyUrl(currentTrack.cover)"
                alt="封面"
                class="cover"
                loading="lazy"
                referrerPolicy="no-referrer"
                decoding="async"
              />
              <div v-else class="default-cover">
                <Icon icon="mdi:music-note" width="24" height="24" />
              </div>
            </div>
            <div class="song-details">
              <HighlightedText
                tag="h4"
                class="song-title"
                :title="currentTrack.title"
                :text="currentTrack.title"
              />
              <p class="song-artist" :title="currentTrack.artist">{{ currentTrack.artist }}</p>
            </div>
          </div>
          <div class="no-song" v-else>
            <p>请选择音频播放</p>
          </div>

          <!-- 进度条 -->
          <div class="progress-container">
            <div
              class="progress-bar"
              :class="{ dragging: isDraggingProgress }"
              @pointerdown="handleProgressPointerDown"
              @mousedown="handleProgressMouseDown"
              @touchstart="handleProgressMouseDown"
            >
              <div class="progress" :style="{ '--progress-scale': progressPercent / 100 }"></div>
            </div>
            <div class="time-info">
              <span class="current-time">{{ formatTime(currentTime) }}</span>
              <span class="total-time">{{ formatTime(duration) }}</span>
            </div>
          </div>

          <!-- 控制按钮 -->
          <div class="controls">
            <button
              class="control-btn"
              @click="prevTrack"
              :disabled="!currentTrack"
              title="上一首"
              aria-label="上一首"
            >
              <Icon icon="mdi:skip-previous" width="24" height="24" />
            </button>
            <button
              class="control-btn play-btn"
              @click="togglePlay"
              :disabled="!currentTrack"
              title="播放/暂停"
              :aria-label="isPlaying ? '暂停' : '播放'"
            >
              <Icon :icon="isPlaying ? 'mdi:pause' : 'mdi:play'" width="28" height="28" />
            </button>
            <button
              class="control-btn"
              @click="nextTrack"
              :disabled="!currentTrack"
              title="下一首"
              aria-label="下一首"
            >
              <Icon icon="mdi:skip-next" width="24" height="24" />
            </button>

            <!-- 播放模式控制 -->
            <div class="playmode-control">
              <button
                class="control-btn"
                @click.stop="togglePlayModePanel"
                :class="{ active: audioStore.playMode !== 'sequence' }"
                title="切换播放模式"
                aria-label="切换播放模式"
                :aria-expanded="showPlayModePanel"
              >
                <Icon :icon="playModeIcon" width="20" height="20" />
              </button>
              <transition name="playmode-panel">
                <div v-if="showPlayModePanel" class="playmode-panel">
                  <div class="playmode-title">播放模式</div>
                  <div class="playmode-options">
                    <button
                      v-for="mode in playModes"
                      :key="mode.value"
                      :class="{ active: audioStore.playMode === mode.value }"
                      @click="setPlayMode(mode.value)"
                    >
                      <Icon :icon="mode.icon" width="18" height="18" />
                      <span>{{ mode.label }}</span>
                    </button>
                  </div>
                </div>
              </transition>
            </div>

            <!-- 功能面板 -->
            <div class="features-control">
              <button
                class="control-btn features-btn"
                @click.stop="toggleFeaturesPanel"
                :class="{ active: playbackSpeed !== 1 || showMiniLyrics }"
                title="功能设置"
                aria-label="功能设置"
                :aria-expanded="showFeaturesPanel"
              >
                <Icon icon="mdi:dots-vertical" width="20" height="20" />
              </button>
              <transition name="features-panel">
                <div v-if="showFeaturesPanel" class="features-panel">
                  <div class="feature-section">
                    <button class="feature-btn" :disabled="!currentTrack" @click="handleDownload">
                      <Icon icon="mdi:download" width="20" height="20" />
                      <span>下载歌曲</span>
                    </button>
                    <button
                      class="feature-btn"
                      :disabled="!currentTrack"
                      @click="handleAddToPlaylist"
                    >
                      <Icon icon="mdi:playlist-music" width="20" height="20" />
                      <span>添加到歌单</span>
                    </button>
                    <button
                      class="feature-btn"
                      :disabled="!currentTrack"
                      @click="copyLink(currentTrack)"
                    >
                      <Icon icon="mdi:link-variant" width="20" height="20" />
                      <span>复制链接</span>
                    </button>
                  </div>
                  <div class="feature-divider"></div>
                  <div class="feature-section">
                    <button class="feature-btn" type="button" @click="openQueueFromPanel">
                      <Icon icon="mdi:playlist-play" width="20" height="20" />
                      <span>播放队列</span>
                      <span v-if="audioStore.playQueue.length > 0" class="feature-btn-badge">{{
                        audioStore.playQueue.length
                      }}</span>
                    </button>
                  </div>
                  <div class="feature-divider"></div>
                  <div class="feature-section">
                    <div class="feature-title">播放速度</div>
                    <div class="feature-buttons">
                      <button
                        v-for="speed in [0.5, 0.75, 1, 1.25, 1.5, 2]"
                        :key="speed"
                        :class="{ active: playbackSpeed === speed }"
                        @click="setPlaybackSpeed(speed)"
                      >
                        {{ speed }}x
                      </button>
                    </div>
                  </div>
                  <div class="feature-section">
                    <div class="feature-title">睡眠定时</div>
                    <div class="sleep-options">
                      <button
                        v-for="minutes in sleepOptions"
                        :key="minutes"
                        :class="{ active: sleepMode === 'minutes' && sleepMinutes === minutes }"
                        @click="startMinuteTimer(minutes)"
                      >
                        {{ minutes }}分
                      </button>
                      <button
                        :class="{ active: sleepMode === 'track' }"
                        @click="startTrackEndTimer"
                      >
                        播完本曲
                      </button>
                      <button
                        v-if="sleepMode !== 'off'"
                        class="sleep-stop"
                        @click="stopSleepTimer()"
                      >
                        关闭定时
                      </button>
                    </div>
                    <div v-if="sleepStatusLabel" class="sleep-status">{{ sleepStatusLabel }}</div>
                  </div>
                  <div v-if="!isMobileLayout" class="feature-section">
                    <div class="feature-title">桌面歌词</div>
                    <button
                      class="feature-toggle"
                      :class="{ active: showMiniLyrics }"
                      @click="$emit('toggle-mini-lyrics')"
                    >
                      <Icon
                        :icon="showMiniLyrics ? 'mdi:check-circle' : 'mdi:circle-outline'"
                        width="20"
                        height="20"
                      />
                      <span>{{ showMiniLyrics ? '已开启' : '已关闭' }}</span>
                    </button>
                  </div>
                </div>
              </transition>
            </div>

            <!-- 音量控制 -->
            <div class="volume-control">
              <button
                class="control-btn"
                @click.stop="toggleVolumePanel"
                title="音量"
                aria-label="音量"
                :aria-expanded="showVolumePanel"
              >
                <Icon :icon="getVolumeIcon()" width="20" height="20" />
              </button>
              <transition name="volume-panel">
                <div v-if="showVolumePanel" class="volume-panel">
                  <div class="volume-slider-container">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      v-model.number="volume"
                      @input="handleVolumeChange"
                      class="volume-slider-vertical"
                      :style="{
                        background: `linear-gradient(to right, var(--primary) 0%, var(--primary) ${volume * 100}%, var(--surface-strong) ${volume * 100}%, var(--surface-strong) 100%)`,
                      }"
                    />
                  </div>
                  <div class="volume-value">{{ Math.round(volume * 100) }}</div>
                </div>
              </transition>
            </div>

            <!-- 歌词按钮 -->
            <button
              class="control-btn lyrics-btn"
              @click="$emit('toggle-lyrics')"
              title="打开歌词页面"
              aria-label="打开歌词页面"
            >
              词
            </button>

            <!-- 隐藏按钮 -->
            <button
              class="control-btn hide-btn"
              @click="hidePlayer"
              title="隐藏播放器"
              aria-label="隐藏播放器"
            >
              <Icon icon="mdi:chevron-down" width="20" height="20" />
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted, inject, watch } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import { isMobileDevice } from '../config/api'
import { getProxyUrl } from '../utils/media'
import { toastSuccess, toastWarning } from '../utils/toast'
import downloadApi from '../api/download'
import { useTrackActions } from '../composables/useTrackActions'
import { useSleepTimer } from '../composables/useSleepTimer'
import { useQueuePanel } from '../composables/useQueuePanel'
import HighlightedText from './HighlightedText.vue'

defineProps({
  showMiniLyrics: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits([
  'toggle-lyrics',
  'toggle-song-detail',
  'open-history-panel',
  'toggle-mini',
  'toggle-mini-lyrics',
  'visibility-change',
])

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')
const { addToPlaylist, copyLink } = useTrackActions({
  openAddToPlaylistMenu,
})

const currentTrack = computed(() => audioStore.currentAudio)
const isPlaying = computed(() => audioStore.isPlaying)
const currentTime = computed(() => audioStore.currentTime)
const duration = computed(() => audioStore.duration)
const lastPlaybackFailure = computed(() => audioStore.lastPlaybackFailure)

const retryPlayback = () => {
  if (audioStore.lastPlaybackFailure) {
    void audioStore.retryLastFailedPlayback()
  }
}

const dismissPlaybackFailure = () => {
  audioStore.clearPlaybackFailure()
}
const progressPercent = computed(() => {
  const total = Number(duration.value)
  const current = Number(currentTime.value)

  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(current)) {
    return 0
  }

  return Math.max(0, Math.min((current / total) * 100, 100))
})
const isMobileLayout = typeof window !== 'undefined' && isMobileDevice()
const volume = ref(1)

const playModeIcon = computed(() => {
  const mode = audioStore.playMode
  switch (mode) {
    case 'single':
      return 'mdi:repeat-once'
    case 'random':
      return 'mdi:shuffle'
    case 'loop':
      return 'mdi:repeat'
    case 'sequence':
    default:
      return 'mdi:play-circle-outline'
  }
})

const playModes = [
  { value: 'sequence', label: '顺序播放', icon: 'mdi:play-circle-outline' },
  { value: 'loop', label: '列表循环', icon: 'mdi:repeat' },
  { value: 'single', label: '单曲循环', icon: 'mdi:repeat-once' },
  { value: 'random', label: '随机播放', icon: 'mdi:shuffle' },
]

const showSpeedPanel = ref(false)
const showVolumePanel = ref(false)
const showFeaturesPanel = ref(false)
const showPlayModePanel = ref(false)
const playbackSpeed = computed(() => audioStore.playbackRate)
const isHidden = ref(false)
const {
  sleepMode,
  sleepMinutes,
  sleepOptions,
  sleepStatusLabel,
  startMinuteTimer,
  startTrackEndTimer,
  stopSleepTimer,
} = useSleepTimer(audioStore)
const { openQueuePanel } = useQueuePanel()

const openQueueFromPanel = () => {
  showFeaturesPanel.value = false
  openQueuePanel()
}

const hidePlayer = () => {
  isHidden.value = true
  emit('visibility-change', true)
}

const showPlayer = () => {
  isHidden.value = false
  emit('visibility-change', false)
}

const toggleVolumePanel = () => {
  showVolumePanel.value = !showVolumePanel.value
  if (showVolumePanel.value) {
    showSpeedPanel.value = false
    showFeaturesPanel.value = false
    showPlayModePanel.value = false
  }
}

const toggleFeaturesPanel = () => {
  showFeaturesPanel.value = !showFeaturesPanel.value
  if (showFeaturesPanel.value) {
    showSpeedPanel.value = false
    showVolumePanel.value = false
    showPlayModePanel.value = false
  }
}

const togglePlayModePanel = () => {
  showPlayModePanel.value = !showPlayModePanel.value
  if (showPlayModePanel.value) {
    showSpeedPanel.value = false
    showVolumePanel.value = false
    showFeaturesPanel.value = false
  }
}

const setPlayMode = (mode) => {
  audioStore.setPlayMode(mode)
  showPlayModePanel.value = false
  const modeLabel = playModes.find((m) => m.value === mode)?.label || mode
  toastSuccess(`播放模式已切换为: ${modeLabel}`)
}

const setPlaybackSpeed = (speed) => {
  audioStore.setPlaybackRate(speed)
  showSpeedPanel.value = false
  showFeaturesPanel.value = false
}

const handleDownload = async () => {
  if (!currentTrack.value) {
    toastWarning('请先播放歌曲')
    return
  }
  try {
    const result = await downloadApi.downloadAudio(currentTrack.value)
    if (result.success) {
      toastSuccess('已添加到下载队列')
    } else {
      toastWarning(result.message || '下载失败')
    }
  } catch (error) {
    toastWarning(error.message || '下载失败')
  }
  showFeaturesPanel.value = false
}

const handleAddToPlaylist = () => {
  if (!currentTrack.value) {
    toastWarning('请先播放歌曲')
    return
  }
  addToPlaylist(currentTrack.value)
  showFeaturesPanel.value = false
}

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

const isDraggingProgress = ref(false)
let shouldResumeAfterProgressDrag = false
let activeProgressBar = null
let activeProgressPointerId = null
let dragListenersBound = false
let outsideClickListenerBound = false
const POINTER_DRAG_OPTIONS = { passive: false }
const LEGACY_TOUCH_DRAG_OPTIONS = { passive: false }
const supportsPointerEvents = typeof window !== 'undefined' && 'PointerEvent' in window

const bindDragListeners = () => {
  if (dragListenersBound) {
    return
  }

  if (supportsPointerEvents) {
    document.addEventListener('pointermove', handleGlobalPointerMove, POINTER_DRAG_OPTIONS)
    document.addEventListener('pointerup', handleGlobalPointerUp, POINTER_DRAG_OPTIONS)
    document.addEventListener('pointercancel', handleGlobalPointerUp, POINTER_DRAG_OPTIONS)
  } else {
    document.addEventListener('mousemove', handleGlobalMouseMove)
    document.addEventListener('mouseup', handleGlobalMouseUp)
    document.addEventListener('touchmove', handleGlobalMouseMove, LEGACY_TOUCH_DRAG_OPTIONS)
    document.addEventListener('touchend', handleGlobalMouseUp, LEGACY_TOUCH_DRAG_OPTIONS)
    document.addEventListener('touchcancel', handleGlobalMouseUp, LEGACY_TOUCH_DRAG_OPTIONS)
  }

  dragListenersBound = true
}

const unbindDragListeners = () => {
  if (!dragListenersBound) {
    return
  }

  if (supportsPointerEvents) {
    document.removeEventListener('pointermove', handleGlobalPointerMove, POINTER_DRAG_OPTIONS)
    document.removeEventListener('pointerup', handleGlobalPointerUp, POINTER_DRAG_OPTIONS)
    document.removeEventListener('pointercancel', handleGlobalPointerUp, POINTER_DRAG_OPTIONS)
  } else {
    document.removeEventListener('mousemove', handleGlobalMouseMove)
    document.removeEventListener('mouseup', handleGlobalMouseUp)
    document.removeEventListener('touchmove', handleGlobalMouseMove, LEGACY_TOUCH_DRAG_OPTIONS)
    document.removeEventListener('touchend', handleGlobalMouseUp, LEGACY_TOUCH_DRAG_OPTIONS)
    document.removeEventListener('touchcancel', handleGlobalMouseUp, LEGACY_TOUCH_DRAG_OPTIONS)
  }

  dragListenersBound = false
  activeProgressBar = null
  activeProgressPointerId = null
}

const updateProgressFromEvent = (event, progressBar) => {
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

const handleProgressPointerDown = (event) => {
  if (!supportsPointerEvents) {
    return
  }

  if (event.button != null && event.button !== 0) {
    return
  }

  const total = Number(duration.value)
  if (!Number.isFinite(total) || total <= 0) {
    return
  }

  shouldResumeAfterProgressDrag = Boolean(isPlaying.value)
  if (shouldResumeAfterProgressDrag) {
    audioStore.pauseAudio()
  }
  isDraggingProgress.value = true
  activeProgressBar = event.currentTarget
  activeProgressPointerId = event.pointerId ?? null
  activeProgressBar?.setPointerCapture?.(event.pointerId)
  updateProgressFromEvent(event, activeProgressBar)
  bindDragListeners()
  if (event.cancelable) {
    event.preventDefault()
  }
}

const handleProgressMouseDown = (event) => {
  if (supportsPointerEvents) {
    return
  }

  const total = Number(duration.value)
  if (!Number.isFinite(total) || total <= 0) {
    return
  }

  shouldResumeAfterProgressDrag = Boolean(isPlaying.value)
  if (shouldResumeAfterProgressDrag) {
    audioStore.pauseAudio()
  }
  isDraggingProgress.value = true
  activeProgressBar = event.currentTarget
  activeProgressPointerId = null
  updateProgressFromEvent(event, activeProgressBar)
  bindDragListeners()
  if (event.cancelable) {
    event.preventDefault()
  }
}

const handleGlobalPointerMove = (event) => {
  if (!isDraggingProgress.value || !activeProgressBar) return
  if (activeProgressPointerId !== null && event.pointerId !== activeProgressPointerId) {
    return
  }

  if (event.cancelable) {
    event.preventDefault()
  }
  updateProgressFromEvent(event, activeProgressBar)
}

const handleGlobalMouseMove = (event) => {
  if (!isDraggingProgress.value || !activeProgressBar) return

  if (event.cancelable) {
    event.preventDefault()
  }
  updateProgressFromEvent(event, activeProgressBar)
}

const handleGlobalPointerUp = (event) => {
  if (activeProgressPointerId !== null && event.pointerId !== activeProgressPointerId) {
    return
  }

  activeProgressBar?.releasePointerCapture?.(activeProgressPointerId)
  isDraggingProgress.value = false
  unbindDragListeners()
  if (shouldResumeAfterProgressDrag) {
    shouldResumeAfterProgressDrag = false
    audioStore.resumeAudio()
  }
}

const handleGlobalMouseUp = () => {
  isDraggingProgress.value = false
  unbindDragListeners()
  if (shouldResumeAfterProgressDrag) {
    shouldResumeAfterProgressDrag = false
    audioStore.resumeAudio()
  }
}

const handleVolumeChange = () => {
  audioStore.updateVolume(volume.value)
}

const getVolumeIcon = () => {
  if (volume.value === 0) {
    return 'mdi:volume-off'
  } else if (volume.value < 0.5) {
    return 'mdi:volume-medium'
  } else {
    return 'mdi:volume-high'
  }
}

const formatTime = (time) => {
  if (!time || isNaN(time)) return '0:00'
  const minutes = Math.floor(time / 60)
  const seconds = Math.floor(time % 60)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

const handleClickOutside = (event) => {
  if (showSpeedPanel.value && !event.target.closest('.speed-control')) {
    showSpeedPanel.value = false
  }
  if (showVolumePanel.value && !event.target.closest('.volume-control')) {
    showVolumePanel.value = false
  }
  if (showFeaturesPanel.value && !event.target.closest('.features-control')) {
    showFeaturesPanel.value = false
  }
  if (showPlayModePanel.value && !event.target.closest('.playmode-control')) {
    showPlayModePanel.value = false
  }
}

const bindOutsideClickListener = () => {
  if (outsideClickListenerBound) {
    return
  }

  document.addEventListener('click', handleClickOutside)
  outsideClickListenerBound = true
}

const unbindOutsideClickListener = () => {
  if (!outsideClickListenerBound) {
    return
  }

  document.removeEventListener('click', handleClickOutside)
  outsideClickListenerBound = false
}

watch(
  () =>
    showSpeedPanel.value ||
    showVolumePanel.value ||
    showFeaturesPanel.value ||
    showPlayModePanel.value,
  (hasOpenPanel) => {
    if (hasOpenPanel) {
      bindOutsideClickListener()
      return
    }

    unbindOutsideClickListener()
  }
)

onMounted(() => {
  if (audioStore.audioElement) {
    volume.value = audioStore.audioElement.volume
  }
})

onUnmounted(() => {
  unbindOutsideClickListener()
  unbindDragListeners()
})
</script>

<style scoped>
.mini-player-button {
  position: fixed;
  bottom: calc(18px + var(--safe-area-bottom));
  right: calc(18px + var(--safe-area-right));
  width: 54px;
  height: 54px;
  min-width: 0;
  padding: 0;
  backdrop-filter: blur(18px);
  border-radius: 50%;
  display: grid;
  place-items: center;
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.48),
    0 0 20px rgba(14, 165, 233, 0.32);
  border: 1px solid rgba(14, 165, 233, 0.3);
  background: var(--panel-bg-mid);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.3s ease;
  z-index: 99;
  overflow: visible;
}

.mini-player-button:hover {
  transform: translateY(-2px);
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.56),
    0 0 28px rgba(14, 165, 233, 0.5);
}

.mini-pulse {
  position: absolute;
  inset: -6px;
  border-radius: inherit;
  background: rgba(14, 165, 233, 0.16);
  opacity: 0;
  pointer-events: none;
}

.mini-player-button.playing .mini-pulse {
  animation: miniPulse 1.8s ease-out infinite;
}

.mini-cover {
  position: relative;
  z-index: 1;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
}

.mini-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-expand-icon {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 2;
  padding: 2px;
  border-radius: 50%;
  background: var(--primary);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.45);
  color: white;
}

.player-slide-enter-active,
.player-slide-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.player-slide-enter-from {
  transform: translateY(100%);
  opacity: 0;
}

.player-slide-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

.mini-button-fade-enter-active,
.mini-button-fade-leave-active {
  transition: all 0.3s ease;
}

.mini-button-fade-enter-from {
  transform: translateY(20px);
  opacity: 0;
}

.mini-button-fade-leave-to {
  transform: translateY(20px);
  opacity: 0;
}

.player-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  backdrop-filter: blur(18px);
  border-top: 1px solid var(--border);
  padding: 16px calc(16px + var(--safe-area-right)) calc(16px + var(--safe-area-bottom))
    calc(16px + var(--safe-area-left));
  z-index: 100;
}

.player-content {
  display: flex;
  align-items: center;
  gap: 25px;
  max-width: 1400px;
  margin: 0 auto;
  width: 100%;
}

.playback-failure-bar {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px + var(--safe-area-bottom));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(560px, calc(100vw - 24px));
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--surface-1);
  border: 1px solid var(--border-default);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  color: var(--text-primary);
  font-size: 13px;
  line-height: 1.4;
  z-index: 6;
}

.playback-failure-bar > .iconify {
  color: var(--error);
  flex-shrink: 0;
}

.playback-failure-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.playback-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  padding: 4px 10px;
  border: none;
  border-radius: 8px;
  background: var(--primary);
  color: var(--text-on-accent);
  font-size: 12px;
  cursor: pointer;
}

.playback-retry-btn:hover {
  filter: brightness(1.08);
}

.playback-failure-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.playback-failure-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.song-info {
  display: flex;
  align-items: center;
  gap: 15px;
  flex: 1;
  min-width: 200px;
  cursor: pointer;
}

.cover-container {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.3), rgba(139, 92, 246, 0.3));
  cursor: pointer;
  transition: all 0.3s ease;
  flex-shrink: 0;
}

.cover-container:hover {
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
}

.cover-container.spinning {
  animation: spin 20s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@keyframes miniPulse {
  0% {
    transform: scale(0.92);
    opacity: 0.42;
  }

  80%,
  100% {
    transform: scale(1.3);
    opacity: 0;
  }
}

.cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.default-cover {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  color: white;
}

.song-details {
  flex: 1;
  min-width: 0;
}

.song-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  margin: 0 0 4px 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.song-artist {
  font-size: 12px;
  color: var(--text-secondary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.no-song {
  flex: 1;
  min-width: 200px;
}

.no-song p {
  margin: 0;
  color: var(--text-muted);
  font-size: 14px;
}

.progress-container {
  flex: 2;
  min-width: 200px;
}

.progress-bar {
  height: 6px;
  background: var(--surface-3);
  border-radius: 3px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  margin-bottom: 8px;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

.progress-bar:hover,
.progress-bar.dragging {
  height: 8px;
}

.progress {
  height: 100%;
  background: linear-gradient(90deg, var(--primary), var(--primary-light));
  border-radius: 3px;
  width: 100%;
  transform: scaleX(var(--progress-scale, 0));
  transform-origin: left center;
  transition: transform 0.08s linear;
  position: relative;
  will-change: transform;
  backface-visibility: hidden;
  perspective: 1000px;
}

.progress::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 12px;
  height: 12px;
  background: white;
  border-radius: 50%;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.progress-bar:hover .progress::after,
.progress-bar.dragging .progress::after {
  opacity: 1;
}

.time-info {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
}

.controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.control-btn {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  width: 40px;
  height: 40px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.control-btn:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.control-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.control-btn.play-btn {
  width: 50px;
  height: 50px;
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border: none;
  color: white;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.4);
}

.control-btn.play-btn:hover:not(:disabled) {
  box-shadow: 0 6px 16px rgba(14, 165, 233, 0.6);
}

.speed-control {
  position: relative;
}

.speed-btn {
  font-weight: 600;
}

.speed-btn.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
}

.features-control {
  position: relative;
}

.features-btn.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
}

.features-panel {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--panel-bg-strong);
  backdrop-filter: blur(20px);
  border-radius: 12px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.5),
    0 0 20px rgba(14, 165, 233, 0.2);
  border: 1px solid rgba(14, 165, 233, 0.3);
  z-index: 10;
  min-width: 200px;
}

.feature-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feature-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.feature-buttons {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.sleep-options {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.sleep-options button {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

.sleep-options button:hover {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.sleep-options button.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
}

.sleep-options button.sleep-stop {
  color: var(--warning);
  border-color: rgba(245, 158, 11, 0.35);
}

.sleep-status {
  font-size: 12px;
  color: var(--primary);
}

.feature-buttons button {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 6px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

.feature-buttons button:hover {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.feature-buttons button.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
}

.feature-btn {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 10px 15px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.feature-btn:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.feature-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.feature-btn-badge {
  margin-left: auto;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--surface-3);
  color: var(--primary-light, var(--primary));
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  text-align: center;
}

.feature-divider {
  height: 1px;
  background: var(--surface-3);
  margin: 5px 0;
}

.feature-toggle {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 10px 15px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 500;
}

.feature-toggle:hover {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.feature-toggle.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
}

.features-panel-enter-active,
.features-panel-leave-active {
  transition: all 0.2s ease;
}

.features-panel-enter-from,
.features-panel-leave-to {
  transform: translateX(-50%) translateY(10px);
  opacity: 0;
}

.playmode-control {
  position: relative;
}

.playmode-panel {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--panel-bg-strong);
  backdrop-filter: blur(20px);
  border-radius: 12px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.5),
    0 0 20px rgba(14, 165, 233, 0.2);
  border: 1px solid rgba(14, 165, 233, 0.3);
  z-index: 10;
  min-width: 160px;
}

.playmode-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  text-align: center;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--surface-3);
}

.playmode-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.playmode-options button {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 10px 15px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 500;
}

.playmode-options button:hover {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.playmode-options button.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
}

.playmode-panel-enter-active,
.playmode-panel-leave-active {
  transition: all 0.2s ease;
}

.playmode-panel-enter-from,
.playmode-panel-leave-to {
  transform: translateX(-50%) translateY(10px);
  opacity: 0;
}

.speed-panel {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--panel-bg-strong);
  backdrop-filter: blur(20px);
  border-radius: 12px;
  padding: 10px;
  display: flex;
  gap: 6px;
  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.5),
    0 0 20px rgba(14, 165, 233, 0.2);
  border: 1px solid rgba(14, 165, 233, 0.3);
  z-index: 10;
}

.speed-panel button {
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-secondary);
  padding: 6px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

.speed-panel button:hover {
  background: rgba(14, 165, 233, 0.2);
  border-color: var(--primary);
  color: var(--primary);
}

.speed-panel button.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
}

.speed-panel-enter-active,
.speed-panel-leave-active {
  transition: all 0.2s ease;
}

.speed-panel-enter-from,
.speed-panel-leave-to {
  transform: translateX(-50%) translateY(10px);
  opacity: 0;
}

.volume-control {
  display: flex;
  align-items: center;
  position: relative;
}

.volume-panel {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  backdrop-filter: blur(20px);
  border-radius: 12px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  z-index: 10;
  width: 15px;
}

.volume-slider-container {
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.volume-slider-vertical {
  width: 120px;
  height: 4px;
  -webkit-appearance: none;
  appearance: none;
  border-radius: 2px;
  outline: none;
  cursor: pointer;
  transform: rotate(-90deg);
  transform-origin: center center;
}

.volume-slider-vertical::-webkit-slider-runnable-track {
  width: 100%;
  height: 4px;
  border-radius: 2px;
}

.volume-slider-vertical::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  background: var(--primary);
  border-radius: 50%;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
  margin-top: -6px;
}

.volume-slider-vertical::-webkit-slider-thumb:hover {
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.6);
}

.volume-slider-vertical::-moz-range-track {
  width: 100%;
  height: 4px;
  border-radius: 2px;
}

.volume-slider-vertical::-moz-range-thumb {
  width: 16px;
  height: 16px;
  background: var(--primary);
  border-radius: 50%;
  cursor: pointer;
  border: none;
  transition: all 0.2s ease;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.4);
}

.volume-slider-vertical::-moz-range-thumb:hover {
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.6);
}

.volume-value {
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  text-align: center;
}

.volume-panel-enter-active,
.volume-panel-leave-active {
  transition: all 0.2s ease;
}

.volume-panel-enter-from,
.volume-panel-leave-to {
  transform: translateX(-50%) translateY(10px);
  opacity: 0;
}

.lyrics-btn {
  font-size: 14px;
  font-weight: 600;
}

.mini-lyrics-btn.active {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-color: var(--primary);
  color: white;
}

@media (max-width: 768px) {
  .mini-player-button {
    left: auto;
    right: calc(14px + var(--safe-area-right));
    bottom: calc(14px + var(--safe-area-bottom));
    width: 48px;
    height: 48px;
    padding: 0;
    backdrop-filter: blur(10px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
  }

  .mini-cover {
    width: 38px;
    height: 38px;
  }

  .player-bar {
    backdrop-filter: blur(10px);
    border-top-color: var(--surface-3);
    padding: 8px calc(12px + var(--safe-area-right)) calc(10px + var(--safe-area-bottom))
      calc(12px + var(--safe-area-left));
  }

  .player-content {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    align-items: stretch;
  }

  .song-info {
    order: 1;
    flex: 1 1 100%;
    min-width: 0;
    gap: 10px;
    padding: 6px 10px;
    border-radius: 14px;
    background: var(--surface-1);
    border: 1px solid var(--surface-2);
  }

  .no-song {
    order: 1;
    min-width: 0;
    padding: 8px 12px;
    border-radius: 16px;
    background: var(--surface-1);
    border: 1px solid var(--surface-2);
  }

  .progress-container {
    flex: 1 1 100%;
    min-width: 0;
    order: 2;
  }

  .controls {
    order: 3;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: clamp(4px, 1vw, 6px);
    flex-wrap: nowrap;
  }

  .controls > * {
    flex: 0 0 auto;
    min-width: 0;
  }

  .playmode-control,
  .features-control,
  .volume-control {
    position: relative;
  }

  .control-btn {
    width: clamp(32px, 8vw, 36px);
    min-width: clamp(32px, 8vw, 36px);
    height: clamp(32px, 8vw, 36px);
    border-radius: 12px;
  }

  .control-btn .iconify {
    width: clamp(16px, 4.2vw, 18px);
    height: clamp(16px, 4.2vw, 18px);
  }

  .control-btn.play-btn {
    width: clamp(36px, 9vw, 40px);
    min-width: clamp(36px, 9vw, 40px);
    height: clamp(36px, 9vw, 40px);
    border-radius: 14px;
  }

  .cover-container {
    width: 44px;
    height: 44px;
  }

  /* 手机端减负：音量按钮改走侧键，歌词按钮保留 */
  .volume-control {
    display: none;
  }

  .controls {
    justify-content: space-around;
  }

  .progress-bar {
    height: 9px;
    margin-bottom: 4px;
    border-radius: 999px;
  }

  .progress {
    border-radius: 999px;
  }

  .time-info {
    font-size: 12px;
  }

  .song-title {
    font-size: 15px;
  }

  .song-artist {
    font-size: 12px;
  }

  .speed-btn {
    font-size: 12px;
    padding: 6px 10px;
  }

  .lyrics-btn {
    font-size: 13px;
  }

  .features-panel {
    left: auto;
    right: 0;
    transform: translateX(0);
    min-width: 180px;
    padding: 12px;
    backdrop-filter: blur(12px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.34);
  }

  .feature-title {
    font-size: 12px;
  }

  .feature-buttons {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    padding: 6px;
    border-radius: 10px;
    background: var(--surface-1);
    border: 1px solid var(--surface-3);
  }

  .feature-buttons button {
    padding: 8px 0;
    min-height: 36px;
    font-size: 13px;
    border-radius: 7px;
    border-color: transparent;
    background: transparent;
  }

  .feature-buttons button.active {
    border-color: var(--primary);
  }

  .feature-toggle {
    padding: 8px 12px;
    font-size: 13px;
  }

  .playmode-panel {
    left: auto;
    right: 0;
    transform: translateX(0);
    min-width: 150px;
    padding: 12px;
    backdrop-filter: blur(12px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.34);
  }

  .playmode-title {
    font-size: 12px;
  }

  .playmode-options button {
    padding: 8px 12px;
    font-size: 13px;
  }

  .speed-panel {
    left: auto;
    right: 0;
    transform: translateX(0);
    backdrop-filter: blur(12px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.34);
  }

  .speed-panel button {
    padding: 4px 8px;
    font-size: 11px;
  }

  .volume-slider-container {
    height: 100px;
  }

  .volume-slider-vertical {
    width: 100px;
  }

  .volume-slider-vertical::-webkit-slider-thumb {
    width: 14px;
    height: 14px;
    margin-top: -5px;
  }

  .volume-slider-vertical::-moz-range-thumb {
    width: 14px;
    height: 14px;
  }

  .volume-value {
    font-size: 11px;
  }
}

@media (max-width: 380px) {
  .mini-player-button {
    right: calc(10px + var(--safe-area-right));
    bottom: calc(10px + var(--safe-area-bottom));
    width: 44px;
    height: 44px;
  }

  .mini-cover {
    width: 34px;
    height: 34px;
  }

  .mini-expand-icon {
    width: 14px;
    height: 14px;
  }

  .player-bar {
    padding-top: 6px;
    padding-bottom: calc(10px + var(--safe-area-bottom));
  }

  .player-content {
    gap: 6px;
  }

  .feature-buttons button {
    padding: 7px 0;
    font-size: 11px;
  }

  .song-info {
    padding: 6px 8px;
  }

  .cover-container {
    width: 42px;
    height: 42px;
    border-radius: 11px;
  }

  .controls {
    gap: 4px;
  }

  .control-btn {
    width: 31px;
    min-width: 31px;
    height: 31px;
  }

  .control-btn .iconify {
    width: 16px;
    height: 16px;
  }

  .control-btn.play-btn {
    width: 34px;
    min-width: 34px;
    height: 34px;
  }
}

/* 横屏矮屏（手机横放 / 小窗口）：压缩底栏高度，避免遮挡内容 */
@media (max-height: 520px) and (orientation: landscape) {
  .player-bar {
    padding: 6px calc(14px + var(--safe-area-right)) calc(6px + var(--safe-area-bottom))
      calc(14px + var(--safe-area-left));
  }

  .player-content {
    gap: 12px;
  }

  .cover-container {
    width: 40px;
    height: 40px;
  }

  .song-title {
    font-size: 13px;
  }

  .song-artist {
    font-size: 11px;
  }

  .control-btn {
    width: 32px;
    min-width: 32px;
    height: 32px;
  }

  .control-btn.play-btn {
    width: 38px;
    min-width: 38px;
    height: 38px;
  }

  .features-panel,
  .playmode-panel,
  .volume-panel {
    max-height: 60vh;
    overflow-y: auto;
  }
}
</style>
