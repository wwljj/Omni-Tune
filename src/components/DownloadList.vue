<template>
  <div class="download-list">
    <div class="list-header">
      <div class="spacer"></div>
      <div class="header-actions">
        <button class="btn btn-outline"
                @click="handleClearCompleted"
                :disabled="!hasCompletedTasks"
                v-if="!isSelectMode">
          清理已完成
        </button>
        <button class="btn"
                :class="{ 'active': isSelectMode }"
                @click="toggleSelectMode">
          {{ isSelectMode ? '取消选择' : '批量选择' }}
        </button>
        <transition name="fade">
          <div v-if="isSelectMode"
               class="batch-actions">
            <button class="btn btn-outline"
                    @click="toggleSelectAll">
              {{ isAllSelected ? '取消全选' : '全选' }}
            </button>
            <button class="btn btn-outline"
                    @click="batchDelete"
                    :disabled="selectedIds.length === 0">
              删除
            </button>
            <button class="btn btn-outline"
                    @click="batchAddToPlaylist"
                    :disabled="selectedIds.length === 0">
              添加到歌单
            </button>
          </div>
        </transition>
      </div>
    </div>

    <div v-if="downloads.length > 0"
         class="table-header">
      <div class="table-header-title">歌曲</div>
      <div class="table-header-status">状态</div>
      <div class="table-header-actions">操作</div>
    </div>

    <div class="list-content">
      <div v-if="downloads.length === 0"
           class="empty-state">
        <p>暂无下载任务</p>
        <p class="hint">点击歌曲列表中的下载按钮开始下载</p>
      </div>

      <div v-else>
        <div class="download-items"
             ref="downloadsListRef"
             @mousemove="handleContainerMouseMove"
             @mouseup="handleContainerMouseUp"
             @mouseleave="handleContainerMouseUp"
             @touchmove="handleContainerTouchMove"
             @touchend="handleContainerMouseUp">
          <div v-for="(task, index) in displayDownloads"
               :key="task.id"
               class="download-item"
               :class="{ 'clickable': task.status === 'completed', 'selected': selectedIdSet.has(task.id), 'active': audioStore.currentAudio?.id === getDownloadedTrackId(task), 'sort-dragging': dragSortIndex === index, 'sort-over': overSortIndex === index && dragSortIndex !== null }"
               @mousedown="handleDragSortMouseDown(index, $event)"
               @touchstart="handleDragSortMouseDown(index, $event)"
               @click="isSelectMode ? toggleSelect(task.id) : !hasTriggeredDrag && task.status === 'completed' && handlePlayDownloaded(task)">
            <div v-if="isSelectMode"
                 class="item-checkbox"
                 @click.stop="toggleSelect(task.id)">
              <Icon :icon="selectedIdSet.has(task.id) ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'"
                    width="20"
                    height="20" />
            </div>
            <div class="item-info">
              <HighlightedText class="item-title"
                               :title="task.title"
                               :text="task.title"
                               :keyword="searchKeyword" />
            </div>
            <div class="item-status">
              <span :class="['status-badge', task.status]">
                {{ getStatusText(task.status) }}
              </span>
              <span v-if="task.status === 'downloading'"
                    class="progress-text">
                {{ task.progress.toFixed(1) }}%
              </span>
              <span v-if="getPlaybackStatusLabel(task)"
                    :title="getPlaybackStatusTitle(task)"
                    :class="['playback-status', getPlaybackStatusTone(task)]">
                {{ getPlaybackStatusLabel(task) }}
              </span>
            </div>
            <div class="item-actions">
              <button v-if="task.status === 'downloading'"
                      class="action-btn cancel"
                      @click.stop="handleCancel(task.id)"
                      title="取消">
                <Icon icon="mdi:close"
                      width="18"
                      height="18" />
              </button>
              <button v-if="task.status === 'failed'"
                      class="action-btn retry"
                      @click.stop="handleRetry(task)"
                      title="重试">
                <Icon icon="mdi:refresh"
                      width="18"
                      height="18" />
              </button>
              <template v-if="task.status === 'completed'">
                <button class="action-btn heart-btn"
                        :class="{ 'active': isFavorite(task) }"
                        @click.stop="toggleFavorite(task)"
                        :title="isFavorite(task) ? '取消收藏' : '收藏'">
                  <Icon :icon="isFavorite(task) ? 'mdi:heart' : 'mdi:heart-outline'"
                        width="18"
                        height="18" />
                </button>
                <TrackActionMenu :items="getMenuItems(task)"
                                 @select="(action) => handleMenuSelect(task, action)" />
              </template>
              <button v-if="task.status !== 'completed'"
                      class="action-btn delete"
                      @click.stop="handleDelete(task.id)"
                      title="删除">
                <Icon icon="mdi:trash-can"
                      width="18"
                      height="18" />
              </button>
            </div>

            <div v-if="task.status === 'downloading'"
                 class="progress-bar">
              <div class="progress"
                   :style="{ width: task.progress + '%' }"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showClearConfirm"
           class="confirm-modal-overlay"
           @click="cancelClearCompleted">
        <div class="confirm-modal"
             @click.stop>
          <div class="confirm-modal-title">确认清理</div>
          <div class="confirm-modal-content">确定要清理所有已完成的下载任务吗？正在下载中的任务将被保留</div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel"
                    @click="cancelClearCompleted">取消</button>
            <button class="confirm-btn confirm"
                    @click="confirmClearCompleted">确定清理</button>
          </div>
        </div>
      </div>
    </Teleport>

    <TitleEditModal :visible="showEditTitleModal"
                    v-model="editTitle"
                    title="修改下载标题"
                    placeholder="输入新的歌曲标题"
                    @update:visible="(value) => !value && handleCancelEdit()"
                    @confirm="handleSaveTitle" />

    <Teleport to="body">
      <div v-if="showAddToPlaylistMenu"
           class="add-to-playlist-overlay"
           @click="closeAddToPlaylistMenu">
        <div class="add-to-playlist-modal"
             @click.stop>
          <div class="modal-header">
            <h3>{{ selectedTracksForPlaylist.length > 1 ? '添加 ' + selectedTracksForPlaylist.length + ' 首到歌单' : '添加到歌单' }}</h3>
            <button class="close-btn"
                    @click="closeAddToPlaylistMenu">
              <Icon icon="mdi:close"
                    width="20"
                    height="20" />
            </button>
          </div>
          <div class="modal-body">
            <div v-if="playlists.length === 0"
                 class="empty-playlists">
              <p>暂无歌单</p>
              <p class="hint">请先创建歌单</p>
            </div>
            <div v-else
                 class="playlist-list">
              <div v-for="playlist in playlists"
                   :key="playlist.id"
                   class="playlist-item"
                   @click="addToPlaylist(playlist.id)">
                <Icon icon="mdi:playlist-music"
                      width="20"
                      height="20" />
                <span>{{ playlist.name }}</span>
                <span class="track-count">{{ playlist.tracks.length }} 首</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, inject, Teleport } from 'vue'
import { useAudioStore } from '../stores/audio'
import downloadApi from '../api/download'
import { Icon } from '@iconify/vue'
import userDataApi from '../api/userData'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import TitleEditModal from './TitleEditModal.vue'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useTrackActions } from '../composables/useTrackActions'
import { showErrorToast } from '../utils/error'
import { toastSuccess, toastWarning, toastInfo } from '../utils/toast'
import {
  DOWNLOADS_STORAGE_KEY,
  PLAYLISTS_STORAGE_KEY,
  touchPlaylist,
  writeScopedStorageItem,
} from '../utils/syncData'
import { normalizeDownloadUrl } from '../config/api'
import { hasStoredUserInfo } from '../utils/userInfoStorage'
import { hasSameTrack } from '../utils/trackIdentity'
import {
  isPlaybackNormalizationActive,
  getPlaybackNormalizationLabel,
  getPlaybackRepairActionLabel,
  getPlaybackNormalizationTone,
} from '../utils/playbackNormalization'

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')
const playlists = inject('playlists')
const { searchKeyword } = useSearchHighlight()
const {
  addToQueue,
  addToQueueNext,
  addToPlaylist: addToPlaylistFromStore,
  copyLink,
  toggleFavorite: toggleTrackFavorite,
} = useTrackActions({
  openAddToPlaylistMenu,
})

const isSelectMode = ref(false)
const selectedIds = ref([])
const selectedIdSet = computed(() => new Set(selectedIds.value))

const isAllSelected = computed(() => {
  return (
    downloads.value.length > 0 &&
    selectedIds.value.length === downloads.value.length
  )
})

const toggleSelectMode = () => {
  isSelectMode.value = !isSelectMode.value
  selectedIds.value = []
}

const toggleSelect = (id) => {
  const index = selectedIds.value.indexOf(id)
  if (index > -1) {
    selectedIds.value.splice(index, 1)
  } else {
    selectedIds.value.push(id)
  }
}

const toggleSelectAll = () => {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = downloads.value.map((t) => t.id)
  }
}

const batchDelete = () => {
  if (selectedIds.value.length === 0) return
  if (confirm(`确定要删除选中的 ${selectedIds.value.length} 个任务吗？`)) {
    selectedIds.value.forEach((id) => {
      downloadApi.cancelDownload(id)
    })
    selectedIds.value = []
    isSelectMode.value = false
  }
}

const showAddToPlaylistMenu = ref(false)
const selectedTracksForPlaylist = ref([])

const openAddToPlaylistModal = (tracks) => {
  const nextTracks = (Array.isArray(tracks) ? tracks : [tracks]).filter(Boolean)
  if (nextTracks.length === 0) {
    toastInfo('没有可添加的歌曲')
    return
  }
  selectedTracksForPlaylist.value = nextTracks
  showAddToPlaylistMenu.value = true
}

const closeAddToPlaylistMenu = () => {
  showAddToPlaylistMenu.value = false
  selectedTracksForPlaylist.value = []
}

const savePlaylists = () => {
  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)

  if (hasStoredUserInfo()) {
    void userDataApi.updatePlaylists(playlists.value).catch(() => undefined)
  }
}

const addToPlaylist = (playlistId) => {
  const playlist = playlists.value.find((p) => p.id === playlistId)
  const tracksToAdd = selectedTracksForPlaylist.value.filter(
    (track) => track && typeof track.id !== 'undefined'
  )

  if (playlist && tracksToAdd.length > 0) {
    let addedCount = 0
    let skippedCount = 0

    tracksToAdd.forEach((track) => {
      const trackExists = hasSameTrack(playlist.tracks, track)
      if (trackExists) {
        skippedCount++
        return
      }

      playlist.tracks.push(track)
      addedCount++

      if (!playlist.cover && track.cover) {
        playlist.cover = track.cover
      }
    })

    if (addedCount === 0) {
      toastInfo(
        tracksToAdd.length > 1 ? '选中的歌曲都已在歌单中' : '这首歌已在歌单中'
      )
      return
    }

    const updatedPlaylist = touchPlaylist(playlist)
    playlists.value = playlists.value.map((item) =>
      item.id === updatedPlaylist.id ? updatedPlaylist : item
    )
    savePlaylists()

    if (addedCount === 1 && skippedCount === 0) {
      toastSuccess('已添加到歌单')
    } else if (skippedCount > 0) {
      toastSuccess(`已添加 ${addedCount} 首，${skippedCount} 首已存在`)
    } else {
      toastSuccess(`已添加 ${addedCount} 首到歌单`)
    }
    closeAddToPlaylistMenu()
  }
}

const batchAddToPlaylist = () => {
  if (selectedIds.value.length === 0) return
  const selectedTasks = downloads.value.filter(
    (t) => selectedIdSet.value.has(t.id) && t.status === 'completed'
  )
  const tracks = selectedTasks.map((task) => toDownloadedTrack(task))
  openAddToPlaylistModal(tracks)
}

const downloadsListRef = ref(null)
const longPressTimer = ref(null)
const isDragSortMode = ref(false)
const dragSortIndex = ref(null)
const overSortIndex = ref(null)
const hasTriggeredDrag = ref(false)
const startY = ref(0)
const startX = ref(0)
const isCoarsePointer =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches
const DRAG_THRESHOLD = isCoarsePointer ? 18 : 10
const LONG_PRESS_DELAY_MS = isCoarsePointer ? 650 : 500

const isInteractiveDragTarget = (event) => {
  const target = event?.target
  return (
    typeof Element !== 'undefined' &&
    target instanceof Element &&
    Boolean(
      target.closest(
        'button, a, input, textarea, select, label, [data-no-drag-sort], .item-checkbox, .item-actions'
      )
    )
  )
}

const startLongPressTimer = (index) => {
  longPressTimer.value = setTimeout(() => {
    isDragSortMode.value = true
    dragSortIndex.value = index
    hasTriggeredDrag.value = true
    document.body.style.cursor = 'grabbing'
  }, LONG_PRESS_DELAY_MS)
}

const clearLongPressTimer = () => {
  if (longPressTimer.value) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
}

const handleDragSortMouseDown = (index, event) => {
  if (event?.type === 'touchstart' && isCoarsePointer) {
    return
  }

  if (isInteractiveDragTarget(event)) {
    return
  }

  hasTriggeredDrag.value = false
  startY.value =
    event.clientY || (event.touches && event.touches[0].clientY) || 0
  startX.value =
    event.clientX || (event.touches && event.touches[0].clientX) || 0
  startLongPressTimer(index)
}

const getIndexFromEvent = (clientY) => {
  if (!downloadsListRef.value) return -1
  const items = downloadsListRef.value.querySelectorAll('.download-item')
  for (let i = 0; i < items.length; i++) {
    const rect = items[i].getBoundingClientRect()
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return i
    }
  }
  return -1
}

const handleContainerMouseMove = (event) => {
  const deltaY = Math.abs(event.clientY - startY.value)
  const deltaX = Math.abs(event.clientX - startX.value)

  if (!isDragSortMode.value && deltaY > DRAG_THRESHOLD && deltaY > deltaX) {
    clearLongPressTimer()
    return
  }

  if (!isDragSortMode.value || dragSortIndex.value === null) return

  event.preventDefault()
  event.stopPropagation()

  clearLongPressTimer()
  const index = getIndexFromEvent(event.clientY)
  if (index >= 0 && dragSortIndex.value !== index) {
    overSortIndex.value = index
    const reversedDownloads = [...downloads.value].reverse()
    const draggedItem = reversedDownloads[dragSortIndex.value]
    reversedDownloads.splice(dragSortIndex.value, 1)
    reversedDownloads.splice(index, 0, draggedItem)
    downloads.value = reversedDownloads.reverse()
    dragSortIndex.value = index
  }
}

const handleContainerTouchMove = (event) => {
  const touch = event.touches[0]
  const deltaY = Math.abs(touch.clientY - startY.value)
  const deltaX = Math.abs(touch.clientX - startX.value)

  if (!isDragSortMode.value && deltaY > DRAG_THRESHOLD && deltaY > deltaX) {
    clearLongPressTimer()
    return
  }

  if (!isDragSortMode.value || dragSortIndex.value === null) return

  event.preventDefault()
  event.stopPropagation()

  clearLongPressTimer()
  const index = getIndexFromEvent(touch.clientY)
  if (index >= 0 && dragSortIndex.value !== index) {
    overSortIndex.value = index
    const reversedDownloads = [...downloads.value].reverse()
    const draggedItem = reversedDownloads[dragSortIndex.value]
    reversedDownloads.splice(dragSortIndex.value, 1)
    reversedDownloads.splice(index, 0, draggedItem)
    downloads.value = reversedDownloads.reverse()
    dragSortIndex.value = index
  }
}

const handleContainerMouseUp = () => {
  clearLongPressTimer()
  if (isDragSortMode.value) {
    isDragSortMode.value = false
    dragSortIndex.value = null
    overSortIndex.value = null
    document.body.style.cursor = ''
  }
}

const downloads = ref([])
const displayDownloads = computed(() => [...downloads.value].reverse())
const editingTaskId = ref(null)
const editTitle = ref('')
const showEditTitleModal = ref(false)
const scrollContainer = ref(null)
const isDragging = ref(false)
const scrollTop = ref(0)
const ACTIVE_DOWNLOAD_STATUSES = new Set(['waiting', 'downloading'])
const ACTIVE_DOWNLOAD_POLL_MS = 2000
const ACTIVE_NORMALIZATION_POLL_MS = 4000
const IDLE_DOWNLOAD_POLL_MS = 20000
let pollingTimer = null
let lastDownloadSnapshot = ''
let allowDownloadPolling = true

const stopDownloadPolling = () => {
  if (pollingTimer) {
    clearTimeout(pollingTimer)
    pollingTimer = null
  }
}

const createDownloadSnapshot = (tasks) => {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return ''
  }

  return tasks
    .map((task) =>
      [
        task.id,
        task.status,
        Number(task.progress || 0).toFixed(1),
        task.title || '',
        task.downloadUrl || '',
        task.normalizeStatus || '',
      ].join(':')
    )
    .join('|')
}

const applyDownloadList = (tasks) => {
  const nextDownloads = Array.isArray(tasks) ? tasks : []
  const nextSnapshot = createDownloadSnapshot(nextDownloads)

  if (nextSnapshot === lastDownloadSnapshot) {
    return false
  }

  lastDownloadSnapshot = nextSnapshot
  downloads.value = nextDownloads
  writeScopedStorageItem(DOWNLOADS_STORAGE_KEY, nextDownloads)
  return true
}

const hasActiveDownloadTask = (task) =>
  ACTIVE_DOWNLOAD_STATUSES.has(task?.status)

const hasActiveNormalizationTask = (task) =>
  isPlaybackNormalizationActive(task?.normalizeStatus)

const getDownloadPollingDelay = () => {
  if (downloads.value.some(hasActiveDownloadTask)) {
    return ACTIVE_DOWNLOAD_POLL_MS
  }

  if (downloads.value.some(hasActiveNormalizationTask)) {
    return ACTIVE_NORMALIZATION_POLL_MS
  }

  return IDLE_DOWNLOAD_POLL_MS
}

const startDownloadPolling = () => {
  stopDownloadPolling()

  if (!allowDownloadPolling) {
    return
  }

  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    return
  }

  pollingTimer = setTimeout(async () => {
    try {
      await fetchDownloadList()
    } finally {
      startDownloadPolling()
    }
  }, getDownloadPollingDelay())
}

const handleDownloadVisibilityChange = async () => {
  if (document.visibilityState === 'visible') {
    await fetchDownloadList()
    startDownloadPolling()
    return
  }

  stopDownloadPolling()
}

const hasCompletedTasks = computed(() => {
  return downloads.value.some(
    (task) => task.status === 'completed' || task.status === 'failed'
  )
})

const fetchDownloadList = async () => {
  try {
    const result = await downloadApi.getDownloadList()
    if (result.success) {
      applyDownloadList(result.data)
    }
  } catch {
  }
}

onMounted(() => {
  allowDownloadPolling = true
  void (async () => {
    await fetchDownloadList()
    startDownloadPolling()
  })()
  document.addEventListener('visibilitychange', handleDownloadVisibilityChange)
})

onUnmounted(() => {
  allowDownloadPolling = false
  stopDownloadPolling()
  document.removeEventListener(
    'visibilitychange',
    handleDownloadVisibilityChange
  )
})

const handleCancel = async (taskId) => {
  const result = await downloadApi.cancelDownload(taskId)
  if (result.success) {
    await fetchDownloadList()
  }
}

const handleRetry = async (task) => {
  const result = await downloadApi.addDownload({
    id: task.audioId,
    title: task.title,
    audioUrl: task.audioUrl,
    cover: task.cover,
    bvid: task.bvid,
  })

  if (result.success) {
    await downloadApi.cancelDownload(task.id)
    await fetchDownloadList()
  }
}

const handleRepairPlayback = async (task) => {
  const result = await downloadApi.repairDownload(task.id)
  if (!result.success) {
    showErrorToast(result.message, '修复播放文件失败')
    return
  }

  await fetchDownloadList()
  const normalizedStatus = result.data?.normalizeStatus
  const message =
    normalizedStatus === 'completed'
      ? '播放文件已重新生成'
      : normalizedStatus === 'processing'
        ? '已开始重新优化播放文件'
        : '已加入播放文件修复队列'

  toastInfo(message)
}

const showClearConfirm = ref(false)

const handleClearCompleted = () => {
  showClearConfirm.value = true
}

const confirmClearCompleted = async () => {
  const result = await downloadApi.clearDownloads()
  if (result.success) {
    await fetchDownloadList()
  }
  showClearConfirm.value = false
}

const cancelClearCompleted = () => {
  showClearConfirm.value = false
}

const handlePlayDownloaded = (task) => {
  if (!task.downloadUrl) {
    toastWarning('下载文件地址不存在')
    return
  }

  audioStore.setPlaylist(
    downloads.value
      .filter((item) => item.status === 'completed' && item.downloadUrl)
      .map((item) => toDownloadedTrack(item))
  )
  audioStore.playAudio(toDownloadedTrack(task))
}

const handleEditTitle = (task) => {
  editingTaskId.value = task.id
  editTitle.value = task.title
  showEditTitleModal.value = true
}

const handleSaveTitle = async () => {
  if (!editTitle.value.trim()) {
    toastWarning('标题不能为空')
    return
  }

  const task = downloads.value.find((item) => item.id === editingTaskId.value)
  if (!task) {
    handleCancelEdit()
    showErrorToast('下载任务不存在或已被删除', '标题更新失败')
    return
  }

  const result = await downloadApi.updateDownloadTitle(
    task.id,
    editTitle.value.trim()
  )
  if (result.success) {
    await fetchDownloadList()
    handleCancelEdit()
    toastSuccess('标题已更新')
  } else {
    showErrorToast(result.message, '标题更新失败')
  }
}

const handleCancelEdit = () => {
  showEditTitleModal.value = false
  editingTaskId.value = null
  editTitle.value = ''
}

const handleDelete = async (taskId) => {
  if (!confirm('确定要删除这个下载文件吗？')) {
    return
  }

  const result = await downloadApi.deleteDownload(taskId)
  if (result.success) {
    await fetchDownloadList()
    toastSuccess('下载任务已删除')
  } else {
    showErrorToast(result.message, '删除失败')
  }
}

const isFavorite = (task) => {
  return audioStore.favoriteIdSet.has(getDownloadedTrackId(task))
}

const toggleFavorite = (task) => {
  toggleTrackFavorite(toDownloadedTrack(task))
}

const getDownloadedTrackId = (task) =>
  task.audioId ? `downloaded_${task.audioId}` : task.id

const toDownloadedTrack = (task) => ({
  id: getDownloadedTrackId(task),
  audioId: task.audioId,
  downloadTaskId: task.id,
  title: task.title,
  artist: '已下载',
  cover: task.cover,
  filename: task.filename,
  audioUrl: normalizeDownloadUrl(task.downloadUrl, task.filename),
  isDownloaded: true,
  downloadUrl: normalizeDownloadUrl(task.downloadUrl, task.filename),
  bvid: task.bvid,
  cid: task.cid,
  normalizeStatus: task.normalizeStatus,
  normalizeError: task.normalizeError,
})

const getMenuItems = (task) => [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  {
    key: 'copy',
    label: '复制链接',
    icon: 'mdi:content-copy',
    hidden: !task.bvid,
  },
  {
    key: 'repair',
    label: getPlaybackRepairActionLabel(task.normalizeStatus),
    icon: 'mdi:refresh',
  },
  { key: 'rename', label: '重命名', icon: 'mdi:pencil' },
  { key: 'divider-delete', divider: true },
  { key: 'delete', label: '删除', icon: 'mdi:trash-can', danger: true },
]

const handleMenuSelect = async (task, action) => {
  switch (action) {
    case 'next':
      addToQueueNext(toDownloadedTrack(task))
      break
    case 'queue':
      addToQueue(toDownloadedTrack(task))
      break
    case 'playlist':
      openAddToPlaylistModal(toDownloadedTrack(task))
      break
    case 'copy':
      await copyLink(toDownloadedTrack(task))
      break
    case 'repair':
      await handleRepairPlayback(task)
      break
    case 'rename':
      handleEditTitle(task)
      break
    case 'delete':
      await handleDelete(task.id)
      break
    default:
      break
  }
}

const getStatusText = (status) => {
  switch (status) {
    case 'waiting':
      return '等待下载'
    case 'downloading':
      return '下载中'
    case 'completed':
      return '已完成'
    case 'failed':
      return '失败'
    case 'cancelled':
      return '已取消'
    default:
      return '未知'
  }
}

const getPlaybackStatusLabel = (task) =>
  getPlaybackNormalizationLabel(task?.normalizeStatus)

const getPlaybackStatusTone = (task) =>
  getPlaybackNormalizationTone(task?.normalizeStatus)

const getPlaybackStatusTitle = (task) =>
  task?.normalizeError || getPlaybackStatusLabel(task)

const startDrag = (e) => {
  isDragging.value = true
  startY.value = e.clientY || e.touches?.[0]?.clientY
  scrollTop.value = scrollContainer.value.scrollTop
}

const onDrag = (e) => {
  if (!isDragging.value) return
  const currentY = e.clientY || e.touches?.[0]?.clientY
  const delta = startY.value - currentY
  scrollContainer.value.scrollTop = scrollTop.value + delta
}

const endDrag = () => {
  isDragging.value = false
}
</script>

<style lang="less" scoped>
.download-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  max-height: 100%;
  overflow: hidden;
}

.list-header {
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;

  .header-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }

  .spacer {
    flex: 1;
  }

  .btn {
    padding: 6px 16px;
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    transition: all 0.2s;
    white-space: nowrap;

    &:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.15);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    &.active {
      background: var(--primary);
      border-color: var(--primary);
      color: white;
    }
  }

  .batch-actions {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-shrink: 0;
  }
}

.sort-dragging {
  opacity: 0.5;
  transform: scale(1.02);
  z-index: 100;
  cursor: grabbing !important;
  pointer-events: none;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
}

.sort-over {
  border-top: 2px solid var(--primary) !important;
}

.download-item.sort-dragging .item-checkbox,
.download-item.sort-over .item-checkbox {
  pointer-events: none;
}

.spacer {
  flex: 1;
}

.list-content {
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  touch-action: pan-y;
  /* 隐藏滚动条但保留滚动功能 */
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.list-content::-webkit-scrollbar {
  display: none;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  color: var(--text-secondary);

  p {
    margin: 4px 0;
  }

  .hint {
    font-size: 13px;
    opacity: 0.7;
  }
}

.table-header {
  display: flex;
  padding: 4px 0;
  border-bottom: 1px solid var(--border-color);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 8px;

  .table-header-title {
    flex: 2;
    min-width: 0;
  }

  .table-header-status {
    flex: 1;
    text-align: center;
  }

  .table-header-actions {
    width: 100px;
    text-align: center;
  }
}

.download-items {
  min-height: 100%;
  touch-action: pan-y;

  .download-item {
    display: flex;
    align-items: center;
    border-radius: 8px;
    margin-bottom: 4px;
    cursor: pointer;
    transition: all 0.2s;
    position: relative;
    flex-wrap: wrap;
    contain: layout style paint;
    content-visibility: auto;
    contain-intrinsic-size: 56px;

    &:hover {
      background-color: var(--bg-hover);
    }

    &.selected {
      background: rgba(14, 165, 233, 0.15);
      border-left: 3px solid var(--primary);
    }

    &.active {
      background: rgba(14, 165, 233, 0.15);
      border-left: 3px solid var(--primary);
    }
  }

  .item-checkbox {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--primary);
    cursor: pointer;
    transition: transform 0.2s;

    &:hover {
      transform: scale(1.1);
    }
  }

  .item-info {
    flex: 2;
    min-width: 0;

    .item-title {
      font-size: 13px;
      color: var(--text-primary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .item-status {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;

    .status-badge {
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 500;
      margin-left: 4px;

      &.waiting {
        background: var(--bg-secondary);
        color: var(--text-secondary);
      }

      &.downloading {
        background: #e3f2fd;
        color: #1976d2;
      }

      &.completed {
        background: #e8f5e9;
        color: #388e3c;
      }

      &.failed {
        background: #ffebee;
        color: #d32f2f;
      }

      &.cancelled {
        background: var(--bg-secondary);
        color: var(--text-secondary);
      }
    }

    .progress-text {
      font-size: 12px;
      color: var(--text-secondary);
    }

    .playback-status {
      max-width: 110px;
      font-size: 11px;
      line-height: 1.25;
      text-align: center;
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
  }

  .item-actions {
    width: 100px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 4px;

    .action-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: none;
      background: transparent;
      color: var(--text-secondary);
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s;

      &.heart-btn.active {
        color: #ff4757;
      }

      &.cancel:hover {
        color: #ff4757;
      }

      &.retry:hover {
        color: var(--primary-color);
      }

      &.delete:hover {
        color: #ff4757;
      }
    }

    .more-menu {
      position: relative;
    }
  }

  .progress-bar {
    width: 100%;
    height: 2px;
    background: var(--bg-secondary);
    overflow: hidden;
    border-radius: 1px;
    margin-top: 8px;

    .progress {
      height: 100%;
      background: var(--primary-color);
      transition: width 0.3s ease;
      border-radius: 1px;
    }
  }
}

.more-dropdown {
  min-width: 160px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  padding: 4px;

  .menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 8px 12px;
    border: none;
    background: transparent;
    color: var(--text-primary);
    border-radius: 4px;
    cursor: pointer;
    text-align: left;
    font-size: 13px;
    transition: background-color 0.2s;

    &:hover {
      background: var(--bg-hover);
    }

    &.delete {
      color: #ff4757;

      &:hover {
        background: rgba(255, 71, 87, 0.1);
      }
    }
  }

  .menu-divider {
    height: 1px;
    background: var(--border-color);
    margin: 4px 0;
  }
}

.confirm-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.confirm-modal {
  background: var(--bg-primary);
  border-radius: 12px;
  padding: 24px;
  min-width: 320px;
  max-width: 90%;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);

  .confirm-modal-title {
    font-size: 18px;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 12px;
  }

  .confirm-modal-content {
    font-size: 14px;
    color: var(--text-secondary);
    margin-bottom: 24px;
    line-height: 1.6;
    text-align: center;
  }

  .confirm-modal-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;

    .confirm-btn {
      padding: 10px 20px;
      border-radius: 6px;
      border: none;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.2s;

      &.cancel {
        background: var(--bg-secondary);
        color: var(--text-primary);

        &:hover {
          background: var(--bg-hover);
        }
      }

      &.confirm {
        background: #ff4757;
        color: white;

        &:hover {
          opacity: 0.9;
        }
      }
    }
  }
}

.add-to-playlist-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.add-to-playlist-modal {
  background: rgba(30, 41, 59, 0.95);
  backdrop-filter: blur(20px);
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  width: 400px;
  max-width: 90vw;
  animation: scaleIn 0.3s ease;
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(135deg, var(--primary), #2682f3);
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: white;
}

.close-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.3);
    transform: rotate(90deg);
  }
}

.modal-body {
  padding: 20px;
  max-height: 400px;
  overflow-y: auto;
}

.modal-body::-webkit-scrollbar {
  display: none;
}

.modal-body {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.playlist-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 1px solid rgba(255, 255, 255, 0.05);
  margin-bottom: 8px;

  &:hover {
    background: rgba(14, 165, 233, 0.1);
    border-color: rgba(14, 165, 233, 0.3);
  }
}

.playlist-icon {
  color: var(--primary);
}

.playlist-info {
  flex: 1;
  min-width: 0;
}

.playlist-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.playlist-count {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.empty-playlists {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-muted);
}

.search-highlight {
  color: var(--primary-color);
  background: rgba(255, 107, 107, 0.1);
  padding: 0 2px;
  border-radius: 2px;
}
</style>
