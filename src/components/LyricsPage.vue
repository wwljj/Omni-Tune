<template>
  <transition name="fade">
    <div v-if="visible" class="lyrics-page-overlay" @click="handleClose">
      <div class="lyrics-page-container" @click.stop>
        <div class="lyrics-page-header">
          <div class="track-info">
            <img
              v-if="currentTrack?.cover"
              :src="getProxyUrl(currentTrack?.cover)"
              alt="封面"
              class="track-cover"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
            />
            <div v-else class="track-cover default-cover">
              <Icon icon="mdi:music-note" width="32" height="32" />
            </div>
            <div class="track-details">
              <HighlightedText
                tag="h2"
                class="track-title"
                :text="currentTrack?.title || '未播放'"
              />
              <p class="track-artist">{{ currentTrack?.artist || '未知艺术家' }}</p>
            </div>
          </div>
          <div class="header-actions">
            <button
              class="action-btn"
              @click="audioStore.isPlaying ? audioStore.pauseAudio() : audioStore.resumeAudio()"
              :title="audioStore.isPlaying ? '暂停' : '播放'"
              :aria-label="audioStore.isPlaying ? '暂停' : '播放'"
            >
              <Icon
                :icon="audioStore.isPlaying ? 'mdi:pause' : 'mdi:play'"
                width="20"
                height="20"
              />
            </button>
            <button
              class="action-btn"
              @click="openSearchModal"
              title="搜索歌词"
              aria-label="搜索歌词"
            >
              <Icon icon="mdi:magnify" width="20" height="20" />
            </button>
            <button
              class="action-btn"
              @click="openEditorModal"
              title="导入 LRC 歌词"
              aria-label="导入 LRC 歌词"
            >
              <Icon icon="mdi:pencil" width="20" height="20" />
            </button>
            <button
              class="action-btn"
              :class="{ active: showSettings }"
              @click="showSettings = !showSettings"
              title="设置"
              aria-label="设置"
            >
              <Icon icon="mdi:cog" width="20" height="20" />
            </button>
            <button class="close-btn" @click="handleClose" title="关闭" aria-label="关闭">
              <Icon icon="mdi:close" width="24" height="24" />
            </button>
          </div>
        </div>

        <transition name="slide">
          <div v-if="showSettings" class="settings-panel">
            <button
              class="settings-close-btn"
              @click="showSettings = false"
              title="关闭设置"
              aria-label="关闭设置"
            >
              <Icon icon="mdi:close" width="18" height="18" />
            </button>
            <div class="setting-item">
              <label>字体大小</label>
              <div class="font-size-control">
                <input
                  type="range"
                  v-model.number="fontSize"
                  min="16"
                  max="48"
                  step="1"
                  class="font-slider"
                />
                <span class="font-size-value">{{ fontSize }}px</span>
              </div>
            </div>
            <div class="setting-item">
              <label>歌词偏移</label>
              <div class="offset-control">
                <button
                  class="offset-btn"
                  type="button"
                  aria-label="歌词提前 0.5 秒"
                  @click="adjustLyricOffset(-500)"
                >
                  -0.5s
                </button>
                <span class="offset-value">{{ formattedLyricOffset }}</span>
                <button
                  class="offset-btn"
                  type="button"
                  aria-label="歌词延后 0.5 秒"
                  @click="adjustLyricOffset(500)"
                >
                  +0.5s
                </button>
                <button
                  v-if="lyricOffsetMs !== 0"
                  class="offset-reset"
                  type="button"
                  @click="resetLyricOffset"
                >
                  重置
                </button>
              </div>
              <p class="offset-hint">快捷键：Shift + ← / → 微调 0.1 秒</p>
            </div>
            <div v-if="hasTranslation" class="setting-item">
              <label>双语歌词</label>
              <div class="mini-mode-control">
                <button
                  class="mini-mode-btn"
                  type="button"
                  :class="{ active: showTranslation }"
                  @click="toggleTranslation"
                >
                  <Icon
                    :icon="showTranslation ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'"
                    width="20"
                    height="20"
                  />
                  <span>{{ showTranslation ? '已显示译文' : '已隐藏译文' }}</span>
                </button>
              </div>
              <p class="translation-source-hint">译文来源：{{ lyricTranslationSource }}</p>
            </div>
            <div v-if="lyrics.length > 0 && !isMobileClient" class="setting-item">
              <label>迷你歌词模式</label>
              <div class="mini-mode-control">
                <button
                  @click="toggleMiniLyrics"
                  class="mini-mode-btn"
                  :class="{ active: showMiniLyrics }"
                >
                  <Icon
                    :icon="showMiniLyrics ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'"
                    width="20"
                    height="20"
                  />
                  <span>{{ showMiniLyrics ? '已开启' : '未开启' }}</span>
                </button>
              </div>
            </div>
            <div class="setting-item">
              <label>歌词工具</label>
              <div class="cache-controls">
                <button class="cache-btn secondary" @click="openSearchModal">
                  <span>搜索歌词</span>
                </button>
                <button class="cache-btn secondary" @click="openEditorModal">
                  <span>导入 LRC</span>
                </button>
              </div>
            </div>
            <div class="setting-item">
              <label>歌词缓存 (共 {{ cacheCount }} 首)</label>
              <div class="cache-controls">
                <button
                  v-if="isCurrentCached"
                  @click="clearCurrentCache"
                  class="cache-btn secondary"
                  title="删除后可重新搜索歌词"
                >
                  <Icon icon="mdi:refresh" width="18" height="18" />
                  <span>重新搜索</span>
                </button>
                <button v-if="cacheCount > 0" @click="clearAllCache" class="cache-btn danger">
                  <span>清空全部缓存</span>
                </button>
              </div>
            </div>
          </div>
        </transition>

        <div v-if="loading" class="loading-state">
          <div class="loading-spinner"></div>
          <p>加载歌词中...</p>
        </div>

        <div v-else-if="lyrics.length === 0" class="empty-state">
          <Icon icon="mdi:music-note-outline" width="64" height="64" class="empty-icon" />
          <p>暂无歌词</p>
          <div class="empty-actions">
            <button class="search-lyrics-btn" @click="openSearchModal">
              <Icon icon="mdi:magnify" width="20" height="20" />
              搜索歌词
            </button>
            <button class="manual-lyrics-btn" @click="openEditorModal">导入 LRC</button>
          </div>
        </div>

        <div
          v-else
          class="lyrics-content"
          :style="{ fontSize: fontSize + 'px' }"
          ref="lyricsContainer"
          @scroll="handleUserScroll"
          @mousedown="handleMouseDown"
        >
          <div
            v-for="(line, index) in lyrics"
            :key="index"
            :ref="(el) => setLineRef(el, index)"
            class="lyric-line"
            :class="{
              active: activeLyricIndex === index,
              'has-translation': showTranslation && line.translation,
            }"
            @click="handleLineClick(line.time)"
          >
            <div class="lyric-text">{{ line.text }}</div>
            <div v-if="showTranslation && line.translation" class="lyric-translation">
              {{ line.translation }}
            </div>
          </div>
        </div>

        <LyricsSearchModal
          v-if="showSearchModal"
          :key="searchModalKey"
          :title="audioStore.searchKeyword || currentTrack?.title"
          artist=""
          :duration="Number(currentTrack?.duration) || 0"
          :auto-search="!hasAutoSearched"
          @close="handleSearchModalClose"
          @select="handleSelectLyrics"
        />
        <LyricsEditorModal
          v-if="showEditorModal"
          :track-title="currentTrack?.title || ''"
          :existing-lyrics="lyrics"
          @close="showEditorModal = false"
          @save="handleManualSave"
        />
      </div>
    </div>
  </transition>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useAudioStore } from '../stores/audio'
import lyricsApi from '../api/lyrics'
import { isMobileDevice } from '../config/api'
import LyricsSearchModal from './LyricsSearchModal.vue'
import LyricsEditorModal from './LyricsEditorModal.vue'
import { Icon } from '@iconify/vue/offline'
import HighlightedText from './HighlightedText.vue'
import { getProxyUrl } from '../utils/media'
import { convertTraditionalLines, convertTraditionalText } from '../utils/chineseText'
import {
  normalizeLyricsLines,
  parseLrcWithTranslation,
  parseSyncedLyricsContent,
} from '../utils/lyrics'
import {
  getLyricCache,
  hasLyricCache,
  saveLyricCache,
  removeLyricCache,
  clearLyricCache,
  getLyricCacheCount,
} from '../utils/lyricCache'
import { markCollectionCleared, markItemDeleted } from '../utils/syncData'
import { toastSuccess } from '../utils/toast'
import {
  LYRIC_OFFSET_STEP_MS,
  clampLyricOffset,
  formatLyricOffset,
  loadLyricOffsetMs,
  saveLyricOffsetMs,
} from '../utils/lyricOffset'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'toggle-mini-lyrics'])

const audioStore = useAudioStore()
const isMobileClient = typeof window !== 'undefined' && isMobileDevice()
const convertLyricsLines = async (lines) => normalizeLyricsLines(convertTraditionalLines(lines))

// 从 LRC 原文解析歌词；若包含 [译] 行则一并配对出 translation
const resolveSyncedLyrics = async (rawSyncedLyrics, parsedFallback = null) => {
  const rawText = String(rawSyncedLyrics || '')
  if (rawText.includes('[译]') || rawText.includes('[翻译]')) {
    const { lines, translations } = parseLrcWithTranslation(rawText)
    if (translations.length > 0 && lines.length > 0) {
      return normalizeLyricsLines(convertTraditionalLines(lines))
    }
  }
  if (Array.isArray(parsedFallback)) {
    return convertLyricsLines(parsedFallback)
  }
  return convertLyricsLines(parseSyncedLyricsContent(rawText))
}

const lyrics = ref([])
const fontSize = ref(24)
const loading = ref(false)
const showSearchModal = ref(false)
const showEditorModal = ref(false)
const showSettings = ref(false)
const showMiniLyrics = ref(false)
const lyricsContainer = ref(null)
const lineRefs = ref({})
const searchModalKey = ref(0)
const hasAutoSearched = ref(false)
const isUserScrolling = ref(false)
const activeLyricIndex = ref(-1)
const isDragging = ref(false)
const dragStartY = ref(0)
const dragStartScrollTop = ref(0)
const hasDragged = ref(false)
let scrollTimeout = null
let scrollAnimationFrame = null
const DRAG_THRESHOLD = 5
const LYRIC_TRANSLATION_STORAGE_KEY = 'lyrics-show-translation'

const lyricOffsetMs = ref(loadLyricOffsetMs())
const showTranslation = ref(
  (() => {
    try {
      return localStorage.getItem(LYRIC_TRANSLATION_STORAGE_KEY) !== '0'
    } catch (error) {
      return true
    }
  })()
)
const formattedLyricOffset = computed(() => formatLyricOffset(lyricOffsetMs.value))
const hasTranslation = computed(() =>
  lyrics.value.some((line) => Boolean(line && line.translation))
)
const lyricTranslationSource = ref('')

const currentTrack = computed(() => audioStore.currentAudio)
const currentTime = computed(() => audioStore.currentTime)
const currentMs = computed(() => currentTime.value * 1000)
const effectiveLyricTimeMs = computed(() => currentMs.value - lyricOffsetMs.value)

const cacheCount = computed(() => getLyricCacheCount())

const isCurrentCached = computed(() => {
  if (!currentTrack.value) return false
  return hasLyricCache(currentTrack.value)
})

const clearCurrentCache = () => {
  if (!currentTrack.value) return
  const cachedEntry = getLyricCache(currentTrack.value)
  removeLyricCache(currentTrack.value)
  if (cachedEntry?.cacheKey) {
    markItemDeleted('lyricCaches', cachedEntry.cacheKey)
  }
  lyrics.value = []
  hasAutoSearched.value = false
}

const clearAllCache = () => {
  if (confirm('确定要清空全部歌词缓存吗？\n\n清空后所有歌曲都需要重新搜索歌词？')) {
    clearLyricCache()
    markCollectionCleared('lyricCaches')
    lyrics.value = []
    hasAutoSearched.value = false
  }
}

const applyLyricsToCurrentTrack = (parsedLyrics = [], title = currentTrack.value?.title) => {
  const normalizedLyrics = normalizeLyricsLines(parsedLyrics)
  lyrics.value = normalizedLyrics
  syncActiveLyricIndex()
  queueScrollToActiveLine()

  if (currentTrack.value && normalizedLyrics.length > 0) {
    const nextTitle = title || currentTrack.value.title
    audioStore.saveLyricsCache(currentTrack.value.id, normalizedLyrics)
    saveLyricCache(currentTrack.value, nextTitle, normalizedLyrics)
  }
}

const loadLyricsFromCache = (track = currentTrack.value) => {
  if (!track?.id) {
    return false
  }

  const localCache = getLyricCache(track)
  if (localCache?.lyrics?.length) {
    lyrics.value = localCache.lyrics
    hasAutoSearched.value = true
    lyricTranslationSource.value = '歌词缓存（LRC [译] 标记）'
    syncActiveLyricIndex()

    if (localCache.title) {
      track.title = localCache.title
    }

    if (!track.artist && localCache.artist) {
      track.artist = localCache.artist
    }

    return true
  }

  const cachedLyrics = audioStore.getLyricsCache(track.id)
  if (cachedLyrics?.length) {
    lyrics.value = cachedLyrics
    hasAutoSearched.value = true
    lyricTranslationSource.value = '歌词缓存（LRC [译] 标记）'
    syncActiveLyricIndex()
    return true
  }

  return false
}

const setLineRef = (el, index) => {
  if (el) {
    lineRefs.value[index] = el
  }
}

const resolveActiveLyricIndex = (timeMs = effectiveLyricTimeMs.value) => {
  if (!lyrics.value.length) {
    return -1
  }

  const currentIndex = activeLyricIndex.value

  if (
    currentIndex >= 0 &&
    currentIndex < lyrics.value.length &&
    timeMs >= lyrics.value[currentIndex].time &&
    timeMs < (lyrics.value[currentIndex + 1]?.time ?? Number.POSITIVE_INFINITY)
  ) {
    return currentIndex
  }

  if (
    currentIndex >= 0 &&
    currentIndex + 1 < lyrics.value.length &&
    timeMs >= lyrics.value[currentIndex + 1].time &&
    timeMs < (lyrics.value[currentIndex + 2]?.time ?? Number.POSITIVE_INFINITY)
  ) {
    return currentIndex + 1
  }

  let left = 0
  let right = lyrics.value.length - 1
  let result = -1

  while (left <= right) {
    const mid = Math.floor((left + right) / 2)

    if (timeMs >= lyrics.value[mid].time) {
      result = mid
      left = mid + 1
    } else {
      right = mid - 1
    }
  }

  return result
}

const syncActiveLyricIndex = (timeMs = effectiveLyricTimeMs.value) => {
  activeLyricIndex.value = resolveActiveLyricIndex(timeMs)
}

const toggleMiniLyrics = () => {
  if (lyrics.value.length === 0) return
  showMiniLyrics.value = !showMiniLyrics.value
  emit('toggle-mini-lyrics', {
    show: showMiniLyrics.value,
    lyrics: lyrics.value,
    fontSize: fontSize.value,
  })
}

const handleClose = () => {
  emit('close')
}

const openSearchModal = () => {
  showEditorModal.value = false
  searchModalKey.value++
  showSearchModal.value = true
}

const openEditorModal = () => {
  showSearchModal.value = false
  showEditorModal.value = true
}

const handleSearchModalClose = () => {
  showSearchModal.value = false
  // 重置自动搜索状态，下次打开时重新搜索
  hasAutoSearched.value = false
}

const seekToLine = (time) => {
  const seekTime = (time + lyricOffsetMs.value) / 1000
  if (seekTime >= 0) {
    isUserScrolling.value = false
    if (scrollTimeout) {
      clearTimeout(scrollTimeout)
      scrollTimeout = null
    }
    audioStore.updateCurrentTime(seekTime)
  }
}

const handleLineClick = (time) => {
  if (hasDragged.value) return
  seekToLine(time)
}

const adjustLyricOffset = (deltaMs) => {
  const next = clampLyricOffset(lyricOffsetMs.value + deltaMs)
  lyricOffsetMs.value = next
  saveLyricOffsetMs(next)
  syncActiveLyricIndex()
}

const resetLyricOffset = () => {
  lyricOffsetMs.value = 0
  saveLyricOffsetMs(0)
  syncActiveLyricIndex()
}

const toggleTranslation = () => {
  showTranslation.value = !showTranslation.value
  try {
    localStorage.setItem(LYRIC_TRANSLATION_STORAGE_KEY, showTranslation.value ? '1' : '0')
  } catch (error) {}
}

const queueScrollToActiveLine = () => {
  if (typeof window === 'undefined') {
    nextTick(() => {
      scrollToActiveLine()
    })
    return
  }

  if (scrollAnimationFrame) {
    cancelAnimationFrame(scrollAnimationFrame)
  }

  scrollAnimationFrame = requestAnimationFrame(() => {
    scrollAnimationFrame = null
    scrollToActiveLine()
  })
}

const scrollToActiveLine = () => {
  if (isUserScrolling.value) return

  const activeIndex = activeLyricIndex.value

  if (activeIndex !== -1 && lineRefs.value[activeIndex] && lyricsContainer.value) {
    const lineEl = lineRefs.value[activeIndex]
    const container = lyricsContainer.value

    const lineTop = lineEl.offsetTop
    const lineHeight = lineEl.offsetHeight
    const containerHeight = container.offsetHeight

    container.scrollTo({
      top: lineTop - containerHeight / 2 + lineHeight / 2,
      behavior: isMobileClient ? 'auto' : 'smooth',
    })
  }
}

const handleUserScroll = () => {
  if (isDragging.value) return

  isUserScrolling.value = true

  if (scrollTimeout) {
    clearTimeout(scrollTimeout)
  }

  scrollTimeout = setTimeout(() => {
    isUserScrolling.value = false
    scrollToActiveLine()
  }, 2000)
}

const handleMouseDown = (e) => {
  isDragging.value = true
  hasDragged.value = false
  dragStartY.value = e.clientY
  dragStartScrollTop.value = lyricsContainer.value.scrollTop

  e.preventDefault()
}

const handleMouseMove = (e) => {
  if (!isDragging.value) return

  const deltaY = e.clientY - dragStartY.value

  if (Math.abs(deltaY) > DRAG_THRESHOLD) {
    hasDragged.value = true
  }

  if (hasDragged.value) {
    const newScrollTop = dragStartScrollTop.value - deltaY

    if (lyricsContainer.value) {
      lyricsContainer.value.scrollTop = newScrollTop
    }

    isUserScrolling.value = true

    if (scrollTimeout) {
      clearTimeout(scrollTimeout)
    }
  }
}

const handleMouseUp = () => {
  if (isDragging.value) {
    isDragging.value = false

    if (hasDragged.value) {
      scrollTimeout = setTimeout(() => {
        isUserScrolling.value = false
        scrollToActiveLine()
      }, 2000)
    }

    setTimeout(() => {
      hasDragged.value = false
    }, 100)
  }
}

const handleSelectLyrics = async (lyricsData) => {
  showSearchModal.value = false
  hasAutoSearched.value = true

  let parsedLyrics = []

  if (lyricsData.parsedLyrics) {
    parsedLyrics = await convertLyricsLines(lyricsData.parsedLyrics)
  } else if (lyricsData.syncedLyrics) {
    const result = await lyricsApi
      .parseLyrics(lyricsData.syncedLyrics)
      .catch(() => ({ success: false }))
    parsedLyrics = await resolveSyncedLyrics(
      lyricsData.syncedLyrics,
      result.success ? result.data : null
    )
  } else if (lyricsData.plainLyrics) {
    const lines = lyricsData.plainLyrics.split('\n').filter((line) => line.trim())
    parsedLyrics = normalizeLyricsLines(
      lines.map((text, index) => ({
        time: index * 5000,
        text: convertTraditionalText(text.trim()),
      }))
    )
  }

  const cleanTitle = lyricsData.title || lyricsData.song || currentTrack.value?.title
  const sourceLabel = lyricsData.source === 'netease' ? '网易云（含双语）' : 'LRCLIB 歌词库'
  lyricTranslationSource.value = `搜索（${sourceLabel}）`
  applyLyricsToCurrentTrack(parsedLyrics, cleanTitle)
}

const handleManualSave = ({ title = currentTrack.value?.title, parsedLyrics = [] }) => {
  showEditorModal.value = false
  hasAutoSearched.value = true
  lyricTranslationSource.value = '手动导入（LRC [译] 标记）'
  applyLyricsToCurrentTrack(parsedLyrics, title)
  toastSuccess('歌词已保存到缓存，下次可直接复用')
}

watch(currentTrack, () => {
  lyrics.value = []
  lineRefs.value = {}
  activeLyricIndex.value = -1
  hasAutoSearched.value = false
  lyricTranslationSource.value = ''

  if (currentTrack.value) {
    loadLyricsFromCache(currentTrack.value)
  }
})

watch(effectiveLyricTimeMs, (timeMs) => {
  if (!props.visible || lyrics.value.length === 0) {
    return
  }

  const nextActiveIndex = resolveActiveLyricIndex(timeMs)
  if (nextActiveIndex === activeLyricIndex.value) {
    return
  }

  activeLyricIndex.value = nextActiveIndex
  queueScrollToActiveLine()
})

watch(
  () => props.visible,
  (newVal) => {
    if (newVal && currentTrack.value) {
      loadLyricsFromCache(currentTrack.value)
    } else {
      activeLyricIndex.value = -1
    }
    if (newVal) {
      void requestScreenWakeLock()
    } else {
      releaseScreenWakeLock()
    }
  }
)

// 歌词页打开时保持屏幕常亮（Wake Lock），免得盯词时自动锁屏
let screenWakeLock = null

const requestScreenWakeLock = async () => {
  if (
    typeof navigator === 'undefined' ||
    !navigator.wakeLock ||
    typeof navigator.wakeLock.request !== 'function'
  ) {
    return
  }
  try {
    screenWakeLock = await navigator.wakeLock.request('screen')
    screenWakeLock.addEventListener?.('release', () => {
      screenWakeLock = null
    })
  } catch {}
}

const releaseScreenWakeLock = () => {
  if (screenWakeLock && typeof screenWakeLock.release === 'function') {
    try {
      screenWakeLock.release().catch(() => undefined)
    } catch {}
  }
  screenWakeLock = null
}

const handleWakeLockVisibilityChange = () => {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    props.visible &&
    !screenWakeLock
  ) {
    void requestScreenWakeLock()
  }
}

const isLyricOffsetEditableTarget = (target) => {
  if (!(target instanceof Element)) {
    return false
  }
  if (target.isContentEditable) {
    return true
  }
  return Boolean(
    target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
  )
}

const handleLyricOffsetKeydown = (event) => {
  if (!props.visible || event.defaultPrevented || event.isComposing) {
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return
  }
  if (showSearchModal.value || showEditorModal.value || showSettings.value) {
    return
  }
  if (isLyricOffsetEditableTarget(event.target)) {
    return
  }
  if (!event.shiftKey) {
    return
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return
  }

  event.preventDefault()
  adjustLyricOffset(event.key === 'ArrowLeft' ? -LYRIC_OFFSET_STEP_MS : LYRIC_OFFSET_STEP_MS)
}

onMounted(() => {
  if (currentTrack.value && props.visible) {
    loadLyricsFromCache(currentTrack.value)
  }

  if (props.visible) {
    void requestScreenWakeLock()
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleWakeLockVisibilityChange)
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleLyricOffsetKeydown)
  }

  if (!isMobileClient) {
    document.addEventListener('mouseup', handleMouseUp)
    document.addEventListener('mousemove', handleMouseMove)
  }
})

onUnmounted(() => {
  if (scrollTimeout) {
    clearTimeout(scrollTimeout)
    scrollTimeout = null
  }

  if (scrollAnimationFrame) {
    cancelAnimationFrame(scrollAnimationFrame)
    scrollAnimationFrame = null
  }

  if (!isMobileClient) {
    document.removeEventListener('mouseup', handleMouseUp)
    document.removeEventListener('mousemove', handleMouseMove)
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleWakeLockVisibilityChange)
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleLyricOffsetKeydown)
  }
  releaseScreenWakeLock()
})
</script>

<style scoped>
.lyrics-page-overlay {
  position: fixed;
  inset: 0;
  background: var(
    --lyrics-overlay-bg,
    linear-gradient(135deg, rgba(0, 0, 0, 0.95) 0%, rgba(10, 15, 25, 0.9) 100%)
  );
  backdrop-filter: blur(22px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: calc(20px + var(--safe-area-top)) calc(20px + var(--safe-area-right))
    calc(20px + var(--safe-area-bottom)) calc(20px + var(--safe-area-left));
}

.lyrics-page-container {
  background: var(--panel-bg-mid);
  border-radius: 24px;
  width: 100%;
  max-width: 950px;
  max-height: min(
    90vh,
    calc(var(--app-viewport-height) - 40px - var(--safe-area-top) - var(--safe-area-bottom))
  );
  display: flex;
  flex-direction: column;
  box-shadow: 0 25px 80px rgba(0, 0, 0, 0.6);
  overflow: hidden;
  border: 1px solid var(--surface-3);
  backdrop-filter: blur(18px);
}

.lyrics-page-header {
  padding: 16px;
  border-bottom: 1px solid var(--surface-2);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--panel-bg-soft);
  backdrop-filter: blur(18px);
}

.track-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.track-cover {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  object-fit: cover;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
  transition: all 0.3s ease;
}

.track-cover:hover {
  transform: scale(1.05);
  box-shadow: 0 12px 32px rgba(14, 165, 233, 0.3);
}

.track-cover.default-cover {
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  color: white;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
}

.track-details {
  flex: 1;
  min-width: 0;
}

.track-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.3px;
}

.track-artist {
  margin: 4px 0 0;
  font-size: 14px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.2px;
}

.header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  padding-top: 14px;
}

.action-btn {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  backdrop-filter: blur(8px);
}

.action-btn:hover {
  background: var(--primary);
  color: white;
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
}

.action-btn.active {
  background: var(--primary);
  color: white;
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.3);
}

.close-btn {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  backdrop-filter: blur(8px);
}

.close-btn:hover {
  background: #ef4444;
  color: white;
  transform: rotate(90deg) scale(1.1);
  box-shadow: 0 8px 24px rgba(239, 68, 68, 0.4);
}

.settings-panel {
  position: relative;
  padding: 24px 40px;
  padding-top: 56px;
  border-bottom: 1px solid var(--surface-2);
  background: var(--panel-bg-soft);
  backdrop-filter: blur(18px);
}

.settings-close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: none;
  background: var(--surface-2);
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.3s ease;
  backdrop-filter: blur(8px);
}

.settings-close-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
  transform: scale(1.1);
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 24px;
}

.setting-item:last-child {
  margin-bottom: 0;
}

.setting-item label {
  font-size: 16px;
  color: var(--text-secondary);
  font-weight: 600;
  letter-spacing: 0.3px;
}

.font-size-control {
  display: flex;
  align-items: center;
  gap: 20px;
}

.font-slider {
  flex: 1;
  height: 10px;
  border-radius: 5px;
  background: var(--surface-3);
  outline: none;
  cursor: pointer;
  transition: all 0.3s ease;
}

.font-slider:hover {
  background: var(--surface-hover);
}

.font-slider::-webkit-slider-thumb {
  appearance: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--primary);
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.4);
}

.font-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
  box-shadow: 0 6px 16px rgba(14, 165, 233, 0.6);
}

.font-size-value {
  min-width: 70px;
  font-size: 16px;
  color: var(--text-secondary);
  text-align: right;
  font-weight: 500;
}

.mini-mode-control {
  display: flex;
  align-items: center;
}

.mini-mode-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-radius: 16px;
  border: 2px solid var(--surface-3);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.3s ease;
  font-size: 16px;
  font-weight: 600;
  backdrop-filter: blur(8px);
}

.mini-mode-btn:hover {
  border-color: var(--primary);
  color: var(--text-primary);
  background: rgba(14, 165, 233, 0.05);
  transform: translateY(-2px);
}

.mini-mode-btn.active {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.15);
  color: var(--primary);
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.2);
}

.cache-controls {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.cache-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-radius: 12px;
  border: 2px solid var(--surface-3);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.3s ease;
  font-size: 14px;
  font-weight: 600;
  backdrop-filter: blur(8px);
}

.cache-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
}

.cache-btn.secondary:hover {
  border-color: var(--primary);
  color: var(--primary);
  background: rgba(14, 165, 233, 0.08);
}

.cache-btn.danger:hover {
  border-color: #ef4444;
  color: #ef4444;
  background: rgba(239, 68, 68, 0.08);
}

.loading-state,
.empty-state {
  flex: 0.76;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  gap: 24px;
  padding: 50px;
}

.loading-spinner {
  width: 60px;
  height: 60px;
  border: 5px solid var(--surface-3);
  border-top: 5px solid var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  box-shadow: 0 0 30px rgba(14, 165, 233, 0.3);
}

@keyframes spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

.empty-icon {
  opacity: 0.4;
  filter: drop-shadow(0 0 20px rgba(14, 165, 233, 0.2));
}

.empty-state p {
  font-size: 20px;
  font-weight: 500;
  letter-spacing: 0.5px;
}

.empty-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  justify-content: center;
}

.search-lyrics-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 28px;
  border-radius: 20px;
  border: none;
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  color: white;
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
  letter-spacing: 0.5px;
}

.search-lyrics-btn:hover {
  transform: translateY(-3px);
  box-shadow: 0 12px 32px rgba(14, 165, 233, 0.6);
}

.manual-lyrics-btn {
  padding: 14px 28px;
  border-radius: 20px;
  border: 1px solid var(--surface-3);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
}

.manual-lyrics-btn:hover {
  transform: translateY(-3px);
  background: var(--surface-3);
}

.lyrics-content {
  flex: 1;
  overflow-y: auto;
  text-align: center;
  scrollbar-width: none;
  -ms-overflow-style: none;
  cursor: grab;
  user-select: none;
  background: var(--surface-1);
}

.lyrics-content:active {
  cursor: grabbing;
}

.lyrics-content::-webkit-scrollbar {
  display: none;
}

.lyric-line {
  padding: 10px;
  color: var(--lyric-color, var(--text-muted));
  transition: all 0.4s ease;
  line-height: 2;
  word-wrap: break-word;
  word-break: break-word;
  overflow-wrap: break-word;
  border-radius: 16px;
  margin-bottom: 8px;
  position: relative;
}

.lyric-line:hover {
  background: var(--surface-1);
  transform: translateX(4px);
}

.lyric-text {
  line-height: 2;
}

.lyric-translation {
  margin-top: 4px;
  font-size: 0.68em;
  font-weight: 400;
  line-height: 1.5;
  color: var(--lyric-translation-color, var(--text-muted));
  opacity: 0.95;
}

.lyric-line.active .lyric-translation {
  color: var(--text-secondary);
  opacity: 1;
}

.translation-source-hint {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

.offset-hint {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

.offset-control {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.offset-btn,
.offset-reset {
  min-height: 34px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--surface-3);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.offset-btn:hover,
.offset-reset:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.offset-value {
  min-width: 52px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.lyric-line.active {
  color: var(--primary);
  font-weight: 700;
  background: rgba(14, 164, 233, 0.089);
  transform: scale(1.02);
}

.fade-enter-active,
.fade-leave-active {
  transition: all 0.4s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: scale(0.95);
}

.slide-enter-active,
.slide-leave-active {
  transition: all 0.4s ease;
}

.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateY(-15px);
}

@media (max-width: 768px) {
  .lyrics-page-overlay {
    padding: 0;
    backdrop-filter: blur(8px);
  }

  .lyrics-page-container {
    border-radius: 0;
    min-height: var(--app-viewport-height);
    max-height: var(--app-viewport-height);
    backdrop-filter: blur(10px);
  }

  .lyrics-page-header {
    flex-direction: column;
  }

  .track-info {
    width: 100%;
  }

  .track-cover {
    width: 64px;
    height: 64px;
  }

  .track-title {
    font-size: 20px;
  }

  .track-artist {
    font-size: 14px;
  }

  .settings-panel {
    padding: 20px 20px;
    padding-top: 52px;
    padding-bottom: calc(20px + var(--safe-area-bottom));
    gap: 16px;
    backdrop-filter: blur(10px);
  }

  .settings-close-btn {
    width: 40px;
    height: 40px;
    top: 12px;
    right: 12px;
  }

  .cache-btn,
  .mini-mode-btn {
    min-height: 48px;
    flex: 1;
    justify-content: center;
  }

  .font-slider {
    min-height: 32px;
  }

  .lyrics-content {
    padding-bottom: calc(20px + var(--safe-area-bottom));
  }

  .lyric-line {
    font-size: calc(var(--font-size, 24px) - 2px) !important;
    margin-bottom: 6px;
  }
}

@media (max-width: 480px) {
  .cache-controls {
    flex-direction: column;
  }
}
</style>
