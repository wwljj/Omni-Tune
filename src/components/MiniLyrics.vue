<template>
  <div
    class="mini-lyrics"
    :class="{
      show: show,
      mobile: isMobile,
      'show-buttons': showCloseBtn,
      'no-background': !showBackground,
    }"
    :style="{
      left: position.x + 'px',
      top: position.y + 'px',
      transform: `scale(${scale})`,
    }"
    ref="miniLyricsRef"
    @mousedown="startDrag"
    @touchstart="handleTouchStart"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
  >
    <button
      class="close-btn"
      v-if="showCloseBtn"
      @click.stop="$emit('close')"
      title="关闭桌面歌词"
      aria-label="关闭桌面歌词"
    >
      <Icon icon="mdi:close" width="14" height="14" />
    </button>

    <button
      class="resize-btn"
      v-if="showCloseBtn"
      @mousedown.stop="startResize"
      @touchstart.stop="startResize"
      @click.stop
      title="调整大小"
      aria-label="调整大小"
    >
      <Icon icon="mdi:resize-bottom-right" width="14" height="14" />
    </button>

    <div class="lyrics-display" :style="{ fontSize: fontSize + 'px' }">
      <transition name="slide-up" mode="out-in">
        <div :key="currentLyricIndex" class="current-lyric">
          {{ currentLyricText }}
        </div>
      </transition>
      <div class="next-lyric" v-if="nextLyricText">
        {{ nextLyricText }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch, onUnmounted, onMounted } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'

const MINI_LYRICS_SCALE_KEY = 'mini-lyrics-scale'

const props = defineProps({
  show: {
    type: Boolean,
    default: false,
  },
  lyrics: {
    type: Array,
    default: () => [],
  },
  fontSize: {
    type: Number,
    default: 18,
  },
})

const emit = defineEmits(['close', 'open-lyrics-page'])

const audioStore = useAudioStore()

const miniLyricsRef = ref(null)
const position = ref({ x: 50, y: 100 })
const scale = ref(1)
const isDragging = ref(false)
const isResizing = ref(false)
const dragStart = ref({ x: 0, y: 0 })
const resizeStart = ref({ x: 0, y: 0, scale: 1 })
const showCloseBtn = ref(false)
const hasMoved = ref(false)
const mouseDownPos = ref({ x: 0, y: 0 })
const isMobile = ref(
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
)
const showBackground = ref(true)
const activeLyricIndex = ref(-1)

const currentTime = computed(() => audioStore.currentTime)

const currentMs = computed(() => currentTime.value * 1000)

const resolveActiveLyricIndex = (timeMs = currentMs.value) => {
  if (!props.lyrics || props.lyrics.length === 0) return -1

  const currentIndex = activeLyricIndex.value

  if (
    currentIndex >= 0 &&
    currentIndex < props.lyrics.length &&
    timeMs >= props.lyrics[currentIndex].time &&
    timeMs < (props.lyrics[currentIndex + 1]?.time ?? Number.POSITIVE_INFINITY)
  ) {
    return currentIndex
  }

  if (
    currentIndex >= 0 &&
    currentIndex + 1 < props.lyrics.length &&
    timeMs >= props.lyrics[currentIndex + 1].time &&
    timeMs < (props.lyrics[currentIndex + 2]?.time ?? Number.POSITIVE_INFINITY)
  ) {
    return currentIndex + 1
  }

  for (let i = props.lyrics.length - 1; i >= 0; i -= 1) {
    if (timeMs >= props.lyrics[i].time) {
      return i
    }
  }

  return -1
}

const currentLyricIndex = computed(() => activeLyricIndex.value)

const currentLyricText = computed(() => {
  if (currentLyricIndex.value === -1) return '暂无歌词'
  return props.lyrics[currentLyricIndex.value]?.text || ''
})

const nextLyricText = computed(() => {
  if (activeLyricIndex.value === -1 || activeLyricIndex.value >= props.lyrics.length - 1) {
    return ''
  }
  return props.lyrics[activeLyricIndex.value + 1]?.text || ''
})

const loadScale = () => {
  const savedScale = localStorage.getItem(MINI_LYRICS_SCALE_KEY)
  if (savedScale) {
    scale.value = parseFloat(savedScale)
  }
}

const saveScale = () => {
  localStorage.setItem(MINI_LYRICS_SCALE_KEY, scale.value.toString())
}

const getEventCoordinates = (e) => {
  if (e.touches && e.touches.length > 0) {
    return {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    }
  }
  return {
    x: e.clientX,
    y: e.clientY,
  }
}

const handleMouseEnter = () => {
  showCloseBtn.value = true
  showBackground.value = true
}

const handleMouseLeave = () => {
  showCloseBtn.value = false
  showBackground.value = false
}

const handleTouchStart = (e) => {
  if (isMobile.value) {
    showCloseBtn.value = true
    showBackground.value = true
    setTimeout(() => {
      showCloseBtn.value = false
      showBackground.value = false
    }, 3000)
  }
  startDrag(e)
}

const startDrag = (e) => {
  if (e.target.closest('.close-btn') || e.target.closest('.resize-btn')) return
  isDragging.value = true
  hasMoved.value = false

  const coords = getEventCoordinates(e)
  mouseDownPos.value = { x: coords.x, y: coords.y }
  dragStart.value = {
    x: coords.x - position.value.x,
    y: coords.y - position.value.y,
  }

  document.addEventListener('mousemove', onDrag)
  document.addEventListener('mouseup', stopDrag)
  document.addEventListener('touchmove', onDrag, { passive: false })
  document.addEventListener('touchend', stopDrag)
}

const onDrag = (e) => {
  if (!isDragging.value) return

  e.preventDefault()

  const coords = getEventCoordinates(e)

  const moveDistance = Math.sqrt(
    Math.pow(coords.x - mouseDownPos.value.x, 2) + Math.pow(coords.y - mouseDownPos.value.y, 2)
  )

  if (moveDistance > 5) {
    hasMoved.value = true
  }

  const newX = coords.x - dragStart.value.x
  const newY = coords.y - dragStart.value.y

  const maxX = window.innerWidth - 100
  const maxY = window.innerHeight - 100

  position.value = {
    x: Math.max(0, Math.min(newX, maxX)),
    y: Math.max(0, Math.min(newY, maxY)),
  }
}

const stopDrag = () => {
  if (isDragging.value && !hasMoved.value) {
    emit('open-lyrics-page')
  }

  isDragging.value = false
  hasMoved.value = false
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', onDrag)
  document.removeEventListener('touchend', stopDrag)
}

const startResize = (e) => {
  isResizing.value = true

  const coords = getEventCoordinates(e)
  resizeStart.value = {
    x: coords.x,
    y: coords.y,
    scale: scale.value,
  }

  document.addEventListener('mousemove', onResize)
  document.addEventListener('mouseup', stopResize)
  document.addEventListener('touchmove', onResize, { passive: false })
  document.addEventListener('touchend', stopResize)
}

const onResize = (e) => {
  if (!isResizing.value) return

  e.preventDefault()

  const coords = getEventCoordinates(e)
  const deltaX = coords.x - resizeStart.value.x
  const deltaY = coords.y - resizeStart.value.y
  const delta = (deltaX + deltaY) / 200

  const newScale = Math.max(0.5, Math.min(2, resizeStart.value.scale + delta))
  scale.value = newScale
}

const stopResize = () => {
  isResizing.value = false
  saveScale()
  document.removeEventListener('mousemove', onResize)
  document.removeEventListener('mouseup', stopResize)
  document.removeEventListener('touchmove', onResize)
  document.removeEventListener('touchend', stopResize)
}

onMounted(() => {
  loadScale()
})

watch(
  [() => props.lyrics, currentMs],
  ([lyrics, timeMs]) => {
    if (!lyrics || lyrics.length === 0) {
      activeLyricIndex.value = -1
      return
    }

    const nextIndex = resolveActiveLyricIndex(timeMs)
    if (nextIndex !== activeLyricIndex.value) {
      activeLyricIndex.value = nextIndex
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', onDrag)
  document.removeEventListener('touchend', stopDrag)
  document.removeEventListener('mousemove', onResize)
  document.removeEventListener('mouseup', stopResize)
  document.removeEventListener('touchmove', onResize)
  document.removeEventListener('touchend', stopResize)
})
</script>

<style scoped>
.mini-lyrics {
  position: fixed;
  padding: 24px 36px;
  z-index: 999;
  opacity: 0;
  pointer-events: none;
  transition: all 0.4s ease;
  cursor: move;
  user-select: none;
  background: var(--panel-bg-mid);
  border-radius: 20px;
  border: 1px solid var(--surface-3);
  backdrop-filter: blur(20px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
}

.mini-lyrics.no-background {
  background: transparent;
  border: none;
  backdrop-filter: none;
  box-shadow: none;
  padding: 12px 18px;
  cursor: default;
}

.mini-lyrics.no-background:hover {
  background: var(--panel-bg-mid);
  border: 1px solid var(--surface-3);
  backdrop-filter: blur(20px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
  padding: 24px 36px;
  cursor: move;
}

.mini-lyrics.show {
  opacity: 1;
  pointer-events: auto;
  animation: fadeInUp 0.6s ease;
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(30px) scale(0.9);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  backdrop-filter: blur(10px);
  opacity: 0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
}

.mini-lyrics:hover .close-btn,
.mini-lyrics.show-buttons .close-btn {
  opacity: 1;
  transform: scale(1.1);
}

.close-btn:hover {
  background: rgba(239, 68, 68, 0.9);
  transform: scale(1.2);
  box-shadow: 0 4px 16px rgba(239, 68, 68, 0.4);
}

.resize-btn {
  position: absolute;
  bottom: 10px;
  right: 10px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  cursor: nwse-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  backdrop-filter: blur(10px);
  opacity: 0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
}

.mini-lyrics:hover .resize-btn,
.mini-lyrics.show-buttons .resize-btn {
  opacity: 1;
  transform: scale(1.1);
}

.resize-btn:hover {
  background: rgba(14, 165, 233, 0.9);
  transform: scale(1.2);
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.lyrics-display {
  text-align: center;
  max-width: 650px;
  padding: 8px 0;
}

.current-lyric {
  color: white;
  font-weight: 700;
  line-height: 1.8;
  margin-bottom: 16px;
  word-wrap: break-word;
  word-break: break-word;
  overflow-wrap: break-word;
  text-shadow:
    0 0 12px rgba(14, 165, 233, 0.9),
    0 0 20px rgba(14, 165, 233, 0.7),
    0 2px 6px rgba(0, 0, 0, 0.9),
    0 0 30px rgba(14, 165, 233, 0.5);
  filter: drop-shadow(0 0 15px rgba(14, 165, 233, 0.6));
  letter-spacing: 0.5px;
  transition: all 0.3s ease;
}

.current-lyric:hover {
  text-shadow:
    0 0 16px rgba(14, 165, 233, 1),
    0 0 24px rgba(14, 165, 233, 0.8),
    0 2px 8px rgba(0, 0, 0, 0.9),
    0 0 40px rgba(14, 165, 233, 0.6);
  transform: translateY(-2px);
}

.next-lyric {
  color: var(--text-secondary);
  font-size: 0.85em;
  line-height: 1.6;
  word-wrap: break-word;
  word-break: break-word;
  overflow-wrap: break-word;
  text-shadow:
    0 1px 4px rgba(0, 0, 0, 0.9),
    0 0 12px rgba(0, 0, 0, 0.6);
  letter-spacing: 0.3px;
  transition: all 0.3s ease;
}

.next-lyric:hover {
  color: var(--text-primary);
  text-shadow:
    0 1px 6px rgba(0, 0, 0, 0.9),
    0 0 16px rgba(0, 0, 0, 0.7);
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.5s ease;
}

.slide-up-enter-from {
  opacity: 0;
  transform: translateY(20px);
  filter: blur(10px);
}

.slide-up-leave-to {
  opacity: 0;
  transform: translateY(-20px);
  filter: blur(10px);
}

@media (max-width: 768px) {
  .mini-lyrics {
    padding: 20px 28px;
    max-width: 320px;
    border-radius: 16px;
  }

  .mini-lyrics.no-background {
    padding: 10px 14px;
  }

  .mini-lyrics.no-background:hover {
    padding: 20px 28px;
  }

  .lyrics-display {
    max-width: 300px;
  }

  .close-btn,
  .resize-btn {
    width: 28px;
    height: 28px;
  }

  .current-lyric {
    margin-bottom: 12px;
  }
}

@media (max-width: 480px) {
  .mini-lyrics {
    padding: 16px 24px;
    max-width: 280px;
  }

  .mini-lyrics.no-background {
    padding: 8px 12px;
  }

  .mini-lyrics.no-background:hover {
    padding: 16px 24px;
  }

  .lyrics-display {
    max-width: 260px;
  }
}
</style>
