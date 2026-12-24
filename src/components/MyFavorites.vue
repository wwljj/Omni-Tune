<template>
  <div class="my-favorites">
    <PlaybackToolbar
      v-if="favorites.length > 0"
      :model-value="sortMode"
      :track-count="favorites.length"
      @update:model-value="handleSortModeChange"
      @play-all="playAll"
      @shuffle="handleShufflePlay"
    >
      <span class="favorites-summary">共 {{ favorites.length }} 首</span>
      <button class="toolbar-chip" type="button" @click="clearFavorites">
        <Icon icon="mdi:delete-outline" width="16" height="16" />
        <span>清空列表</span>
      </button>
    </PlaybackToolbar>

    <div v-if="favorites.length > 0" class="favorites-content">
      <div class="list-header">
        <div class="header-song">歌曲</div>
        <div class="header-artist">作者</div>
        <div class="header-actions">操作</div>
      </div>
      <div
        class="favorites-list"
        ref="favoritesListRef"
        @mousemove="handleContainerMouseMove"
        @mouseup="handleContainerMouseUp"
        @mouseleave="handleContainerMouseUp"
        @touchmove="handleContainerTouchMove"
        @touchend="handleContainerMouseUp"
      >
        <div
          class="favorite-item"
          v-for="(item, index) in sortedFavorites"
          :key="item.id"
          :class="{
            active: audioStore.currentAudio?.id === item.id,
            'sort-dragging': dragSortIndex === index,
            'sort-over': overSortIndex === index && dragSortIndex !== null,
          }"
          @mousedown="handleDragSortMouseDown(index, $event)"
          @touchstart="handleDragSortMouseDown(index, $event)"
          @click="!hasTriggeredDrag && playTrack(item)"
        >
          <div class="favorite-track-info">
            <HighlightedText
              class="favorite-track-title"
              :title="item.title"
              :text="item.title"
              :keyword="searchKeyword"
            />
          </div>
          <div class="favorite-artist-info">
            <div class="favorite-track-artist" :title="item.artist">{{ item.artist }}</div>
          </div>
          <div class="favorite-actions">
            <button
              class="action-btn heart-btn active"
              @click.stop="removeFavorite(item.id)"
              title="取消收藏"
              aria-label="取消收藏"
            >
              <Icon icon="mdi:heart" width="18" height="18" />
            </button>
            <TrackActionMenu
              :items="favoriteMenuItems"
              @select="(action) => handleMenuSelect(item, action)"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="empty-favorites" v-else>
      <Icon icon="mdi:heart" width="56" height="56" class="empty-icon" />
      <p>暂无收藏</p>
      <p class="hint">在歌曲列表点击 收藏 即可添加到这里</p>
    </div>

    <Teleport to="body">
      <div v-if="showClearConfirm" class="confirm-modal-overlay" @click="cancelClearFavorites">
        <div class="confirm-modal" @click.stop>
          <div class="confirm-modal-title">确认清空</div>
          <div class="confirm-modal-content">确定要清空所有收藏吗？此操作不可撤销。</div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel" @click="cancelClearFavorites">取消</button>
            <button class="confirm-btn confirm" @click="confirmClearFavorites">确定清空</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import PlaybackToolbar from './PlaybackToolbar.vue'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useTrackActions } from '../composables/useTrackActions'
import { toastSuccess, toastWarning } from '../utils/toast'
import { copyTextToClipboard } from '../utils/clipboard'
import userDataApi from '../api/userData'
import { FAVORITES_STORAGE_KEY, writeScopedStorageItem } from '../utils/syncData'
import { hasStoredUserInfo } from '../utils/userInfoStorage'
import { shuffleTracks, sortTracks } from '../utils/trackSort'
import { useDragSort } from '../composables/useDragSort'
import { usePlaybackSortOrder } from '../composables/usePlaybackSortOrder'

const audioStore = useAudioStore()
const { searchKeyword } = useSearchHighlight()
const favoritesListRef = ref(null)
const showClearConfirm = ref(false)

const {
  handleDragSortMouseDown,
  handleContainerMouseMove,
  handleContainerTouchMove,
  handleContainerMouseUp,
  dragSortIndex,
  overSortIndex,
  hasTriggeredDrag,
} = useDragSort({
  containerRef: favoritesListRef,
  itemSelector: '.favorite-item',
  interactiveSelector:
    'button, a, input, textarea, select, label, [data-no-drag-sort], .favorite-actions',
  canStart: () => sortMode.value === 'default',
  setCursor: true,
  onDrop: (fromIndex, toIndex) => {
    const newFavorites = [...favorites.value]
    const [removed] = newFavorites.splice(fromIndex, 1)
    newFavorites.splice(toIndex, 0, removed)
    audioStore.favorites = newFavorites
    writeScopedStorageItem(FAVORITES_STORAGE_KEY, newFavorites)

    if (hasStoredUserInfo()) {
      void userDataApi.updateFavorites(newFavorites).catch(() => undefined)
    }
  },
})

const favorites = computed(() => audioStore.favorites)
const sortMode = ref('default')
const sortedFavorites = computed(() => sortTracks(favorites.value, sortMode.value))
const { handleSortModeChange } = usePlaybackSortOrder(
  sortMode,
  (mode) => sortTracks(favorites.value, mode),
  audioStore
)

const removeFavorite = (id) => {
  audioStore.removeFromFavorites(id)
}

const clearFavorites = () => {
  showClearConfirm.value = true
}

const cancelClearFavorites = () => {
  showClearConfirm.value = false
}

const confirmClearFavorites = () => {
  audioStore.clearFavorites()
  showClearConfirm.value = false
}

const playTrack = async (track) => {
  audioStore.setPlaylist(sortedFavorites.value)
  await audioStore.playAudio(track)
}

const playAll = () => {
  if (sortedFavorites.value.length > 0) {
    audioStore.setPlaylist(sortedFavorites.value)
    audioStore.playAudio(sortedFavorites.value[0])
  }
}

const handleShufflePlay = () => {
  const list = shuffleTracks(sortedFavorites.value)
  if (!list.length) {
    return
  }
  audioStore.setPlaylist(list)
  audioStore.playAudio(list[0])
}

const { addToQueue, addToQueueNext, addToPlaylist } = useTrackActions({
  onSuccess: (message) => {
    // Handle success
  },
})

const favoriteMenuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  { key: 'download', label: '下载', icon: 'mdi:download' },
  { key: 'copy', label: '复制链接', icon: 'mdi:content-copy' },
]

const handleMenuSelect = async (track, action) => {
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
    case 'download':
      toastWarning('收藏的歌曲已在本地，无需下载')
      break
    case 'copy':
      try {
        await copyTextToClipboard(track.url || track.audioUrl)
        toastSuccess('链接已复制到剪贴板')
      } catch (error) {
        toastWarning(error.message || '复制失败，请手动复制')
      }
      break
  }
}
</script>

<style scoped>
.my-favorites {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.favorites-summary {
  display: inline-flex;
  align-items: center;
  margin-right: 4px;
  font-size: 13px;
  color: var(--text-secondary);
}

.favorites-content {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.favorites-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0 4px;
  cursor: grab;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  overscroll-behavior: contain;
}

.favorites-list:active {
  cursor: grabbing;
}

.favorites-list::-webkit-scrollbar {
  display: none;
}

.favorites-list {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.list-header {
  display: flex;
  align-items: center;
  padding: 8px 3px;
  font-size: 13px;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border);
  margin-bottom: 4px;
}

.header-song {
  flex: 2;
}

.header-artist {
  flex: 1;
}

.header-actions {
  width: 51px;
  flex-shrink: 0;
}

.favorite-item {
  display: flex;
  align-items: center;
  border-radius: 8px;
  margin-bottom: 4px;
  cursor: pointer;
  transition: background 0.2s ease;
  position: relative;
}

.favorite-item:last-child {
  margin-bottom: 0;
}

.favorite-item:hover {
  background-color: var(--bg-hover);
}

.favorite-item.active {
  background: rgba(14, 165, 233, 0.15);
  border-left: 3px solid var(--primary);
}

.favorite-item.sort-dragging {
  opacity: 0.5;
  transform: scale(1.02);
  z-index: 100;
  cursor: grabbing !important;
  pointer-events: none;
  background: var(--surface-3);
}

.favorite-item.sort-over {
  border-top: 2px solid var(--primary);
}

.favorite-track-info {
  flex: 2;
  min-width: 0;
}

.favorite-track-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorite-artist-info {
  flex: 1;
  min-width: 0;
}

.favorite-track-artist {
  font-size: 13px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorite-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 70px;
  flex-shrink: 0;
  justify-content: flex-end;
}

.action-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.action-btn:hover {
  color: var(--text-primary);
}

.heart-btn.active {
  color: #ef4444;
}

.empty-favorites {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  gap: 16px;
}

.empty-icon {
  opacity: 0.4;
}

.empty-favorites p {
  margin: 0;
  font-size: 16px;
}

.empty-favorites .hint {
  font-size: 14px;
  opacity: 0.6;
}

@media (max-width: 768px) {
  .favorite-track-title {
    font-size: 13px;
  }

  .favorite-track-artist {
    font-size: 12px;
  }

  .favorite-actions {
    width: 60px;
  }

  .action-btn {
    width: 24px;
    height: 24px;
  }

  .action-btn svg {
    width: 16px;
    height: 16px;
  }
}

.confirm-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--overlay-backdrop);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  animation: fadeIn 0.2s ease;
}

.confirm-modal {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 24px;
  max-width: 400px;
  width: 90%;
  animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.confirm-modal-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 16px;
  text-align: center;
}

.confirm-modal-content {
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: 24px;
  text-align: center;
  line-height: 1.5;
  text-align: center;
}

.confirm-modal-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.confirm-btn {
  padding: 8px 24px;
  border-radius: 6px;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 14px;
  font-weight: 500;
}

.confirm-btn.cancel {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border: 1px solid var(--border);
}

.confirm-btn.cancel:hover {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.confirm-btn.confirm {
  background: var(--primary);
  color: white;
}

.confirm-btn.confirm:hover {
  opacity: 0.9;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
