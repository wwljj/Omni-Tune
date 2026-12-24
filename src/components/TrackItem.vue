<template>
  <div class="track-item" :class="{ active: isActive }" @click="handlePlay">
    <div class="track-info">
      <span
        v-if="isCached"
        class="cache-badge"
        title="已缓存，可离线播放"
        aria-label="已缓存，可离线播放"
      >
        <Icon icon="mdi:cloud-check-outline" width="14" height="14" />
      </span>
      <HighlightedText
        class="track-title"
        :title="track.title || '未知标题'"
        :text="track.title || '未知标题'"
        :keyword="searchKeyword"
      />
    </div>
    <div class="track-artist-info">
      <div class="track-artist" :title="track.artist || '未知作者'">
        {{ track.artist || '未知作者' }}
      </div>
    </div>
    <div class="track-actions">
      <button
        class="action-btn favorite-btn"
        :class="{ active: isFavorite }"
        @click.stop="handleToggleFavorite"
        :title="isFavorite ? '取消收藏' : '收藏'"
        :aria-label="isFavorite ? '取消收藏' : '收藏'"
      >
        <Icon :icon="isFavorite ? 'mdi:heart' : 'mdi:heart-outline'" width="18" height="18" />
      </button>
      <TrackActionMenu :items="menuItems" @select="handleMenuSelect" />
    </div>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useTrackActions } from '../composables/useTrackActions'
import { useAudioCacheBadge } from '../composables/useAudioCacheBadge'

const { searchKeyword } = useSearchHighlight()

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')
const { addToQueue, addToQueueNext, addToPlaylist, copyLink, downloadTrack, toggleFavorite } =
  useTrackActions({
    openAddToPlaylistMenu,
  })

const props = defineProps({
  track: {
    type: Object,
    required: true,
  },
  isActive: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['play'])

const isFavorite = computed(() => audioStore.isFavorite(props.track.id))
const { isTrackCached } = useAudioCacheBadge()
const isCached = computed(() => isTrackCached(props.track))
const menuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'playlist', label: '添加到歌单', icon: 'mdi:playlist-plus' },
  { key: 'download', label: '下载', icon: 'mdi:download' },
  { key: 'copy', label: '复制链接', icon: 'mdi:content-copy' },
]

const handlePlay = () => {
  emit('play', props.track)
}

const handleToggleFavorite = () => {
  toggleFavorite(props.track)
}

const handleMenuSelect = async (action) => {
  switch (action) {
    case 'next':
      addToQueueNext(props.track)
      break
    case 'queue':
      addToQueue(props.track)
      break
    case 'playlist':
      addToPlaylist(props.track)
      break
    case 'download':
      await downloadTrack(props.track)
      break
    case 'copy':
      await copyLink(props.track)
      break
    default:
      break
  }
}
</script>

<style scoped>
.track-item {
  display: flex;
  align-items: center;
  border-radius: 8px;
  margin-bottom: 4px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
  contain: layout style paint;
  content-visibility: auto;
  contain-intrinsic-size: 56px;
}

.track-item:hover {
  background-color: var(--bg-hover);
}

.track-item.active {
  background: rgba(14, 165, 233, 0.15);
  border-left: 3px solid var(--primary);
}

.track-info {
  flex: 2;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}

.cache-badge {
  display: inline-flex;
  align-items: center;
  color: #16a34a;
  flex-shrink: 0;
}

.track-artist-info {
  flex: 1;
  min-width: 0;
}

.track-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.track-item.active .track-title {
  color: var(--primary);
}

.track-artist {
  font-size: 14px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.track-item.active .track-artist {
  color: var(--text-primary);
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
  flex-shrink: 0;
}

.action-btn:hover {
  color: var(--primary);
}

.favorite-btn.active {
  color: #ef4444;
}

.favorite-btn:hover {
  color: #ef4444;
}

@media (max-width: 768px) {
  .track-info {
    grid-area: info;
  }

  .track-artist-info {
    grid-area: artist;
  }

  .action-btn {
    width: 36px;
    height: 36px;
  }

  .track-title,
  .track-artist {
    font-size: 13px;
  }
}
</style>
