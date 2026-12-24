<template>
  <div class="play-history">
    <PlaybackToolbar
      :model-value="sortMode"
      :track-count="playHistory.length"
      @update:model-value="handleSortModeChange"
      @play-all="playAll"
      @shuffle="handleShufflePlay"
    >
      <span class="panel-summary">共 {{ playHistory.length }} 首</span>
      <button
        class="toolbar-chip"
        type="button"
        @click="clearHistory"
        v-if="playHistory.length > 0 && !isSelectMode"
      >
        <Icon icon="mdi:delete-outline" width="16" height="16" />
        <span>清空历史</span>
      </button>
      <button
        class="toolbar-chip"
        type="button"
        :class="{ active: isSelectMode }"
        @click="toggleSelectMode"
        v-if="playHistory.length > 0"
      >
        <Icon
          :icon="isSelectMode ? 'mdi:close' : 'mdi:checkbox-multiple-marked-outline'"
          width="16"
          height="16"
        />
        <span>{{ isSelectMode ? '取消选择' : '批量选择' }}</span>
      </button>
    </PlaybackToolbar>

    <transition name="fade">
      <div v-if="isSelectMode" class="batch-actions">
        <button class="toolbar-chip" type="button" @click="toggleSelectAll">
          {{ isAllSelected ? '取消全选' : '全选' }}
        </button>
        <button
          class="toolbar-chip"
          type="button"
          @click="batchDelete"
          :disabled="selectedIds.length === 0"
        >
          删除
        </button>
        <button
          class="toolbar-chip"
          type="button"
          @click="batchAddToPlaylist"
          :disabled="selectedIds.length === 0"
        >
          添加到歌单
        </button>
      </div>
    </transition>

    <div v-if="playHistory.length > 0" class="table-header">
      <div class="table-header-checkbox"></div>
      <div class="table-header-title">歌曲</div>
      <div class="table-header-artist">作者</div>
      <div class="table-header-actions">操作</div>
    </div>

    <div class="list-content" ref="listContentRef" @scroll="handleHistoryScroll">
      <div class="history-list">
        <div
          v-if="virtualTopSpacerHeight > 0"
          class="virtual-spacer"
          :style="{ height: virtualTopSpacerHeight + 'px' }"
        ></div>
        <div
          v-for="item in renderedHistory"
          :key="item.id"
          class="history-item"
          :class="{
            selected: selectedIdSet.has(item.id),
            active: audioStore.currentAudio?.id === item.id,
          }"
          @click="isSelectMode ? toggleSelect(item.id) : playTrack(item)"
        >
          <div v-if="isSelectMode" class="item-checkbox" @click.stop="toggleSelect(item.id)">
            <Icon
              :icon="
                selectedIdSet.has(item.id) ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'
              "
              width="20"
              height="20"
            />
          </div>
          <div class="item-info">
            <HighlightedText
              class="item-title"
              :title="item.title"
              :text="item.title"
              :keyword="searchKeyword"
            />
          </div>
          <div class="item-artist">
            <div class="item-artist-text" :title="item.artist">{{ item.artist }}</div>
          </div>
          <div class="item-actions">
            <button
              class="action-btn heart-btn"
              :class="{ active: isFavorite(item.id) }"
              @click.stop="toggleFavorite(item)"
              :title="isFavorite(item.id) ? '取消收藏' : '收藏'"
              :aria-label="isFavorite(item.id) ? '取消收藏' : '收藏'"
            >
              <Icon
                :icon="isFavorite(item.id) ? 'mdi:heart' : 'mdi:heart-outline'"
                width="18"
                height="18"
              />
            </button>
            <TrackActionMenu
              :items="historyMenuItems"
              @select="(action) => handleMenuSelect(item, action)"
            />
          </div>
        </div>
        <div
          v-if="virtualBottomSpacerHeight > 0"
          class="virtual-spacer"
          :style="{ height: virtualBottomSpacerHeight + 'px' }"
        ></div>
      </div>
    </div>

    <div class="empty-state" v-if="playHistory.length === 0">
      <Icon icon="mdi:history" width="48" height="48" class="empty-icon" />
      <p>暂无播放历史</p>
    </div>

    <Teleport to="body">
      <div v-if="showClearConfirm" class="confirm-modal-overlay" @click="cancelClearHistory">
        <div class="confirm-modal" @click.stop>
          <div class="confirm-modal-title">确认清空</div>
          <div class="confirm-modal-content">确定要清空所有播放历史吗？此操作不可撤销</div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel" @click="cancelClearHistory">取消</button>
            <button class="confirm-btn confirm" @click="confirmClearHistory">确定清空</button>
          </div>
        </div>
      </div>

      <div v-if="showBatchDeleteConfirm" class="confirm-modal-overlay" @click="cancelBatchDelete">
        <div class="confirm-modal" @click.stop>
          <div class="confirm-modal-title">确认删除</div>
          <div class="confirm-modal-content">
            确定要删除选中的 {{ selectedIds.length }} 条播放历史吗？此操作不可撤销
          </div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel" @click="cancelBatchDelete">取消</button>
            <button class="confirm-btn confirm" @click="confirmBatchDelete">确定删除</button>
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="showAddToPlaylistMenu"
        class="add-to-playlist-overlay"
        @click="closeAddToPlaylistMenu"
      >
        <div class="add-to-playlist-modal" @click.stop>
          <div class="modal-header">
            <h4>
              {{
                selectedTracksForPlaylist.length > 1
                  ? '添加 ' + selectedTracksForPlaylist.length + ' 首到歌单'
                  : '添加到歌单'
              }}
            </h4>
            <button class="close-btn" @click="closeAddToPlaylistMenu" aria-label="关闭">
              <Icon icon="mdi:close" width="20" height="20" />
            </button>
          </div>
          <div class="modal-body">
            <div v-if="playlists.length === 0" class="empty-playlists">
              <p>暂无歌单</p>
              <p class="hint">请先创建歌单</p>
            </div>
            <div v-else class="playlist-list">
              <div
                v-for="playlist in playlists"
                :key="playlist.id"
                class="playlist-item"
                @click="addToPlaylist(playlist.id)"
              >
                <Icon icon="mdi:playlist-music" width="20" height="20" />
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
import { ref, computed, inject } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import userDataApi from '../api/userData'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import PlaybackToolbar from './PlaybackToolbar.vue'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useTrackActions } from '../composables/useTrackActions'
import { toastSuccess, toastInfo } from '../utils/toast'
import { hasSameTrack } from '../utils/trackIdentity'
import { PLAYLISTS_STORAGE_KEY, touchPlaylist, writeScopedStorageItem } from '../utils/syncData'
import { hasStoredUserInfo } from '../utils/userInfoStorage'
import { shuffleTracks, sortTracks } from '../utils/trackSort'
import { usePlaybackSortOrder } from '../composables/usePlaybackSortOrder'
import { useVirtualList } from '../composables/useVirtualList'

const audioStore = useAudioStore()
const playHistory = computed(() => audioStore.playHistory)
const sortMode = ref('default')
const visibleHistory = computed(() => sortTracks(playHistory.value, sortMode.value))
const { handleSortModeChange } = usePlaybackSortOrder(
  sortMode,
  (mode) => sortTracks(playHistory.value, mode),
  audioStore
)
const { searchKeyword } = useSearchHighlight()

const listContentRef = ref(null)
const {
  visibleItems: renderedHistory,
  topSpacerHeight: virtualTopSpacerHeight,
  bottomSpacerHeight: virtualBottomSpacerHeight,
  handleScroll: handleHistoryScroll,
} = useVirtualList({
  items: visibleHistory,
  rowHeight: 44,
  containerRef: listContentRef,
  overscan: 6,
})

const showClearConfirm = ref(false)
const showBatchDeleteConfirm = ref(false)

const isSelectMode = ref(false)
const selectedIds = ref([])
const selectedIdSet = computed(() => new Set(selectedIds.value))

const isAllSelected = computed(() => {
  return playHistory.value.length > 0 && selectedIds.value.length === playHistory.value.length
})

const showAddToPlaylistMenu = ref(false)
const selectedTracksForPlaylist = ref([])
const playlists = inject('playlists')

const openAddToPlaylistModal = (tracks) => {
  const nextTracks = (Array.isArray(tracks) ? tracks : [tracks]).filter(Boolean)
  if (nextTracks.length === 0) {
    return
  }
  selectedTracksForPlaylist.value = nextTracks
  showAddToPlaylistMenu.value = true
}

const closeAddToPlaylistMenu = () => {
  showAddToPlaylistMenu.value = false
  selectedTracksForPlaylist.value = []
}

const addToPlaylist = (playlistId) => {
  const playlist = playlists.value.find((p) => p.id === playlistId)
  if (!playlist) {
    return
  }

  let addedCount = 0
  let skippedCount = 0

  selectedTracksForPlaylist.value.forEach((track) => {
    const exists = hasSameTrack(playlist.tracks, track)
    if (!exists) {
      playlist.tracks.push(track)
      addedCount++
    } else {
      skippedCount++
    }
  })

  if (addedCount === 0) {
    toastInfo(
      selectedTracksForPlaylist.value.length > 1 ? '选中的歌曲都已在歌单中' : '这首歌已在歌单中'
    )
    return
  }

  const updatedPlaylist = touchPlaylist(playlist)
  playlists.value = playlists.value.map((item) =>
    item.id === updatedPlaylist.id ? updatedPlaylist : item
  )
  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)

  if (hasStoredUserInfo()) {
    void userDataApi.updatePlaylists(playlists.value).catch(() => undefined)
  }

  closeAddToPlaylistMenu()

  if (skippedCount > 0) {
    toastSuccess(`已添加 ${addedCount} 首，${skippedCount} 首已存在`)
  } else {
    toastSuccess(addedCount > 1 ? `已添加 ${addedCount} 首到歌单` : '已添加到歌单')
  }
}

const {
  addToQueue,
  addToQueueNext,
  toggleFavorite: toggleTrackFavorite,
  copyLink,
} = useTrackActions({
  openAddToPlaylistModal,
})

const historyMenuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  { key: 'copy', label: '复制链接', icon: 'mdi:link-variant' },
  { key: 'divider-remove', divider: true },
  { key: 'remove', label: '从历史记录移除', icon: 'mdi:close', danger: true },
]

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
    selectedIds.value = playHistory.value.map((item) => item.id)
  }
}

const clearHistory = () => {
  showClearConfirm.value = true
}

const cancelClearHistory = () => {
  showClearConfirm.value = false
}

const confirmClearHistory = () => {
  audioStore.clearPlayHistory()
  showClearConfirm.value = false
}

const batchDelete = () => {
  if (selectedIds.value.length === 0) return
  showBatchDeleteConfirm.value = true
}

const cancelBatchDelete = () => {
  showBatchDeleteConfirm.value = false
}

const confirmBatchDelete = () => {
  selectedIds.value.forEach((id) => {
    audioStore.removeFromHistory(id)
  })
  selectedIds.value = []
  showBatchDeleteConfirm.value = false
}

const batchAddToPlaylist = () => {
  const selectedTracks = playHistory.value.filter((item) => selectedIdSet.value.has(item.id))
  if (selectedTracks.length > 0) {
    openAddToPlaylistModal(selectedTracks)
  }
}

const playTrack = (track) => {
  audioStore.setPlaylist(visibleHistory.value)
  audioStore.playAudio(track)
}

const playAll = () => {
  const list = visibleHistory.value
  if (!list.length) {
    return
  }
  audioStore.setPlaylist(list)
  audioStore.playAudio(list[0])
}

const handleShufflePlay = () => {
  const list = shuffleTracks(visibleHistory.value)
  if (!list.length) {
    return
  }
  audioStore.setPlaylist(list)
  audioStore.playAudio(list[0])
}

const isFavorite = (trackId) => {
  return audioStore.favoriteIdSet.has(trackId)
}

const toggleFavorite = (track) => {
  toggleTrackFavorite(track)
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
      openAddToPlaylistModal(track)
      break
    case 'copy':
      copyLink(track)
      break
    case 'remove':
      audioStore.removeFromHistory(track.id)
      break
    default:
      break
  }
}
</script>

<style lang="less" scoped>
.play-history {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.panel-summary {
  display: inline-flex;
  align-items: center;
  margin-right: 4px;
  font-size: 13px;
  color: var(--text-secondary);
}

.batch-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}

.list-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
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
    margin: 8px 0;
  }

  .empty-icon {
    margin-bottom: 16px;
    opacity: 0.5;
  }
}

.table-header {
  display: flex;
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

  .table-header-artist {
    flex: 1;
    min-width: 0;
  }

  .table-header-actions {
    width: 100px;
    text-align: center;
  }
}

.history-list {
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;

  .history-item {
    display: flex;
    align-items: center;
    min-height: 40px;
    box-sizing: border-box;
    border-radius: 8px;
    margin-bottom: 4px;
    cursor: pointer;
    transition: all 0.2s;
    position: relative;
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
    padding-right: 12px;

    .item-title {
      font-size: 13px;
      color: var(--text-primary);
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .item-artist {
    flex: 1;
    min-width: 0;
    padding-right: 12px;

    .item-artist-text {
      font-size: 13px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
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

      &:hover {
        background: var(--bg-hover);
        color: var(--text-primary);
      }

      &.heart-btn.active {
        color: #ef4444;
      }
    }
  }
}

.action-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;

  &:hover {
    background: var(--surface-3);
    color: var(--text-primary);
  }

  &.heart-btn {
    &.active {
      color: #ef4444;
    }
  }
}

.confirm-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--overlay-backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  backdrop-filter: blur(4px);
}

.confirm-modal {
  background: var(--bg-secondary);
  border-radius: 12px;
  padding: 24px;
  min-width: 320px;
  max-width: 90vw;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  animation: modalIn 0.2s ease;
}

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
  justify-content: flex-end;
  gap: 12px;
}

.confirm-btn {
  padding: 8px 20px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: none;

  &.cancel {
    background: var(--surface-3);
    color: var(--text-primary);

    &:hover {
      background: var(--surface-hover);
    }
  }

  &.confirm {
    background: var(--primary);
    color: white;

    &:hover {
      opacity: 0.9;
    }
  }
}

.add-to-playlist-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--overlay-backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  backdrop-filter: blur(4px);
}

.add-to-playlist-modal {
  background: var(--bg-secondary);
  border-radius: 12px;
  min-width: 360px;
  max-width: 90vw;
  max-height: 80vh;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  animation: modalIn 0.2s ease;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);

  h4 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
  }
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;

  &:hover {
    background: var(--surface-3);
    color: var(--text-primary);
  }
}

.modal-body {
  padding: 12px;
  max-height: 400px;
  overflow-y: auto;
}

.empty-playlists {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-secondary);

  p {
    margin: 4px 0;
  }

  .hint {
    font-size: 13px;
    opacity: 0.7;
  }
}

.playlist-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.playlist-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    background: var(--bg-hover);
  }

  span {
    font-size: 14px;
    color: var(--text-primary);
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-count {
    font-size: 12px;
    color: var(--text-secondary);
    flex: none;
  }
}

@keyframes modalIn {
  from {
    opacity: 0;
    transform: scale(0.95) translateY(10px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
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

@media (max-width: 768px) {
  .item-title {
    font-size: 13px;
  }

  .action-btn {
    width: 24px;
    height: 24px;
  }
}
</style>
