<template>
  <div class="play-queue">
    <PlaybackToolbar
      v-if="playQueue.length > 0"
      :model-value="sortMode"
      :track-count="playQueue.length"
      @update:model-value="handleSortModeChange"
      @play-all="playAll"
      @shuffle="handleShufflePlay"
    >
      <span class="queue-summary-text">待播 {{ playQueue.length }} 首</span>
      <button class="toolbar-chip" type="button" @click="askClearQueue">
        <Icon icon="mdi:delete-outline" width="16" height="16" />
        <span>清空队列</span>
      </button>
    </PlaybackToolbar>

    <div v-if="playQueue.length === 0" class="queue-header">
      <div class="queue-summary">
        <span>待播 0 首</span>
      </div>
    </div>

    <div v-if="playQueue.length > 0" class="queue-content">
      <div class="list-header">
        <div class="header-song">歌曲</div>
        <div class="header-artist">作者</div>
        <div class="header-actions">操作</div>
      </div>
      <div
        class="queue-list"
        ref="queueListRef"
        @mousemove="handleContainerMouseMove"
        @mouseup="handleContainerMouseUp"
        @mouseleave="handleContainerMouseUp"
        @touchmove="handleContainerTouchMove"
        @touchend="handleContainerMouseUp"
        @touchcancel="handleContainerMouseUp"
      >
        <div
          class="queue-item"
          v-for="(item, index) in sortedPlayQueue"
          :key="item.id"
          :class="{
            'sort-dragging': dragSortIndex === index,
            'sort-over': overSortIndex === index && dragSortIndex !== null,
            active: isCurrentItem(item),
          }"
          @mousedown="handleDragSortMouseDown(index, $event)"
          @touchstart="handleDragSortMouseDown(index, $event)"
          @click="!hasTriggeredDrag && playItem(index, item)"
        >
          <div class="queue-track-info">
            <Icon
              v-if="isCurrentItem(item)"
              class="queue-current-icon"
              icon="mdi:volume-high"
              width="14"
              height="14"
            />
            <HighlightedText
              class="queue-track-title"
              :title="item.title || '未知标题'"
              :text="item.title || '未知标题'"
              :keyword="searchKeyword"
            />
          </div>
          <div class="queue-artist-info">
            <div class="queue-track-artist" :title="item.artist || '未知作者'">
              {{ item.artist || '未知作者' }}
            </div>
          </div>
          <div class="queue-actions">
            <button
              class="action-btn"
              type="button"
              title="下一首播放"
              aria-label="下一首播放"
              @click.stop="playNextItem(item)"
            >
              <Icon icon="mdi:playlist-play" width="18" height="18" />
            </button>
            <button
              class="action-btn"
              type="button"
              title="移出队列"
              aria-label="移出队列"
              @click.stop="removeItem(index, item)"
            >
              <Icon icon="mdi:close" width="18" height="18" />
            </button>
          </div>
        </div>
      </div>
      <div class="queue-hint">长按并拖动条目可调整播放顺序</div>
    </div>

    <div class="empty-queue" v-else>
      <Icon icon="mdi:playlist-music" width="48" height="48" class="empty-icon" />
      <p>播放队列为空</p>
      <p class="hint">在歌曲菜单里选择「添加到队列」或「下一首播放」即可加入队列</p>
    </div>

    <Teleport to="body">
      <div v-if="showClearConfirm" class="confirm-modal-overlay" @click="cancelClearQueue">
        <div class="confirm-modal" @click.stop>
          <div class="confirm-modal-title">确认清空</div>
          <div class="confirm-modal-content">
            确定要清空播放队列吗？当前正在播放的歌曲不受影响。
          </div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel" type="button" @click="cancelClearQueue">取消</button>
            <button class="confirm-btn confirm" type="button" @click="confirmClearQueue">
              确定清空
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { useAudioStore } from '../stores/audio'
import HighlightedText from './HighlightedText.vue'
import PlaybackToolbar from './PlaybackToolbar.vue'
import { shuffleTracks, sortTracks } from '../utils/trackSort'
import { useSearchHighlight } from '../composables/useSearchHighlight'
import { useDragSort } from '../composables/useDragSort'

const audioStore = useAudioStore()
const { searchKeyword } = useSearchHighlight()

const playQueue = computed(() => audioStore.playQueue)
const sortMode = ref('default')
const sortedPlayQueue = computed(() => sortTracks(playQueue.value, sortMode.value))

const queueListRef = ref(null)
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
  containerRef: queueListRef,
  itemSelector: '.queue-item',
  interactiveSelector:
    'button, a, input, textarea, select, label, [data-no-drag-sort], .queue-actions',
  canStart: () => sortMode.value === 'default',
  setCursor: true,
  onDrop: (fromIndex, toIndex) => {
    audioStore.moveQueueItem(fromIndex, toIndex)
  },
})

const realQueueIndex = (item, fallbackIndex = -1) => {
  const index = audioStore.playQueue.indexOf(item)
  if (index >= 0) {
    return index
  }
  return sortMode.value === 'default' ? fallbackIndex : -1
}

const playItem = async (index, item) => {
  const queueIndex = realQueueIndex(item, index)
  if (queueIndex >= 0) {
    audioStore.playQueue.splice(queueIndex, 1)
    persistQueue()
  }
  await audioStore.playAudio(item)
}

const playNextItem = (item) => {
  audioStore.addToQueueNext(item)
}

const removeItem = (index, item) => {
  audioStore.removeFromQueue(realQueueIndex(item, index))
}

const getTrackId = (track) => {
  if (!track) return ''
  const raw = track.id ?? track.audioId ?? track.bvid ?? ''
  return raw === '' ? '' : String(raw)
}

const isCurrentItem = (item) => {
  const currentId = getTrackId(audioStore.currentAudio)
  return Boolean(currentId) && getTrackId(item) === currentId
}

const persistQueue = () => {
  if (typeof audioStore.persistPlayQueue === 'function') {
    audioStore.persistPlayQueue()
  }
}

const playAll = async () => {
  const first = sortedPlayQueue.value[0]
  if (!first) {
    return
  }
  const queueIndex = realQueueIndex(first, 0)
  if (queueIndex >= 0) {
    audioStore.playQueue.splice(queueIndex, 1)
    persistQueue()
  }
  await audioStore.playAudio(first)
}

const handleShufflePlay = async () => {
  const first = shuffleTracks(sortedPlayQueue.value)[0]
  if (!first) {
    return
  }
  const queueIndex = realQueueIndex(first, 0)
  if (queueIndex >= 0) {
    audioStore.playQueue.splice(queueIndex, 1)
    persistQueue()
  }
  await audioStore.playAudio(first)
}

const handleSortModeChange = (nextSort) => {
  sortMode.value = nextSort
}

const askClearQueue = () => {
  if (playQueue.value.length === 0) {
    return
  }
  showClearConfirm.value = true
}

const cancelClearQueue = () => {
  showClearConfirm.value = false
}

const confirmClearQueue = () => {
  audioStore.clearQueue()
  showClearConfirm.value = false
}
</script>

<style scoped>
.play-queue {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.queue-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 16px;
  flex-shrink: 0;
  gap: 12px;
}

.queue-summary {
  font-size: 13px;
  color: var(--text-secondary);
}

.queue-summary-text {
  display: inline-flex;
  align-items: center;
  margin-right: 4px;
  font-size: 13px;
  color: var(--text-secondary);
}

.queue-content {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.queue-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0 4px;
  cursor: grab;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  overscroll-behavior: contain;
}

.queue-list:active {
  cursor: grabbing;
}

.queue-list::-webkit-scrollbar {
  display: none;
}

.queue-list {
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
  width: 72px;
  flex-shrink: 0;
  text-align: right;
}

.queue-item {
  display: flex;
  align-items: center;
  border-radius: 8px;
  margin-bottom: 4px;
  cursor: pointer;
  transition: background 0.2s ease;
  position: relative;
  padding: 2px 0;
}

.queue-item:last-child {
  margin-bottom: 0;
}

.queue-item:hover {
  background-color: var(--surface-2);
}

.queue-item.active {
  background: rgba(14, 165, 233, 0.15);
  border-left: 3px solid var(--primary);
  padding-left: 5px;
}

.queue-item.active .queue-track-title {
  color: var(--primary);
}

.queue-current-icon {
  color: var(--primary);
  flex-shrink: 0;
  margin-right: 2px;
}

.queue-item.sort-dragging {
  opacity: 0.5;
  transform: scale(1.02);
  z-index: 100;
  cursor: grabbing !important;
  pointer-events: none;
  background: var(--surface-3);
}

.queue-item.sort-over {
  border-top: 2px solid var(--primary);
}

.queue-track-info {
  flex: 2;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}

.queue-track-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-artist-info {
  flex: 1;
  min-width: 0;
}

.queue-track-artist {
  font-size: 13px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 72px;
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
  background: var(--surface-3);
}

.queue-hint {
  flex-shrink: 0;
  padding: 10px 4px 2px;
  font-size: 12px;
  color: var(--text-muted);
  text-align: center;
}

.empty-queue {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  gap: 10px;
  padding: 40px 20px;
  text-align: center;
}

.empty-icon {
  opacity: 0.4;
}

.empty-queue p {
  margin: 0;
  font-size: 16px;
}

.empty-queue .hint {
  font-size: 13px;
  opacity: 0.75;
  max-width: 320px;
  line-height: 1.5;
}

@media (max-width: 768px) {
  .queue-header {
    padding-bottom: 12px;
  }

  .queue-track-title {
    font-size: 14px;
  }

  .queue-track-artist {
    font-size: 12px;
  }

  .queue-actions {
    width: 64px;
  }

  .action-btn {
    width: 32px;
    height: 32px;
  }
}
</style>
