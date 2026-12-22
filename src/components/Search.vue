<template>
  <div class="search-container">
    <div class="search-results"
         v-if="audioStore.searchResults && audioStore.searchResults.length > 0">
      <div class="result-header">
        <span class="result-count">搜索结果 ({{ audioStore.searchResults.length }})</span>
        <div class="header-actions">
          <button v-if="isSelectMode"
                  class="action-btn"
                  @click="toggleSelectAll">
            {{ isAllSelected ? '取消全选' : '全选' }}
          </button>
          <button v-if="selectedIds.length > 0"
                  class="action-btn danger"
                  @click="batchDelete">
            批量删除 ({{ selectedIds.length }})
          </button>
          <button v-if="selectedIds.length > 0"
                  class="action-btn primary"
                  @click="batchAddToPlaylist">
            添加到歌单
          </button>
          <button class="action-btn"
                  @click="toggleSelectMode">
            {{ isSelectMode ? '取消选择' : '批量选择' }}
          </button>
        </div>
      </div>
      <div class="track-list">
        <div v-for="(item, index) in audioStore.searchResults"
             :key="item.id + '-' + index"
             class="track-item"
             :class="{
               'selected': selectedIds.includes(item.id),
               'playing': audioStore.currentAudio?.id === item.id
             }"
             @click="handleTrackClick(item)">
          <div v-if="isSelectMode"
               class="checkbox-wrapper"
               @click.stop="toggleSelect(item.id)">
            <div class="custom-checkbox"
                 :class="{ checked: selectedIds.includes(item.id) }">
              <Icon v-if="selectedIds.includes(item.id)"
                    icon="material-symbols:check" />
            </div>
          </div>
          <div class="track-info">
            <div class="track-name">{{ item.name }}</div>
            <div class="track-artist">{{ item.artist?.name || item.artistName || '未知艺术家' }}</div>
          </div>
          <div class="track-duration">
            {{ formatDuration(item.duration) }}
          </div>
          <div class="track-actions">
            <TrackActionMenu :items="searchMenuItems"
                             @select="(action) => handleMenuSelect(item, action)" />
          </div>
        </div>
      </div>
    </div>
    <div v-else-if="audioStore.searchText"
         class="empty-state">
      <Icon icon="material-symbols:search-off"
            class="empty-icon" />
      <p class="empty-text">没有找到相关结果</p>
    </div>
    <div v-else
         class="empty-state">
      <Icon icon="material-symbols:music-note"
            class="empty-icon" />
      <p class="empty-text">输入关键词搜索音乐</p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, defineAsyncComponent, inject } from 'vue'
import { useAudioStore } from '../stores/audio'
import { formatDuration } from '../utils/time'
import { useTrackActions } from '../composables/useTrackActions'
import { Icon } from '@iconify/vue'

const TrackActionMenu = defineAsyncComponent(() =>
  import('./TrackActionMenu.vue')
)

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')
const {
  addToQueue,
  addToQueueNext,
  addToPlaylist,
  copyLink,
  downloadTrack,
} = useTrackActions({
  openAddToPlaylistMenu,
})

const searchMenuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  { key: 'download', label: '下载', icon: 'mdi:download' },
  { key: 'copy', label: '复制链接', icon: 'mdi:content-copy' },
]

const isSelectMode = ref(false)
const selectedIds = ref([])

const isAllSelected = computed(() => {
  return audioStore.searchResults.every((item) =>
    selectedIds.value.includes(item.id)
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
    selectedIds.value = audioStore.searchResults.map((item) => item.id)
  }
}

const batchDelete = () => {
  if (!confirm(`确定要删除选中的 ${selectedIds.value.length} 首歌曲吗？`)) {
    return
  }
  selectedIds.value = []
  isSelectMode.value = false
}

const batchAddToPlaylist = () => {
  const tracks = audioStore.searchResults.filter((item) =>
    selectedIds.value.includes(item.id)
  )
  addToPlaylist(tracks)
  selectedIds.value = []
  isSelectMode.value = false
}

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
      await downloadTrack(track)
      break
    case 'copy':
      await copyLink(track)
      break
    default:
      break
  }
}

const handleTrackClick = (item) => {
  if (isSelectMode.value) {
    toggleSelect(item.id)
  } else {
    audioStore.setCurrentAudio(item)
    audioStore.setPlayList(audioStore.searchResults)
    audioStore.play()
  }
}
</script>

<style lang="less" scoped>
.search-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--dark-light);
}

.search-results {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  border-bottom: 1px solid var(--border);
}

.result-count {
  font-size: 14px;
  color: var(--text-muted);
}

.header-actions {
  display: flex;
  gap: 10px;
}

.action-btn {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  &.danger:hover {
    border-color: #ef4444;
    color: #ef4444;
  }

  &.primary {
    background-color: var(--primary);
    border-color: var(--primary);
    color: white;

    &:hover {
      background-color: var(--primary-dark);
    }
  }
}

.track-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 0;
}

.track-item {
  display: flex;
  align-items: center;
  padding: 4px 12px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    background-color: rgba(255, 255, 255, 0.05);
  }

  &.selected {
    background-color: rgba(14, 165, 233, 0.1);
  }

  &.playing {
    .track-name {
      color: var(--primary);
    }
  }
}

.checkbox-wrapper {
  margin-right: 12px;
}

.custom-checkbox {
  width: 18px;
  height: 18px;
  border: 2px solid var(--border);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;

  &.checked {
    background-color: var(--primary);
    border-color: var(--primary);
    color: white;
  }
}

.track-info {
  flex: 1;
  min-width: 0;
}

.track-name {
  font-size: 14px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.track-artist {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.track-duration {
  font-size: 13px;
  color: var(--text-muted);
  margin: 0 15px;
  min-width: 50px;
  text-align: right;
}

.track-actions {
  opacity: 0;
  transition: opacity 0.2s;
}

.track-item:hover .track-actions {
  opacity: 1;
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.empty-icon {
  font-size: 64px;
  margin-bottom: 20px;
  opacity: 0.5;
}

.empty-text {
  font-size: 14px;
}
</style>
