<template>
  <div class="playlist-manager">
    <div class="playlist-header">
      <button class="create-btn"
              @click="showCreateModal = true">
        新建歌单
      </button>
    </div>

    <div class="playlist-content"
         ref="playlistScrollContainer"
         @mousedown="startDragPlaylist"
         @mousemove="onDragPlaylist"
         @mouseup="endDragPlaylist"
         @mouseleave="endDragPlaylist"
         @touchstart="startDragPlaylist"
         @touchmove="onDragPlaylist"
         @touchend="endDragPlaylist">
      <div v-if="playlists.length === 0"
           class="empty-state">
        <Icon icon="mdi:playlist-music"
              width="64"
              height="64"
              class="empty-icon" />
        <p>暂无歌单</p>
        <p class="hint">点击上方"新建歌单"创建你的第一个歌单</p>
      </div>

      <div v-else
           class="playlist-list">
        <TransitionGroup name="playlist"
                         tag="div"
                         class="playlist-list-inner">
          <div v-for="(playlist, index) in playlists"
               :key="playlist.id || playlist._id"
               class="playlist-item"
               :class="{ 'dragging': draggingId === (playlist.id || playlist._id) }"
               :style="getDragStyle(playlist.id || playlist._id, index)"
               @click="openPlaylist(playlist)">
            <div class="drag-handle"
                 @mousedown="handleMouseDown($event, index, playlist.id || playlist._id)"
                 @touchstart="handleTouchStart($event, index, playlist.id || playlist._id)"
                 @click.stop
                 title="拖拽排序">
              <Icon icon="mdi:drag-vertical"
                    width="20"
                    height="20" />
            </div>
            <div class="playlist-cover">
              <img v-if="playlist.cover || (playlist.tracks && playlist.tracks.length > 0)"
                   :src="getProxyUrl(playlist.cover || (playlist.tracks[0] && playlist.tracks[0].cover))"
                   :alt="playlist.name"
                   class="cover-image"
                   loading="lazy"
                   referrerpolicy="no-referrer" />
              <Icon v-else
                    icon="mdi:music-note"
                    width="24"
                    height="24" />
            </div>
            <div class="playlist-info">
              <h4 class="playlist-name">{{ playlist.name }}</h4>
              <p class="playlist-count">{{ playlist.tracks.length }} 首</p>
            </div>
            <div class="playlist-actions">
              <button class="action-btn"
                      @click.stop="editPlaylist(playlist)"
                      title="编辑">
                <Icon icon="mdi:pencil"
                      width="18"
                      height="18" />
              </button>
              <button class="action-btn delete"
                      @click.stop="deletePlaylist(playlist.id || playlist._id)"
                      title="删除">
                <Icon icon="mdi:delete"
                      width="18"
                      height="18" />
              </button>
            </div>
          </div>
        </TransitionGroup>
      </div>
    </div>

    <div v-if="currentPlaylist"
          class="playlist-detail"
          ref="detailScrollContainer">
      <div class="detail-header">
        <button class="back-btn"
                @click="currentPlaylist = null">
          <Icon icon="mdi:arrow-left"
                width="20"
                height="20" />
          返回
        </button>
        <div class="detail-cover">
          <img v-if="currentPlaylist.cover || (currentPlaylist.tracks && currentPlaylist.tracks.length > 0)"
               :src="getProxyUrl(currentPlaylist.cover || (currentPlaylist.tracks[0] && currentPlaylist.tracks[0].cover))"
               :alt="currentPlaylist.name"
               class="detail-cover-image"
               loading="lazy"
               referrerpolicy="no-referrer" />
          <Icon v-else
                icon="mdi:music-note"
                width="64"
                height="64" />
        </div>
        <div class="detail-info">
          <h3>{{ currentPlaylist.name }}</h3>
          <p>{{ currentPlaylist.tracks.length }} 首歌曲</p>
        </div>
      </div>

      <div class="detail-actions">
        <button class="detail-action-btn"
                @click="playAll">
          播放全部
        </button>
        <button class="detail-action-btn"
                @click="toggleSelectMode"
                v-if="currentPlaylist.tracks.length > 0">
          {{ isSelectMode ? '取消选择' : '批量选择' }}
        </button>
      </div>

      <transition name="fade">
        <div v-if="isSelectMode"
             class="batch-actions">
          <button class="btn btn-outline"
                  @click="toggleSelectAll">
            {{ isAllSelected ? '取消全选' : '全选' }}
          </button>
          <button class="btn btn-outline"
                  @click="showBatchRemoveConfirm = true"
                  :disabled="selectedIds.length === 0">
            删除
          </button>
          <button class="btn btn-outline"
                  @click="batchAddToPlaylist"
                  :disabled="selectedIds.length === 0">
            添加到歌单
          </button>
          <button class="btn btn-outline"
                  @click="batchMoveToPlaylist"
                  :disabled="selectedIds.length === 0">
            移动到歌单
          </button>
        </div>
      </transition>

      <div v-if="currentPlaylist.tracks.length === 0"
           class="empty-state detail-empty-state">
        <p>歌单为空</p>
        <p class="hint">在搜索结果中点击"更多"按钮，选择"添加到歌单"</p>
      </div>

      <div v-else
           class="detail-track-section">
        <div class="list-header">
          <div class="header-checkbox"></div>
          <div class="header-song">歌曲</div>
          <div class="header-artist">作者</div>
          <div class="header-actions">操作</div>
        </div>
        <div class="track-list"
             ref="trackListRef"
             @mousemove="handleContainerMouseMove"
             @mouseup="handleContainerMouseUp"
             @mouseleave="handleContainerMouseUp"
             @touchmove="handleContainerTouchMove"
             @touchend="handleContainerMouseUp">
          <div v-for="(track, index) in currentPlaylist.tracks"
               :key="track.id"
               class="track-item"
               :class="{ 'selected': selectedIds.includes(track.id), 'active': audioStore.currentAudio?.id === track.id, 'sort-dragging': dragSortIndex === index, 'sort-over': overSortIndex === index && dragSortIndex !== null }"
               @mousedown="handleDragSortMouseDown(index, $event)"
               @touchstart="handleDragSortMouseDown(index, $event)"
               @click="isSelectMode ? toggleSelect(track.id) : !hasTriggeredDrag && playTrack(track)">
            <div v-if="isSelectMode"
                 class="item-checkbox"
                 @click.stop="toggleSelect(track.id)">
              <Icon :icon="selectedIds.includes(track.id) ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'"
                    width="20"
                    height="20" />
            </div>
            <div class="track-info">
              <HighlightedText class="track-title"
                               :title="track.title"
                               :text="track.title" />
            </div>
            <div class="track-artist-cell">
              <div class="track-artist"
                   :title="track.artist">{{ track.artist }}</div>
            </div>
            <div class="track-actions">
              <button class="action-btn favorite-btn"
                      :class="{ 'active': isFavorite(track.id) }"
                      @click.stop="toggleFavorite(track)"
                      :title="isFavorite(track.id) ? '取消收藏' : '收藏'">
                <Icon :icon="isFavorite(track.id) ? 'mdi:heart' : 'mdi:heart-outline'"
                      width="16"
                      height="16" />
              </button>
              <TrackActionMenu :items="playlistTrackMenuItems"
                               @select="(action) => handleTrackMenuSelect(track, action)" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showCreateModal"
         class="modal-overlay"
         @click="showCreateModal = false">
      <div class="modal"
           @click.stop>
        <h3>新建歌单</h3>
        <input v-model="newPlaylistName"
               class="input"
               placeholder="输入歌单名称"
               @keyup.enter="createPlaylist" />
        <div class="modal-actions">
          <button class="btn cancel"
                  @click="showCreateModal = false">
            取消
          </button>
          <button class="btn confirm"
                  @click="createPlaylist">
            创建
          </button>
        </div>
      </div>
    </div>

    <TitleEditModal :visible="showEditModal"
                    v-model="editPlaylistName"
                    title="编辑歌单"
                    placeholder="输入歌单名称"
                    @update:visible="(value) => !value && cancelEditPlaylist()"
                    @confirm="saveEditPlaylist" />

    <TitleEditModal :visible="showEditTrackTitleModal"
                    v-model="editTrackTitle"
                    title="修改歌曲标题"
                    placeholder="输入新的歌曲标题"
                    @update:visible="(value) => !value && cancelEditTrackTitle()"
                    @confirm="saveTrackTitle" />

    <Teleport to="body">
      <div v-if="showMoveToPlaylistModal"
           class="modal-overlay"
           @click="showMoveToPlaylistModal = false">
        <div class="modal playlist-select-modal"
             @click.stop>
          <h3>选择目标歌单</h3>
          <div class="playlist-select-list">
            <div v-for="playlist in playlists.filter(p => p.id !== currentPlaylist?.id)"
                 :key="playlist.id"
                 class="playlist-select-item"
                 @click="moveToPlaylist(playlist.id)">
              <div class="playlist-select-name">{{ playlist.name }}</div>
              <div class="playlist-select-count">{{ playlist.tracks.length }} 首</div>
            </div>
            <div v-if="playlists.filter(p => p.id !== currentPlaylist?.id).length === 0"
                 class="empty-state">
              <p>暂无其他歌单</p>
              <p class="hint">请先创建新歌单</p>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn cancel"
                    @click="showMoveToPlaylistModal = false">
              取消
            </button>
          </div>
        </div>
      </div>

      <div v-if="showBatchRemoveConfirm"
           class="modal-overlay"
           @click="cancelBatchRemove">
        <div class="modal"
             @click.stop>
          <h3>确认删除</h3>
          <div class="confirm-modal-content">确定要从歌单中移除选中的 {{ selectedIds.length }} 首歌曲吗？</div>
          <div class="modal-actions">
            <button class="btn cancel"
                    @click="cancelBatchRemove">
              取消
            </button>
            <button class="btn confirm"
                    @click="confirmBatchRemove">
              确定删除
            </button>
          </div>
        </div>
      </div>

      <div v-if="showAddToPlaylistMenu"
           class="add-to-playlist-overlay"
           @click="closeAddToPlaylistMenu">
        <div class="add-to-playlist-modal"
             @click.stop>
          <div class="modal-header">
            <h4>{{ selectedTracksForPlaylist.length > 1 ? '添加 ' + selectedTracksForPlaylist.length + ' 首到歌单' : '添加到歌单' }}</h4>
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
                   @click="handleAddToPlaylist(playlist.id)">
                <div class="playlist-info">
                  <div class="playlist-name">{{ playlist.name }}</div>
                  <div class="playlist-count">{{ playlist.tracks.length }} 首</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, inject, computed, watch, onUnmounted, Teleport } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue'
import userDataApi from '../api/userData'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import TitleEditModal from './TitleEditModal.vue'
import { getProxyUrl } from '../utils/media'
import { useTrackActions } from '../composables/useTrackActions'
import { toastSuccess, toastWarning, toastInfo } from '../utils/toast'
import { showErrorToast } from '../utils/error'
import { hasSameTrack } from '../utils/trackIdentity'
import {
  createPlaylistRecord,
  getSyncState,
  markItemDeleted,
  PLAYLISTS_STORAGE_KEY,
  touchPlaylist,
  writeScopedStorageItem,
} from '../utils/syncData'
import { hasStoredUserInfo } from '../utils/userInfoStorage'

const audioStore = useAudioStore()
const playlists = inject('playlists')
const setPlaylistDetailVisible = inject('setPlaylistDetailVisible', () => {})
const syncDataFromCloud = inject('syncDataFromCloud', async () => null)
const {
  addToQueue,
  addToQueueNext,
  toggleFavorite: toggleTrackFavorite,
  copyLink,
} = useTrackActions()

const trackListRef = ref(null)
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
        'button, a, input, textarea, select, label, [data-no-drag-sort], .item-checkbox, .track-actions'
      )
    )
  )
}

const isSelectMode = ref(false)
const selectedIds = ref([])

const isAllSelected = computed(() => {
  return (
    currentPlaylist.value &&
    currentPlaylist.value.tracks.length > 0 &&
    selectedIds.value.length === currentPlaylist.value.tracks.length
  )
})

const toggleSelectMode = () => {
  isSelectMode.value = !isSelectMode.value
  if (!isSelectMode.value) {
    selectedIds.value = []
  }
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
    selectedIds.value = currentPlaylist.value.tracks.map((t) => t.id)
  }
}

const cancelBatchRemove = () => {
  showBatchRemoveConfirm.value = false
}

const confirmBatchRemove = async () => {
  if (selectedIds.value.length === 0) return

  const count = selectedIds.value.length
  replacePlaylist(
    touchPlaylist(currentPlaylist.value, {
      tracks: currentPlaylist.value.tracks.filter(
        (t) => !selectedIds.value.includes(t.id)
      ),
    })
  )
  await savePlaylists({ mergeWithCloud: false })
  selectedIds.value = []
  showBatchRemoveConfirm.value = false
  toastSuccess(`已移除 ${count} 首歌曲`)
}

const closeAddToPlaylistMenu = () => {
  showAddToPlaylistMenu.value = false
  selectedTracksForPlaylist.value = []
}

const handleAddToPlaylist = async (playlistId) => {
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

    replacePlaylist(touchPlaylist(playlist))
    await savePlaylists()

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

  const tracks = currentPlaylist.value.tracks.filter((t) =>
    selectedIds.value.includes(t.id)
  )
  selectedTracksForPlaylist.value = tracks
  showAddToPlaylistMenu.value = true
}

const batchMoveToPlaylist = () => {
  if (selectedIds.value.length === 0) return

  const tracks = currentPlaylist.value.tracks.filter((t) =>
    selectedIds.value.includes(t.id)
  )
  showMoveToPlaylistModal.value = true
  tracksToMove.value = tracks
}

const moveToPlaylist = async (targetPlaylistId) => {
  if (tracksToMove.value.length === 0) return

  const selectedTrackCount = tracksToMove.value.length
  const targetPlaylist = playlists.value.find((p) => p.id === targetPlaylistId)
  if (!targetPlaylist) return

  let movedCount = 0
  let skippedCount = 0
  const successfullyMovedIds = []

  tracksToMove.value.forEach((track) => {
    const trackExists = hasSameTrack(targetPlaylist.tracks, track)
    if (trackExists) {
      skippedCount++
      return
    }

    targetPlaylist.tracks.push(track)
    movedCount++
    successfullyMovedIds.push(String(track.id))

    if (!targetPlaylist.cover && track.cover) {
      targetPlaylist.cover = track.cover
    }
  })

  if (movedCount === 0) {
    showMoveToPlaylistModal.value = false
    tracksToMove.value = []
    toastInfo(
      selectedTrackCount > 1
        ? '选中的歌曲都已在目标歌单中'
        : '这首歌已在目标歌单中'
    )
    return
  }

  replacePlaylist(touchPlaylist(targetPlaylist))
  replacePlaylist(
    touchPlaylist(currentPlaylist.value, {
      tracks: currentPlaylist.value.tracks.filter(
        (t) => !successfullyMovedIds.includes(String(t.id))
      ),
    })
  )
  await savePlaylists()

  showMoveToPlaylistModal.value = false
  tracksToMove.value = []
  selectedIds.value = []
  isSelectMode.value = false

  if (skippedCount > 0) {
    toastSuccess(`已移动 ${movedCount} 首，${skippedCount} 首已存在`)
  } else {
    toastSuccess(`已移动 ${movedCount} 首歌曲`)
  }
}

const startLongPressTimer = (index) => {
  longPressTimer.value = setTimeout(() => {
    isDragSortMode.value = true
    dragSortIndex.value = index
    hasTriggeredDrag.value = true
  }, LONG_PRESS_DELAY_MS)
}

const clearLongPressTimer = () => {
  if (longPressTimer.value) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
}

const handleDragSortMouseDown = (index, event) => {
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
  if (!trackListRef.value) return -1
  const items = trackListRef.value.querySelectorAll('.track-item')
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

  if (
    !isDragSortMode.value ||
    dragSortIndex.value === null ||
    !currentPlaylist.value
  )
    return

  event.preventDefault()
  event.stopPropagation()

  clearLongPressTimer()
  const index = getIndexFromEvent(event.clientY)
  if (index >= 0 && dragSortIndex.value !== index) {
    overSortIndex.value = index
    const tracks = currentPlaylist.value.tracks
    const draggedItem = tracks[dragSortIndex.value]
    tracks.splice(dragSortIndex.value, 1)
    tracks.splice(index, 0, draggedItem)
    dragSortIndex.value = index
  }
}

const handleContainerTouchMove = (event) => {
  const touch = event.touches[0]
  if (!touch) {
    return
  }

  const deltaY = Math.abs(touch.clientY - startY.value)
  const deltaX = Math.abs(touch.clientX - startX.value)

  if (!isDragSortMode.value && deltaY > DRAG_THRESHOLD && deltaY > deltaX) {
    clearLongPressTimer()
    return
  }

  if (
    !isDragSortMode.value ||
    dragSortIndex.value === null ||
    !currentPlaylist.value
  )
    return

  event.preventDefault()
  event.stopPropagation()

  clearLongPressTimer()
  const index = getIndexFromEvent(touch.clientY)
  if (index >= 0 && dragSortIndex.value !== index) {
    overSortIndex.value = index
    const tracks = currentPlaylist.value.tracks
    const draggedItem = tracks[dragSortIndex.value]
    tracks.splice(dragSortIndex.value, 1)
    tracks.splice(index, 0, draggedItem)
    dragSortIndex.value = index
  }
}

const handleContainerMouseUp = () => {
  clearLongPressTimer()
  if (isDragSortMode.value) {
    isDragSortMode.value = false
    dragSortIndex.value = null
    overSortIndex.value = null
  }
}

const showCreateModal = ref(false)
const newPlaylistName = ref('')
const currentPlaylist = ref(null)
const showEditModal = ref(false)
const editPlaylistName = ref('')
const showEditTrackTitleModal = ref(false)
const editTrackTitle = ref('')
const editingTrackId = ref(null)
const showMoveToPlaylistModal = ref(false)
const tracksToMove = ref([])
const showBatchRemoveConfirm = ref(false)
const showAddToPlaylistMenu = ref(false)
const selectedTracksForPlaylist = ref([])

const playlistScrollContainer = ref(null)

const detailScrollContainer = ref(null)
const isDraggingPlaylist = ref(false)
const startYPlaylist = ref(0)
const scrollTopPlaylist = ref(0)
const editingPlaylistId = ref(null)
const playlistTrackMenuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'copy', label: '复制链接', icon: 'mdi:link-variant' },
  { key: 'rename', label: '修改标题', icon: 'mdi:pencil' },
  { key: 'divider-remove', divider: true },
  { key: 'remove', label: '从歌单移除', icon: 'mdi:close', danger: true },
]

// 拖拽排序相关
const draggingId = ref(null)
const dragStartY = ref(0)
const dragStartIndex = ref(-1)
const isDragging = ref(false)
const dragOffsetY = ref(0)
const currentDragIndex = ref(-1)
const itemHeight = 60 // 歌单项的高度（包括margin）

// 获取拖拽样式
const getDragStyle = (id, index) => {
  if (draggingId.value === id && isDragging.value) {
    return {
      transform: `translateY(${dragOffsetY.value}px) scale(1.05)`,
      zIndex: 1000,
      boxShadow:
        '0 16px 50px rgba(14, 165, 233, 0.4), 0 8px 20px rgba(0, 0, 0, 0.3)',
      opacity: '0.95',
    }
  }
  return {}
}

const handleMouseDown = (e, index, id) => {
  e.preventDefault()
  e.stopPropagation()

  dragStartIndex.value = index
  currentDragIndex.value = index
  dragStartY.value = e.clientY
  isDragging.value = true
  draggingId.value = id
  dragOffsetY.value = 0

  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
}

const handleTouchStart = (e, index, id) => {
  e.stopPropagation()

  dragStartIndex.value = index
  currentDragIndex.value = index
  dragStartY.value = e.touches[0].clientY
  isDragging.value = true
  draggingId.value = id
  dragOffsetY.value = 0

  document.addEventListener('touchmove', handleTouchMove, { passive: false })
  document.addEventListener('touchend', handleTouchEnd)
}

const handleMouseMove = (e) => {
  if (!isDragging.value) return

  const currentY = e.clientY
  const offset = currentY - dragStartY.value
  dragOffsetY.value = offset

  // 计算目标索引
  const newIndex = Math.round(dragStartIndex.value + offset / itemHeight)
  const clampedIndex = Math.max(
    0,
    Math.min(newIndex, playlists.value.length - 1)
  )

  // 实时交换位置
  if (clampedIndex !== currentDragIndex.value) {
    swapItems(currentDragIndex.value, clampedIndex)
    currentDragIndex.value = clampedIndex
  }
}

const handleTouchMove = (e) => {
  if (!isDragging.value) return
  e.preventDefault()

  const currentY = e.touches[0].clientY
  const offset = currentY - dragStartY.value
  dragOffsetY.value = offset

  const newIndex = Math.round(dragStartIndex.value + offset / itemHeight)
  const clampedIndex = Math.max(
    0,
    Math.min(newIndex, playlists.value.length - 1)
  )

  if (clampedIndex !== currentDragIndex.value) {
    swapItems(currentDragIndex.value, clampedIndex)
    currentDragIndex.value = clampedIndex
  }
}

const swapItems = (fromIndex, toIndex) => {
  if (fromIndex === toIndex) return

  const item = playlists.value[fromIndex]
  playlists.value.splice(fromIndex, 1)
  playlists.value.splice(toIndex, 0, item)
}

const handleMouseUp = () => {
  if (!isDragging.value) return

  finishDrag()
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)
}

const handleTouchEnd = () => {
  if (!isDragging.value) return

  finishDrag()
  document.removeEventListener('touchmove', handleTouchMove)
  document.removeEventListener('touchend', handleTouchEnd)
}

const finishDrag = () => {
  // 保存排序后的歌单
  if (dragStartIndex.value !== currentDragIndex.value) {
    savePlaylists()
  }

  isDragging.value = false
  draggingId.value = null
  currentDragIndex.value = -1
  dragStartIndex.value = -1
  dragOffsetY.value = 0
}

const startDragPlaylist = (e) => {
  isDraggingPlaylist.value = true
  startYPlaylist.value = e.type.includes('touch') ? e.touches[0].pageY : e.pageY
  scrollTopPlaylist.value = playlistScrollContainer.value.scrollTop
  playlistScrollContainer.value.style.cursor = 'grabbing'
  playlistScrollContainer.value.style.userSelect = 'none'
}

const onDragPlaylist = (e) => {
  if (!isDraggingPlaylist.value) return

  const y = e.type.includes('touch') ? e.touches[0].pageY : e.pageY
  const walk = startYPlaylist.value - y
  playlistScrollContainer.value.scrollTop = scrollTopPlaylist.value + walk
}

const endDragPlaylist = () => {
  isDraggingPlaylist.value = false
  if (playlistScrollContainer.value) {
    playlistScrollContainer.value.style.cursor = 'grab'
    playlistScrollContainer.value.style.userSelect = 'auto'
  }
}

const replacePlaylist = (nextPlaylist) => {
  playlists.value = playlists.value.map((playlist) =>
    playlist.id === nextPlaylist.id ? nextPlaylist : playlist
  )

  if (currentPlaylist.value?.id === nextPlaylist.id) {
    currentPlaylist.value = nextPlaylist
  }

  return nextPlaylist
}

const refreshCloudState = async () => {
  if (!hasStoredUserInfo()) {
    return
  }

  await syncDataFromCloud({ showError: false })
}

const savePlaylists = async (options = {}) => {
  const { mergeWithCloud = true } = options

  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)

  if (!hasStoredUserInfo()) {
    return
  }

  await userDataApi
    .updatePlaylists(playlists.value, { mergeWithCloud })
    .catch(() => undefined)
}

const createPlaylist = async () => {
  if (!newPlaylistName.value.trim()) {
    toastWarning('请输入歌单名称')
    return
  }

  await refreshCloudState()

  const playlist = createPlaylistRecord(newPlaylistName.value.trim())

  playlists.value.unshift(playlist)
  await savePlaylists({ mergeWithCloud: false })
  newPlaylistName.value = ''
  showCreateModal.value = false
  toastSuccess('歌单已创建')
}

const editPlaylist = (playlist) => {
  editingPlaylistId.value = playlist.id
  editPlaylistName.value = playlist.name
  showEditModal.value = true
}

const cancelEditPlaylist = () => {
  showEditModal.value = false
  editPlaylistName.value = ''
  editingPlaylistId.value = null
}

const saveEditPlaylist = async () => {
  if (!editPlaylistName.value.trim()) {
    toastWarning('请输入歌单名称')
    return
  }

  await refreshCloudState()

  const playlist = playlists.value.find((p) => p.id === editingPlaylistId.value)
  if (playlist) {
    replacePlaylist(
      touchPlaylist(playlist, { name: editPlaylistName.value.trim() })
    )
    await savePlaylists({ mergeWithCloud: false })
  }

  cancelEditPlaylist()
  toastSuccess('歌单已更新')
}

const deletePlaylist = async (playlistId) => {
  if (!confirm('确定要删除这个歌单吗？')) {
    return
  }

  await refreshCloudState()

  playlists.value = playlists.value.filter(
    (p) => (p.id || p._id) !== playlistId
  )
  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)
  markItemDeleted('playlists', playlistId)

  if (
    (currentPlaylist.value?.id || currentPlaylist.value?._id) === playlistId
  ) {
    currentPlaylist.value = null
  }

  if (!hasStoredUserInfo()) {
    toastSuccess('歌单已删除')
    return
  }

  try {
    const response = await userDataApi.removePlaylist(playlistId)
    if (response?.success && response.data) {
      playlists.value = getSyncState().playlists
      toastSuccess('歌单已删除')
      return
    }
    throw new Error(response?.message || '歌单删除同步失败')
  } catch (error) {
    playlists.value = getSyncState().playlists
    showErrorToast(error, '歌单删除同步失败，已保留本地更改')
    return
  }
}

const openPlaylist = (playlist) => {
  currentPlaylist.value = playlist
}

watch(
  currentPlaylist,
  (value) => {
    setPlaylistDetailVisible(!!value)
    if (!value) {
      isSelectMode.value = false
      selectedIds.value = []
    }
  },
  { immediate: true }
)

watch(
  playlists,
  (newPlaylists) => {
    if (currentPlaylist.value) {
      const playlistId = currentPlaylist.value.id || currentPlaylist.value._id
      const updatedPlaylist = newPlaylists.find(
        (p) => (p.id || p._id) === playlistId
      )
      if (updatedPlaylist) {
        currentPlaylist.value = updatedPlaylist
      }
    }
  },
  { deep: true }
)

onUnmounted(() => {
  setPlaylistDetailVisible(false)
})

const playTrack = (track) => {
  if (currentPlaylist.value?.tracks) {
    audioStore.setPlaylist(currentPlaylist.value.tracks)
  }
  audioStore.playAudio(track)
}

const playAll = () => {
  if (currentPlaylist.value.tracks.length > 0) {
    audioStore.setPlaylist(currentPlaylist.value.tracks)
  audioStore.playAudio(currentPlaylist.value.tracks[0])
  }
}

const syncTrackTitleAcrossPlaybackState = (trackId, title) => {
  const normalizedTrackId = String(trackId)

  if (String(audioStore.currentAudio?.id || '') === normalizedTrackId) {
    audioStore.currentAudio = {
      ...audioStore.currentAudio,
      title,
    }
  }

  audioStore.playContext = audioStore.playContext.map((item) =>
    String(item?.id || '') === normalizedTrackId ? { ...item, title } : item
  )
  audioStore.playQueue = audioStore.playQueue.map((item) =>
    String(item?.id || '') === normalizedTrackId ? { ...item, title } : item
  )

  if (String(audioStore.pendingPlayAudio?.id || '') === normalizedTrackId) {
    audioStore.pendingPlayAudio = {
      ...audioStore.pendingPlayAudio,
      title,
    }
  }
}

const openTrackTitleEditor = (track) => {
  editingTrackId.value = String(track.id)
  editTrackTitle.value = track.title || ''
  showEditTrackTitleModal.value = true
}

const cancelEditTrackTitle = () => {
  showEditTrackTitleModal.value = false
  editTrackTitle.value = ''
  editingTrackId.value = null
}

const saveTrackTitle = async () => {
  const nextTitle = editTrackTitle.value.trim()
  if (!nextTitle) {
    toastWarning('标题不能为空')
    return
  }

  if (!currentPlaylist.value || !editingTrackId.value) {
    cancelEditTrackTitle()
    return
  }

  try {
    await refreshCloudState()

    const playlistId = currentPlaylist.value.id || currentPlaylist.value._id
    const playlist = playlists.value.find(
      (item) => (item.id || item._id) === playlistId
    )

    if (!playlist) {
      throw new Error('歌单不存在或已被删除')
    }

    const targetTrack = playlist.tracks.find(
      (item) => String(item.id) === editingTrackId.value
    )

    if (!targetTrack) {
      throw new Error('歌曲不存在或已被移除')
    }

    if ((targetTrack.title || '').trim() === nextTitle) {
      cancelEditTrackTitle()
      return
    }

    const nextTracks = playlist.tracks.map((item) =>
      String(item.id) === editingTrackId.value
        ? { ...item, title: nextTitle }
        : item
    )
    const updatedPlaylist = touchPlaylist(playlist, { tracks: nextTracks })

    replacePlaylist(updatedPlaylist)
    syncTrackTitleAcrossPlaybackState(editingTrackId.value, nextTitle)
    await savePlaylists({ mergeWithCloud: false })
    cancelEditTrackTitle()
    toastSuccess('歌曲标题已更新')
  } catch (error) {
    showErrorToast(error, '标题更新失败')
  }
}

const removeTrack = async (trackId) => {
  if (!currentPlaylist.value) {
    return
  }

  const nextTracks = currentPlaylist.value.tracks.filter(
    (t) => t.id !== trackId
  )
  if (nextTracks.length === currentPlaylist.value.tracks.length) {
    return
  }

  replacePlaylist(touchPlaylist(currentPlaylist.value, { tracks: nextTracks }))
  await savePlaylists({ mergeWithCloud: false })
}

const handleAddToQueue = (track) => {
  addToQueue(track)
}

const handleAddToQueueNext = (track) => {
  addToQueueNext(track)
}

const isFavorite = (trackId) => {
  return audioStore.favorites.some((fav) => fav.id === trackId)
}

const toggleFavorite = (track) => {
  toggleTrackFavorite(track)
}

const handleTrackMenuSelect = (track, action) => {
  switch (action) {
    case 'next':
      handleAddToQueueNext(track)
      break
    case 'queue':
      handleAddToQueue(track)
      break
    case 'copy':
      copyLink(track)
      break
    case 'rename':
      openTrackTitleEditor(track)
      break
    case 'remove':
      removeTrack(track.id)
      break
    default:
      break
  }
}

const formatDate = (dateString) => {
  const date = new Date(dateString)
  return date.toLocaleDateString('zh-CN')
}
</script>

<style scoped>
.playlist-manager {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.playlist-header {
  display: flex;
  justify-content: flex-end;
  padding-bottom: 16px;
  flex-shrink: 0;
}

.playlist-header h3 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.create-btn {
  display: flex;
  align-items: center;
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
}

.create-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.15);
}

.playlist-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  cursor: grab;
  overscroll-behavior: contain;
  /* 隐藏滚动条但保留滚动功能 */
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.playlist-content::-webkit-scrollbar {
  display: none;
}

.playlist-content:active {
  cursor: grabbing;
}

.empty-state {
  padding: 80px 20px;
  text-align: center;
  color: var(--text-muted);
}

.empty-icon {
  opacity: 0.2;
  margin-bottom: 20px;
}

.hint {
  font-size: 14px;
  opacity: 0.6;
  margin-top: 10px;
}

.playlist-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.playlist-list-inner {
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: relative;
}

/* TransitionGroup 动画 */
.playlist-move {
  transition: transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.playlist-enter-active,
.playlist-leave-active {
  transition: all 0.3s ease;
}

.playlist-enter-from,
.playlist-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}

.playlist-item {
  display: flex;
  align-items: center;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.4);
  backdrop-filter: blur(20px);
  margin-bottom: 4px;
  padding: 4px 8px;
  cursor: pointer;
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.3s ease,
    background 0.3s ease;
  user-select: none;
  will-change: transform;
  position: relative;
}

.playlist-item:hover {
  background: var(--bg-tertiary);
  transform: translateX(4px);
}

.playlist-item.dragging {
  cursor: grabbing;
  transition: none;
}

.drag-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-right: 12px;
  color: var(--text-muted);
  cursor: grab;
  transition: all 0.2s ease;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.05);
}

.drag-handle:hover {
  color: var(--primary);
  background: rgba(14, 165, 233, 0.15);
  transform: scale(1.1);
}

.drag-handle:active {
  cursor: grabbing;
  transform: scale(0.95);
}

.playlist-cover {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  flex-shrink: 0;
  overflow: hidden;
  margin-right: 15px;
}

.cover-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.playlist-info {
  flex: 1;
  min-width: 0;
}

.playlist-name {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.playlist-count {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.playlist-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.action-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.action-btn:hover {
  color: white;
}

.action-btn.delete {
  color: rgba(244, 67, 54, 0.9);
}

.action-btn.delete:hover {
  color: #f44336;
}

.action-btn.queue-next,
.action-btn.queue-add {
  color: rgba(14, 165, 233, 0.9);
}

.action-btn.queue-next:hover,
.action-btn.queue-add:hover {
  color: var(--primary);
}

.action-btn.favorite-btn.active {
  color: #ef4444;
}

.action-btn.favorite-btn:hover {
  color: #ef4444;
}

.playlist-detail {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--app-viewport-height);
  padding-bottom: calc(var(--player-bar-reserved-height) + var(--safe-area-bottom));
  background: rgb(30 41 59 / 86%);
  backdrop-filter: blur(20px);
  z-index: 9999;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  overscroll-behavior: contain;
  touch-action: pan-y;
}

.playlist-detail::-webkit-scrollbar {
  display: none;
}

.playlist-detail {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.detail-header {
  padding: 20px 20px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  display: flex;
  align-items: center;
  gap: 20px;
  flex-shrink: 0;
  z-index: 10;
  background: rgb(30 41 59 / 90%);
  backdrop-filter: blur(20px);
}

.back-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-secondary);
  color: var(--text-secondary);
  cursor: pointer;
  transition: background-color 0.2s;
}

.back-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.detail-cover {
  width: 60px;
  height: 60px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.detail-cover-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail-info {
  flex: 1;
  min-width: 0;
}

.detail-info h3 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 768px) {
  .detail-info h3 {
    font-size: 20px;
  }
}

@media (max-width: 480px) {
  .detail-info h3 {
    font-size: 18px;
  }
}

@media (max-width: 480px) {
  .playlist-header {
    padding-bottom: 10px;
  }

  .playlist-item {
    padding: 4px 6px;
  }

  .drag-handle {
    width: 26px;
    height: 26px;
    margin-right: 8px;
  }

  .playlist-cover {
    width: 42px;
    height: 42px;
    margin-right: 10px;
  }

  .detail-header {
    padding: calc(8px + var(--safe-area-top)) 10px 8px;
    gap: 10px;
  }

  .back-btn {
    padding: 8px;
    gap: 4px;
    font-size: 12px;
  }

  .detail-cover {
    width: 44px;
    height: 44px;
  }

  .detail-info p {
    font-size: 12px;
  }

  .detail-actions {
    padding: 8px 10px;
    gap: 8px;
  }

  .detail-action-btn {
    padding: 6px 12px;
    font-size: 12px;
  }

  .batch-actions {
    justify-content: flex-start;
    overflow-x: auto;
    padding: 8px 10px;
    -webkit-overflow-scrolling: touch;
  }

  .btn-outline {
    padding: 6px 10px;
    font-size: 12px;
  }

  .list-header {
    padding: 4px 8px;
  }

  .header-checkbox {
    width: 30px;
  }

  .header-actions,
  .track-actions {
    width: 72px;
  }

  .header-artist,
  .track-artist-cell {
    flex: 0.85;
  }

  .track-list {
    overflow-y: auto;
  }

  .track-item {
    padding: 4px 8px;
    min-height: 40px;
  }

  .item-checkbox {
    width: 30px;
  }

  .track-title,
  .track-artist {
    font-size: 12px;
  }
}

@media (max-width: 375px) {
  .detail-header {
    gap: 8px;
  }

  .detail-cover {
    width: 38px;
    height: 38px;
  }

  .detail-info h3 {
    font-size: 16px;
  }

  .header-artist,
  .track-artist-cell {
    display: none;
  }

  .header-actions,
  .track-actions {
    width: 64px;
  }
}

.detail-info p {
  margin: 5px 0 0 0;
  font-size: 14px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.detail-actions {
  display: flex;
  gap: 12px;
  padding: 10px;
  justify-content: flex-end;
  flex-shrink: 0;
}

.detail-action-btn {
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
}

.detail-action-btn:hover {
  background: rgba(255, 255, 255, 0.15);
}

.detail-track-section {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.detail-empty-state {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.track-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  overscroll-behavior: contain;
}

.track-list::-webkit-scrollbar {
  display: none;
}

.track-list {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.track-item {
  display: flex;
  align-items: center;
  padding: 0px 12px;
  margin-bottom: 4px;
  cursor: pointer;
  border-radius: 8px;
  transition: background-color 0.2s;
}

.track-item:hover {
  background-color: rgba(255, 255, 255, 0.05);
}

.track-item.active {
  background-color: #60a5fa21;
  border-left: 3px solid var(--primary);
}

.track-item.sort-dragging {
  opacity: 0.5;
  background: rgba(14, 165, 233, 0.2);
  transform: scale(1.02);
  z-index: 10;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  cursor: grabbing;
}

.track-item.sort-over {
  border-top: 2px solid var(--primary);
}

.list-header {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 4px 12px;
  font-size: 13px;
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  margin-bottom: 4px;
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
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  width: 100px;
  text-align: center;
}

.track-info {
  flex: 2;
  min-width: 0;
}

.track-artist-cell {
  flex: 1;
  min-width: 0;
}

.track-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100px;
  flex-shrink: 0;
}

.track-title {
  font-size: 13px;
  color: var(--text-primary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}

.track-artist {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.more-menu {
  position: relative;
}

.more-dropdown {
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 0;
  min-width: 160px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  opacity: 1;
  visibility: visible;
  transform: none;
  transition: none;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 16px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 14px;
  text-align: left;
}

.menu-item:hover {
  background: var(--primary);
  color: white;
}

.menu-item.delete:hover {
  background: #f44336;
}

.menu-divider {
  height: 1px;
  background: var(--border);
  margin: 6px 0;
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 99999;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.modal {
  background: linear-gradient(
    145deg,
    rgba(30, 41, 59, 0.98),
    rgba(15, 23, 42, 0.98)
  );
  border-radius: 20px;
  padding: 36px;
  width: 440px;
  max-width: 90%;
  border: 1px solid rgba(14, 165, 233, 0.2);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  backdrop-filter: blur(12px);
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.modal h3 {
  margin: 0 0 28px 0;
  font-size: 20px;
  color: var(--text-primary);
  font-weight: 600;
  text-align: center;
}

.input {
  width: 100%;
  padding: 16px 20px;
  border-radius: 12px;
  border: 1px solid rgba(14, 165, 233, 0.3);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  font-size: 15px;
  outline: none;
  margin-bottom: 28px;
  transition: all 0.2s ease;
  box-sizing: border-box;
}

.input:focus {
  border-color: var(--primary);
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
}

.input::placeholder {
  color: var(--text-muted);
  opacity: 0.7;
}

.modal-actions {
  display: flex;
  gap: 16px;
  justify-content: center;
}

.btn {
  padding: 13px 28px;
  border-radius: 12px;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  font-weight: 500;
  font-size: 14px;
  min-width: 100px;
}

.btn.cancel {
  background: linear-gradient(135deg, var(--primary) 0%, #0284c7 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.3);
}

.btn.cancel:hover {
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.4);
}

.btn.confirm {
  background: linear-gradient(135deg, var(--primary) 0%, #0284c7 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.3);
}

.btn.confirm:hover {
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.4);
}

.batch-select-btn {
  display: flex;
  align-items: center;
  padding: 10px 20px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
  margin-left: 12px;
}

.batch-select-btn:hover {
  background: rgba(255, 255, 255, 0.15);
}

.batch-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 10px;
  justify-content: center;
  flex-shrink: 0;
}

.btn-outline {
  padding: 6px 16px;
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.2s;
  white-space: nowrap;
}

.btn-outline:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.15);
}

.btn-outline:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.header-checkbox {
  width: 40px;
  flex-shrink: 0;
}

.item-checkbox {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  flex-shrink: 0;
  color: var(--primary);
  cursor: pointer;
  transition: all 0.2s;
}

.item-checkbox:hover {
  color: var(--primary-dark);
}

.track-item.selected {
  background-color: rgba(14, 165, 233, 0.15);
}

.track-item.sort-dragging .item-checkbox,
.track-item.sort-over .item-checkbox {
  pointer-events: none;
}

.playlist-select-modal {
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.playlist-select-list {
  max-height: 300px;
  overflow-y: auto;
  margin-bottom: 20px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.playlist-select-list::-webkit-scrollbar {
  display: none;
}

.playlist-select-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  cursor: pointer;
  transition: all 0.2s;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.playlist-select-item:hover {
  background: rgba(14, 165, 233, 0.15);
}

.playlist-select-item:last-child {
  border-bottom: none;
}

.playlist-select-name {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
}

.playlist-select-count {
  color: var(--text-muted);
  font-size: 13px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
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
  width: 400px;
  max-width: 90%;
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.modal-header h4 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.modal-body {
  padding: 16px 24px 24px;
  max-height: 400px;
  overflow-y: auto;
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.modal-body::-webkit-scrollbar {
  display: none;
}

.empty-playlists {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-muted);
}

.empty-playlists p {
  margin: 0 0 10px;
  font-size: 14px;
}

.hint {
  font-size: 13px;
  opacity: 0.6;
}

.playlist-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.playlist-list .playlist-item {
  padding: 14px 20px;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.playlist-list .playlist-item:hover {
  background: rgba(14, 165, 233, 0.15);
  border-color: rgba(14, 165, 233, 0.3);
}

.playlist-list .playlist-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.playlist-list .playlist-count {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 4px;
}
</style>
