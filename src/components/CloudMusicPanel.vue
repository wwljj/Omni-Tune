<template>
  <div class="cloud-panel">
    <div class="panel-toolbar">
      <div class="spacer"></div>
      <div class="toolbar-actions">
        <button class="toolbar-btn toolbar-btn-outline"
                @click="triggerCloudUpload"
                :disabled="!isLoggedIn || isUploading">
          {{ isUploading ? '上传中…' : '添加云端' }}
        </button>
        <button v-if="cloudTracks.length > 0"
                class="toolbar-btn"
                :class="{ active: isBatchMode }"
                @click="toggleBatchMode">
          {{ isBatchMode ? '取消选择' : '批量选择' }}
        </button>
        <transition name="fade">
          <div v-if="isBatchMode && cloudTracks.length > 0"
               class="toolbar-batch-actions">
            <button class="toolbar-btn toolbar-btn-outline"
                    @click="toggleAllCloudTracks">
              {{ allCloudTracksSelected ? '取消全选' : '全选' }}
            </button>
            <button class="toolbar-btn toolbar-btn-outline"
                    :disabled="selectedCloudTrackCount === 0"
                    @click="batchDeleteCloudTracks">
              删除
            </button>
            <button class="toolbar-btn toolbar-btn-outline"
                    :disabled="selectedCloudTrackCount === 0"
                    @click="batchAddToPlaylist">
              添加到歌单
            </button>
          </div>
        </transition>
      </div>
    </div>

    <input ref="fileInput"
           type="file"
           accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac,.wma,.mp4"
           multiple
           style="display: none"
           @change="handleFileSelect" />

    <div v-if="isUploading"
         class="cloud-status">
      正在上传 {{ uploadLabel }}{{ uploadProgress > 0 ? ` · ${uploadProgress}%` : '' }}
    </div>

    <div v-if="!isLoggedIn"
         class="empty-state">
      <Icon icon="mdi:cloud-lock-outline"
            width="64"
            height="64"
            class="empty-icon" />
      <p>登录后可使用云端音乐</p>
      <p class="hint">上传后的音频会保存到服务器，同账号可跨设备播放。</p>
    </div>

    <template v-else>
      <div v-if="cloudTracks.length > 0"
           class="list-header">
        <div v-if="isBatchMode"
             class="header-select">选择</div>
        <div class="header-song">歌曲</div>
        <div class="header-artist">作者</div>
        <div class="header-actions">操作</div>
      </div>

      <div class="cloud-content"
           ref="cloudContentRef"
           @scroll="handleCloudContentScroll"
           @mousemove="handleCloudContentMouseMove"
           @mouseup="finishCloudTrackDragSort"
           @mouseleave="finishCloudTrackDragSort"
           @touchmove="handleCloudContentTouchMove"
           @touchend="finishCloudTrackDragSort"
           @touchcancel="finishCloudTrackDragSort">
        <div v-if="isLoading"
             class="empty-state">
          <Icon icon="mdi:cloud-sync-outline"
                width="64"
                height="64"
                class="empty-icon" />
          <p>正在加载云端音乐…</p>
        </div>

        <div v-else-if="cloudTracks.length === 0"
             class="empty-state">
          <Icon icon="mdi:cloud-music-outline"
                width="64"
                height="64"
                class="empty-icon" />
          <p>暂无云端音乐</p>
          <p class="hint">上传后，同账号可在其他设备直接播放。</p>
        </div>

        <div v-else
             class="tracks-list"
             ref="cloudTrackListRef">
          <div v-if="shouldVirtualizeCloudTracks"
               class="track-virtual-spacer"
               :style="{ height: `${topCloudTrackSpacerHeight}px` }"></div>
          <div v-for="(track, index) in renderedCloudTracks"
               :key="track.id"
               class="track-item"
               :class="{
                 active: audioStore.currentAudio?.id === track.id,
                 selected: selectedCloudTrackIdSet.has(track.id),
                 'sort-dragging': isCloudDragSortMode && cloudDragSortIndex === index,
                 'sort-over': isCloudDragSortMode && cloudOverSortIndex === index && cloudDragSortIndex !== null,
               }"
               @mousedown="handleCloudTrackDragStart(getRenderedCloudTrackIndex(index), $event)"
               @touchstart="handleCloudTrackDragStart(getRenderedCloudTrackIndex(index), $event)"
               @click="!hasTriggeredCloudDrag && handleTrackClick(track)">
            <label v-if="isBatchMode"
                   class="track-select"
                   @click.stop>
              <input type="checkbox"
                     :checked="selectedCloudTrackIdSet.has(track.id)"
                     @change="toggleCloudTrackSelection(track.id)" />
            </label>
            <div class="track-info">
              <div class="track-title-row">
                <HighlightedText class="track-title"
                                 :title="track.title"
                                 :text="track.title"
                                 :keyword="searchKeyword" />
                <span class="cloud-badge">云端</span>
              </div>
              <div v-if="getPlaybackStatusLabel(track)"
                   :title="getPlaybackStatusTitle(track)"
                   :class="['track-playback-status', getPlaybackStatusTone(track)]">
                {{ getPlaybackStatusLabel(track) }}
              </div>
            </div>

            <div class="track-artist-cell">
              <HighlightedText class="track-artist"
                               :title="track.artist || '云端音乐'"
                               :text="track.artist || '云端音乐'"
                               :keyword="searchKeyword" />
            </div>

            <div class="track-actions">
              <button class="action-btn favorite-btn"
                      :class="{ active: isFavorite(track.id) }"
                      :title="isFavorite(track.id) ? '取消收藏' : '收藏'"
                      @click.stop="toggleFavorite(track)">
                <Icon :icon="isFavorite(track.id) ? 'mdi:heart' : 'mdi:heart-outline'"
                      width="18"
                      height="18" />
              </button>
              <TrackActionMenu :items="getCloudMenuItems(track)"
                               @select="(action) => handleMenuSelect(track, action)" />
            </div>
          </div>
          <div v-if="shouldVirtualizeCloudTracks"
               class="track-virtual-spacer"
               :style="{ height: `${bottomCloudTrackSpacerHeight}px` }"></div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, inject, nextTick, watch } from 'vue'
import { Icon } from '@iconify/vue'
import { useAudioStore } from '../stores/audio'
import {
  toastError,
  toastInfo,
  toastSuccess,
  toastWarning,
} from '../utils/toast'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useTrackActions } from '../composables/useTrackActions'
import cloudMusicApi from '../api/cloudMusic'
import {
  readScopedStorageItem,
  writeScopedStorageItem,
} from '../utils/syncData'
import { readStoredUserInfo } from '../utils/userInfoStorage'
import { getTrackContentKey } from '../utils/trackIdentity'
import {
  getPlaybackNormalizationLabel,
  getPlaybackNormalizationTone,
  getPlaybackRepairActionLabel,
  isPlaybackNormalizationActive,
} from '../utils/playbackNormalization'

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')
const { searchKeyword } = useSearchHighlight()
const { addToQueue, addToQueueNext, addToPlaylist } = useTrackActions({
  openAddToPlaylistMenu,
})

const fileInput = ref(null)
const cloudTracks = ref([])
const isLoading = ref(false)
const isUploading = ref(false)
const uploadProgress = ref(0)
const uploadLabel = ref('')
const userInfo = ref(null)
const selectedCloudTrackIds = ref([])
const isBatchMode = ref(false)
const cloudContentRef = ref(null)
const cloudTrackListRef = ref(null)
const cloudScrollTop = ref(0)
const cloudViewportHeight = ref(345)
let cloudTracksSnapshot = ''
let cloudContentResizeObserver = null
let cloudNormalizationTimer = null
const cloudLongPressTimer = ref(null)
const isCloudDragSortMode = ref(false)
const cloudDragSortIndex = ref(null)
const cloudOverSortIndex = ref(null)
const hasTriggeredCloudDrag = ref(false)
const cloudDragStartY = ref(0)
const cloudDragStartX = ref(0)
const isCoarsePointer =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches
const CLOUD_DRAG_THRESHOLD = isCoarsePointer ? 18 : 10
const CLOUD_LONG_PRESS_DELAY_MS = isCoarsePointer ? 650 : 500
const CLOUD_TRACK_ROW_HEIGHT = 68
const CLOUD_TRACK_OVERSCAN = 6
const CLOUD_TRACK_VIRTUALIZATION_THRESHOLD = 40
const CLOUD_MUSIC_ORDER_STORAGE_KEY = 'bili-audio-cloud-music-order'
const CLOUD_NORMALIZATION_POLL_MS = 4000

const getCloudMenuItems = (track) => [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  {
    key: 'repair',
    label: getPlaybackRepairActionLabel(track?.normalizeStatus),
    icon: 'mdi:refresh',
  },
  { key: 'divider-remove', divider: true },
  {
    key: 'remove',
    label: '删除云端音乐',
    icon: 'mdi:delete-outline',
    danger: true,
  },
]

const readCurrentUserInfo = () => readStoredUserInfo()

const refreshUserInfo = () => {
  userInfo.value = readCurrentUserInfo()
}

const isLoggedIn = computed(() => {
  const user = userInfo.value
  return Boolean(user?.uid || user?.mid || user?.id)
})

const selectedCloudTrackCount = computed(
  () => selectedCloudTrackIds.value.length
)
const selectedCloudTrackIdSet = computed(
  () => new Set(selectedCloudTrackIds.value)
)

const selectedCloudTracks = computed(() =>
  cloudTracks.value.filter((track) =>
    selectedCloudTrackIdSet.value.has(track.id)
  )
)

const allCloudTracksSelected = computed(() => {
  return (
    cloudTracks.value.length > 0 &&
    selectedCloudTrackIds.value.length === cloudTracks.value.length
  )
})

const shouldVirtualizeCloudTracks = computed(
  () =>
    !isCloudDragSortMode.value &&
    cloudTracks.value.length > CLOUD_TRACK_VIRTUALIZATION_THRESHOLD
)

const visibleCloudTrackRange = computed(() => {
  if (!shouldVirtualizeCloudTracks.value) {
    return {
      start: 0,
      end: cloudTracks.value.length,
    }
  }

  const visibleCount = Math.max(
    Math.ceil(cloudViewportHeight.value / CLOUD_TRACK_ROW_HEIGHT),
    1
  )
  const start = Math.max(
    Math.floor(cloudScrollTop.value / CLOUD_TRACK_ROW_HEIGHT) -
      CLOUD_TRACK_OVERSCAN,
    0
  )
  const end = Math.min(
    start + visibleCount + CLOUD_TRACK_OVERSCAN * 2,
    cloudTracks.value.length
  )

  return { start, end }
})

const visibleCloudTracks = computed(() =>
  cloudTracks.value.slice(
    visibleCloudTrackRange.value.start,
    visibleCloudTrackRange.value.end
  )
)

const renderedCloudTracks = computed(() =>
  shouldVirtualizeCloudTracks.value
    ? visibleCloudTracks.value
    : cloudTracks.value
)

const getRenderedCloudTrackIndex = (index) =>
  shouldVirtualizeCloudTracks.value
    ? visibleCloudTrackRange.value.start + index
    : index

const topCloudTrackSpacerHeight = computed(() =>
  shouldVirtualizeCloudTracks.value
    ? visibleCloudTrackRange.value.start * CLOUD_TRACK_ROW_HEIGHT
    : 0
)

const bottomCloudTrackSpacerHeight = computed(() => {
  if (!shouldVirtualizeCloudTracks.value) {
    return 0
  }

  return Math.max(
    (cloudTracks.value.length - visibleCloudTrackRange.value.end) *
      CLOUD_TRACK_ROW_HEIGHT,
    0
  )
})

const dedupeTracksByContent = (tracks = []) => {
  const seen = new Set()
  return tracks.filter((track) => {
    const key = getTrackContentKey(track)
    if (seen.has(key)) {
      return false
    }

    seen.add(key)
    return true
  })
}

const parseFileName = (fileName) => {
  const nameWithoutExt = fileName.replace(/\.[^/.]+$/, '')

  const patterns = [
    /^(.+?)\s*-\s*(.+)$/,
    /^(.+?) - (.+)$/,
    /^【(.+?)】(.+)$/,
    /^(.+?)【(.+?)】/,
  ]

  for (const pattern of patterns) {
    const match = nameWithoutExt.match(pattern)
    if (match) {
      return {
        artist: match[1].trim(),
        title: match[2].trim(),
      }
    }
  }

  return {
    artist: '云端音乐',
    title: nameWithoutExt,
  }
}

const extractAudioMeta = (file) =>
  new Promise((resolve) => {
    const audio = new Audio()
    const url = URL.createObjectURL(file)
    const baseMeta = parseFileName(file.name)

    const finalize = (duration = 0) => {
      URL.revokeObjectURL(url)
      resolve({
        ...baseMeta,
        duration: Number.isFinite(duration) ? duration : 0,
      })
    }

    audio.preload = 'metadata'
    audio.src = url
    audio.onloadedmetadata = () => finalize(audio.duration)
    audio.onerror = () => finalize(0)
  })

const normalizeCloudTrack = (track) => ({
  ...track,
  cloudTrackId: track.cloudTrackId || track.id,
  isCloud: true,
  audioUrl: track.audioUrl || track.streamUrl || '',
})

const createCloudTracksSnapshot = (tracks = []) =>
  Array.isArray(tracks)
    ? tracks
        .map((track) =>
          [
            track.id,
            track.title || '',
            track.artist || '',
            Math.round(Number(track.duration) || 0),
            track.normalizeStatus || '',
          ].join(':')
        )
        .join('|')
    : ''

const hasPendingCloudNormalization = (tracks = cloudTracks.value) =>
  Array.isArray(tracks) &&
  tracks.some((track) => isPlaybackNormalizationActive(track?.normalizeStatus))

const stopCloudNormalizationPolling = () => {
  if (cloudNormalizationTimer) {
    clearTimeout(cloudNormalizationTimer)
    cloudNormalizationTimer = null
  }
}

const startCloudNormalizationPolling = () => {
  stopCloudNormalizationPolling()

  if (!hasPendingCloudNormalization()) {
    return
  }

  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    return
  }

  cloudNormalizationTimer = setTimeout(async () => {
    try {
      await loadCloudTracks({ force: true, silent: true })
    } finally {
      startCloudNormalizationPolling()
    }
  }, CLOUD_NORMALIZATION_POLL_MS)
}

const handleCloudVisibilityChange = () => {
  if (typeof document === 'undefined') {
    return
  }

  if (document.visibilityState === 'visible') {
    if (hasPendingCloudNormalization()) {
      void loadCloudTracks({ force: true, silent: true })
      startCloudNormalizationPolling()
    }
    return
  }

  stopCloudNormalizationPolling()
}

const getStoredCloudTrackOrder = () =>
  readScopedStorageItem(CLOUD_MUSIC_ORDER_STORAGE_KEY, [])

const persistCloudTrackOrder = (tracks = cloudTracks.value) => {
  writeScopedStorageItem(
    CLOUD_MUSIC_ORDER_STORAGE_KEY,
    Array.isArray(tracks) ? tracks.map((track) => track.id) : []
  )
}

const applyStoredCloudTrackOrder = (tracks = []) => {
  const storedTrackIds = getStoredCloudTrackOrder()
  if (!Array.isArray(storedTrackIds) || storedTrackIds.length === 0) {
    return tracks
  }

  const trackMap = new Map(tracks.map((track) => [track.id, track]))
  const orderedTracks = []
  const normalizedOrder = []

  storedTrackIds.forEach((trackId) => {
    const track = trackMap.get(trackId)
    if (!track) {
      return
    }

    orderedTracks.push(track)
    normalizedOrder.push(trackId)
    trackMap.delete(trackId)
  })

  tracks.forEach((track) => {
    if (!trackMap.has(track.id)) {
      return
    }

    orderedTracks.push(track)
    normalizedOrder.push(track.id)
    trackMap.delete(track.id)
  })

  if (normalizedOrder.join('|') !== storedTrackIds.join('|')) {
    writeScopedStorageItem(CLOUD_MUSIC_ORDER_STORAGE_KEY, normalizedOrder)
  }

  return orderedTracks
}

const applyCloudTracks = (tracks = []) => {
  const normalizedTracks = Array.isArray(tracks)
    ? applyStoredCloudTrackOrder(
        tracks.map((track) => normalizeCloudTrack(track))
      )
    : []
  const nextSnapshot = createCloudTracksSnapshot(normalizedTracks)
  const normalizedTrackIdSet = new Set(
    normalizedTracks.map((track) => track.id)
  )

  if (nextSnapshot !== cloudTracksSnapshot) {
    cloudTracksSnapshot = nextSnapshot
    cloudTracks.value = normalizedTracks
  }

  if (hasPendingCloudNormalization(normalizedTracks)) {
    startCloudNormalizationPolling()
  } else {
    stopCloudNormalizationPolling()
  }

  selectedCloudTrackIds.value = selectedCloudTrackIds.value.filter((id) =>
    normalizedTrackIdSet.has(id)
  )

  if (normalizedTracks.length === 0) {
    isBatchMode.value = false
  }

  void nextTick(() => {
    syncCloudViewport()
    const container = cloudContentRef.value
    if (!container) {
      return
    }

    const maxScrollTop = Math.max(
      container.scrollHeight - container.clientHeight,
      0
    )
    if (container.scrollTop > maxScrollTop) {
      container.scrollTop = maxScrollTop
    }
    cloudScrollTop.value = container.scrollTop
  })
}

const handleCloudContentScroll = (event) => {
  cloudScrollTop.value = event.target?.scrollTop || 0
}

const isInteractiveCloudDragTarget = (event) => {
  const target = event?.target
  return (
    typeof Element !== 'undefined' &&
    target instanceof Element &&
    Boolean(
      target.closest(
        'button, a, input, textarea, select, label, [data-no-drag-sort], .track-select, .track-actions'
      )
    )
  )
}

const startCloudLongPressTimer = (index) => {
  cloudLongPressTimer.value = setTimeout(() => {
    isCloudDragSortMode.value = true
    cloudDragSortIndex.value = index
    cloudOverSortIndex.value = index
    hasTriggeredCloudDrag.value = true
    document.body.style.cursor = 'grabbing'
  }, CLOUD_LONG_PRESS_DELAY_MS)
}

const clearCloudLongPressTimer = () => {
  if (cloudLongPressTimer.value) {
    clearTimeout(cloudLongPressTimer.value)
    cloudLongPressTimer.value = null
  }
}

const handleCloudTrackDragStart = (index, event) => {
  if (isBatchMode.value || isInteractiveCloudDragTarget(event)) {
    return
  }

  hasTriggeredCloudDrag.value = false
  cloudDragStartY.value =
    event.clientY || (event.touches && event.touches[0].clientY) || 0
  cloudDragStartX.value =
    event.clientX || (event.touches && event.touches[0].clientX) || 0
  startCloudLongPressTimer(index)
}

const getCloudTrackIndexFromEvent = (clientY) => {
  if (!cloudTrackListRef.value) {
    return -1
  }

  const items = cloudTrackListRef.value.querySelectorAll('.track-item')
  for (let index = 0; index < items.length; index += 1) {
    const rect = items[index].getBoundingClientRect()
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return index
    }
  }

  return -1
}

const reorderCloudTracks = (targetIndex) => {
  if (
    cloudDragSortIndex.value === null ||
    targetIndex < 0 ||
    cloudDragSortIndex.value === targetIndex
  ) {
    return
  }

  const nextTracks = [...cloudTracks.value]
  const [draggedTrack] = nextTracks.splice(cloudDragSortIndex.value, 1)
  if (!draggedTrack) {
    return
  }

  nextTracks.splice(targetIndex, 0, draggedTrack)
  cloudTracks.value = nextTracks
  cloudTracksSnapshot = createCloudTracksSnapshot(nextTracks)
  cloudDragSortIndex.value = targetIndex
  cloudOverSortIndex.value = targetIndex
}

const handleCloudContentMouseMove = (event) => {
  const deltaY = Math.abs(event.clientY - cloudDragStartY.value)
  const deltaX = Math.abs(event.clientX - cloudDragStartX.value)

  if (
    !isCloudDragSortMode.value &&
    deltaY > CLOUD_DRAG_THRESHOLD &&
    deltaY > deltaX
  ) {
    clearCloudLongPressTimer()
    return
  }

  if (!isCloudDragSortMode.value || cloudDragSortIndex.value === null) {
    return
  }

  event.preventDefault()
  event.stopPropagation()
  clearCloudLongPressTimer()
  reorderCloudTracks(getCloudTrackIndexFromEvent(event.clientY))
}

const handleCloudContentTouchMove = (event) => {
  const touch = event.touches?.[0]
  if (!touch) {
    return
  }

  const deltaY = Math.abs(touch.clientY - cloudDragStartY.value)
  const deltaX = Math.abs(touch.clientX - cloudDragStartX.value)

  if (
    !isCloudDragSortMode.value &&
    deltaY > CLOUD_DRAG_THRESHOLD &&
    deltaY > deltaX
  ) {
    clearCloudLongPressTimer()
    return
  }

  if (!isCloudDragSortMode.value || cloudDragSortIndex.value === null) {
    return
  }

  event.preventDefault()
  event.stopPropagation()
  clearCloudLongPressTimer()
  reorderCloudTracks(getCloudTrackIndexFromEvent(touch.clientY))
}

const finishCloudTrackDragSort = () => {
  clearCloudLongPressTimer()
  if (!isCloudDragSortMode.value) {
    return
  }

  isCloudDragSortMode.value = false
  cloudDragSortIndex.value = null
  cloudOverSortIndex.value = null
  document.body.style.cursor = ''
  persistCloudTrackOrder()
  cloudMusicApi.setListCache(cloudTracks.value)
}

const syncCloudViewport = () => {
  cloudViewportHeight.value = cloudContentRef.value?.clientHeight || 345
}

const loadCloudTracks = async ({ force = false, silent = false } = {}) => {
  refreshUserInfo()

  if (!isLoggedIn.value) {
    cloudTracksSnapshot = ''
    cloudTracks.value = []
    selectedCloudTrackIds.value = []
    isBatchMode.value = false
    stopCloudNormalizationPolling()
    return
  }

  isLoading.value = true
  const response = await cloudMusicApi.getList({ force })
  isLoading.value = false

  if (!response.success) {
    if (!silent) {
      toastError(response.message || '获取云端音乐失败')
    }
    return
  }

  applyCloudTracks(response.data)
}

const toggleBatchMode = () => {
  isBatchMode.value = !isBatchMode.value

  if (!isBatchMode.value) {
    selectedCloudTrackIds.value = []
  }
}

const toggleCloudTrackSelection = (trackId) => {
  const selected = new Set(selectedCloudTrackIds.value)

  if (selected.has(trackId)) {
    selected.delete(trackId)
  } else {
    selected.add(trackId)
  }

  selectedCloudTrackIds.value = Array.from(selected)
}

const toggleAllCloudTracks = () => {
  if (allCloudTracksSelected.value) {
    selectedCloudTrackIds.value = []
    return
  }

  selectedCloudTrackIds.value = cloudTracks.value.map((track) => track.id)
}

const triggerCloudUpload = () => {
  refreshUserInfo()

  if (!isLoggedIn.value) {
    toastInfo('请先登录账号后再上传云端音乐')
    return
  }

  fileInput.value?.click()
}

const handleFileSelect = async (event) => {
  const files = Array.from(event.target.files || [])
  event.target.value = ''

  if (files.length === 0) {
    return
  }

  refreshUserInfo()
  if (!isLoggedIn.value) {
    toastInfo('请先登录账号后再上传云端音乐')
    return
  }

  isUploading.value = true
  let uploadedCount = 0
  let skippedCount = 0
  let failedCount = 0

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]
    uploadLabel.value = `${index + 1}/${files.length} · ${file.name}`
    uploadProgress.value = 0

    const meta = await extractAudioMeta(file)
    const response = await cloudMusicApi.upload(file, meta, (progress) => {
      uploadProgress.value = progress
    })

    if (!response.success) {
      failedCount += 1
      toastError(`${file.name} 上传失败：${response.message || '未知错误'}`)
      continue
    }

    if (response.skipped) {
      skippedCount += 1
      continue
    }

    uploadedCount += 1
  }

  isUploading.value = false
  uploadProgress.value = 0
  uploadLabel.value = ''

  if (uploadedCount > 0) {
    await loadCloudTracks()
  }

  if (uploadedCount > 0 && skippedCount === 0 && failedCount === 0) {
    toastSuccess(`成功上传 ${uploadedCount} 个文件`)
    return
  }

  if (uploadedCount === 0 && skippedCount > 0 && failedCount === 0) {
    toastInfo(
      skippedCount === 1
        ? '这首歌已在云端，已跳过重复上传'
        : `${skippedCount} 个文件已在云端，已跳过重复上传`
    )
    return
  }

  if (failedCount === 0) {
    toastSuccess(`成功上传 ${uploadedCount} 个，重复跳过 ${skippedCount} 个`)
    return
  }

  toastWarning(
    `上传完成：成功 ${uploadedCount} 个，重复跳过 ${skippedCount} 个，失败 ${failedCount} 个`
  )
}

const playTrack = (track) => {
  audioStore.setPlaylist(cloudTracks.value)
  audioStore.playAudio(track)
}

const handleTrackClick = (track) => {
  if (isBatchMode.value) {
    toggleCloudTrackSelection(track.id)
    return
  }

  playTrack(track)
}

const handleRepairTrack = async (track) => {
  const response = await cloudMusicApi.repair(track.id)
  if (!response.success) {
    toastError(response.message || '修复云端音乐失败')
    return
  }

  await loadCloudTracks({ force: true })
  const normalizedStatus = response.data?.normalizeStatus
  const message =
    normalizedStatus === 'completed'
      ? '云端播放文件已重新生成'
      : normalizedStatus === 'processing'
        ? '已开始重新优化云端播放文件'
        : '已加入云端播放文件修复队列'

  toastInfo(message)
}

const removeTrack = async (track) => {
  if (!window.confirm(`确定删除云端音乐“${track.title}”吗？`)) {
    return
  }

  const response = await cloudMusicApi.remove(track.id)
  if (!response.success) {
    toastError(response.message || '删除云端音乐失败')
    return
  }

  applyCloudTracks(cloudTracks.value.filter((item) => item.id !== track.id))
  toastSuccess('云端音乐已删除')
}

const batchAddToPlaylist = () => {
  if (selectedCloudTracks.value.length === 0) {
    return
  }

  const tracks = dedupeTracksByContent(selectedCloudTracks.value)

  if (tracks.length === 0) {
    toastInfo('没有可添加的歌曲')
    return
  }

  addToPlaylist(tracks)
}

const batchDeleteCloudTracks = async () => {
  if (selectedCloudTracks.value.length === 0) {
    return
  }

  if (
    !window.confirm(
      `确定删除选中的 ${selectedCloudTracks.value.length} 首云端音乐吗？`
    )
  ) {
    return
  }

  let successCount = 0
  const deletedIds = new Set()

  for (const track of selectedCloudTracks.value) {
    const response = await cloudMusicApi.remove(track.id)
    if (response.success) {
      successCount += 1
      deletedIds.add(track.id)
    }
  }

  if (successCount === 0) {
    toastError('批量删除失败')
    return
  }

  applyCloudTracks(
    cloudTracks.value.filter((track) => !deletedIds.has(track.id))
  )
  toastSuccess(`已删除 ${successCount} 首云端音乐`)
}

const handleMenuSelect = (track, action) => {
  switch (action) {
    case 'next':
      addToQueueNext(track)
      break
    case 'queue':
      addToQueue(track)
      break
    case 'playlist':
      addToPlaylist(track)
      break
    case 'repair':
      void handleRepairTrack(track)
      break
    case 'remove':
      removeTrack(track)
      break
    default:
      break
  }
}

const isFavorite = (trackId) =>
  audioStore.favoriteIdSet.has(trackId)

const toggleFavorite = (track) => {
  audioStore.toggleFavorite(track)
}

const getPlaybackStatusLabel = (track) =>
  getPlaybackNormalizationLabel(track?.normalizeStatus)

const getPlaybackStatusTone = (track) =>
  getPlaybackNormalizationTone(track?.normalizeStatus)

const getPlaybackStatusTitle = (track) =>
  track?.normalizeError || getPlaybackStatusLabel(track)

const handleCloudMusicUpdated = () => {
  void loadCloudTracks({ force: true })
}

watch(
  () => [cloudTracks.value.length, isBatchMode.value, isCloudDragSortMode.value],
  () => {
    void nextTick(() => {
      syncCloudViewport()
    })
  }
)

onMounted(() => {
  refreshUserInfo()
  void loadCloudTracks()
  void nextTick(() => {
    syncCloudViewport()
    if (
      typeof ResizeObserver !== 'undefined' &&
      cloudContentRef.value
    ) {
      cloudContentResizeObserver = new ResizeObserver(() => {
        syncCloudViewport()
      })
      cloudContentResizeObserver.observe(cloudContentRef.value)
    }
  })
  window.addEventListener('storage', refreshUserInfo)
  window.addEventListener('focus', refreshUserInfo)
  window.addEventListener('cloud-music-updated', handleCloudMusicUpdated)
  document.addEventListener('visibilitychange', handleCloudVisibilityChange)
})

onUnmounted(() => {
  clearCloudLongPressTimer()
  stopCloudNormalizationPolling()
  document.body.style.cursor = ''
  if (cloudContentResizeObserver) {
    cloudContentResizeObserver.disconnect()
    cloudContentResizeObserver = null
  }
  window.removeEventListener('storage', refreshUserInfo)
  window.removeEventListener('focus', refreshUserInfo)
  window.removeEventListener('cloud-music-updated', handleCloudMusicUpdated)
  document.removeEventListener('visibilitychange', handleCloudVisibilityChange)
})
</script>

<style scoped>
.cloud-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.panel-toolbar {
  display: flex;
  align-items: center;
  padding-bottom: 12px;
  flex-shrink: 0;
}

.spacer {
  flex: 1;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.toolbar-batch-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.toolbar-btn {
  min-height: 34px;
  padding: 6px 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 13px;
  font-weight: 600;
}

.toolbar-btn:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.14);
  border-color: rgba(14, 165, 233, 0.25);
}

.toolbar-btn.active {
  background: rgba(14, 165, 233, 0.18);
  border-color: rgba(14, 165, 233, 0.32);
  color: var(--primary);
}

.toolbar-btn-outline {
  background: rgba(255, 255, 255, 0.08);
}

.toolbar-actions > .toolbar-btn-outline:first-child {
  background: rgba(14, 165, 233, 0.18);
  border-color: rgba(14, 165, 233, 0.32);
}

.toolbar-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.track-select input {
  width: 16px;
  height: 16px;
  accent-color: var(--primary);
  cursor: pointer;
}

.cloud-status {
  flex-shrink: 0;
  margin-bottom: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(14, 165, 233, 0.12);
  border: 1px solid rgba(14, 165, 233, 0.2);
  color: var(--text-secondary);
  font-size: 13px;
}

.list-header {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 8px 0;
  font-size: 13px;
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  margin-bottom: 4px;
}

.header-select {
  width: 48px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}

.header-song {
  flex: 2;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.header-artist {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.header-actions {
  width: 100px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  text-align: center;
}

.cloud-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.cloud-content::-webkit-scrollbar {
  display: none;
}

.tracks-list {
  display: flex;
  flex-direction: column;
}

.track-item {
  display: flex;
  align-items: center;
  border-radius: 8px;
  margin-bottom: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
  contain: layout style paint;
  content-visibility: auto;
  contain-intrinsic-size: 64px;
}

.track-item.sort-dragging {
  opacity: 0.5;
  transform: scale(1.02);
  z-index: 100;
  pointer-events: none;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
}

.track-item.sort-over {
  border-top: 2px solid var(--primary);
}

.track-item.sort-dragging .track-select,
.track-item.sort-over .track-select {
  pointer-events: none;
}

.track-item:hover {
  background-color: var(--bg-hover);
}

.track-item.active {
  background: rgba(14, 165, 233, 0.15);
  border-left: 3px solid var(--primary);
}

.track-item.selected {
  background: rgba(14, 165, 233, 0.1);
}

.track-select {
  width: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.track-info {
  flex: 2;
  min-width: 0;
}

.track-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.track-playback-status {
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.3;
  color: var(--text-secondary);

  &.ready {
    color: rgba(74, 222, 128, 0.92);
  }

  &.working {
    color: rgba(56, 189, 248, 0.95);
  }

  &.pending {
    color: rgba(250, 204, 21, 0.95);
  }

  &.failed {
    color: rgba(248, 113, 113, 0.95);
  }
}

.track-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.cloud-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.14);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.track-artist-cell {
  flex: 1;
  min-width: 0;
}

.track-artist {
  font-size: 14px;
  color: var(--text-secondary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100px;
  flex-shrink: 0;
}

.action-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.action-btn:hover {
  color: var(--error);
}

.action-btn.favorite-btn.active {
  color: #ef4444;
}

.empty-state {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-muted);
}

.empty-state p:first-of-type {
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 12px;
  color: var(--text-secondary);
}

.empty-state p {
  margin: 8px 0;
}

.empty-icon {
  opacity: 0.5;
  margin-bottom: 16px;
}

.hint {
  font-size: 14px;
  opacity: 0.7;
}

@media (max-width: 768px) {
  .toolbar-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .toolbar-btn {
    min-height: 32px;
    padding: 4px 10px;
  }

  .list-header {
    display: none;
  }

  .track-select {
    grid-area: select;
    width: 36px;
  }

  .track-info {
    grid-area: info;
  }

  .track-artist-cell {
    grid-area: artist;
  }

  .track-actions {
    grid-area: actions;
    width: auto;
    justify-self: end;
  }

  .track-title-row {
    flex-wrap: wrap;
    gap: 6px;
  }

  .action-btn {
    width: 36px;
    height: 36px;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}
</style>
