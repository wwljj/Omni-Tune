<template>
  <div class="playlist-manager">
    <div class="playlist-header">
      <div class="playlist-header-title">
        <h3>我的歌单</h3>
        <span class="playlist-header-count">共 {{ playlists.length }} 个</span>
      </div>
      <div class="playlist-header-actions">
        <button class="toolbar-chip" type="button" @click="openImportPlaylistModal">
          <Icon icon="mdi:import" width="16" height="16" />
          <span>导入歌单</span>
        </button>
        <button class="toolbar-btn primary" type="button" @click="showCreateModal = true">
          <Icon icon="mdi:playlist-plus" width="16" height="16" />
          <span>新建歌单</span>
        </button>
      </div>
    </div>

    <div class="playlist-content" ref="playlistScrollContainer">
      <div v-if="playlists.length === 0" class="empty-state">
        <Icon icon="mdi:playlist-music" width="64" height="64" class="empty-icon" />
        <p>暂无歌单</p>
        <p class="hint">点击上方「新建歌单」创建你的第一个歌单</p>
      </div>

      <div v-else class="playlist-list">
        <TransitionGroup
          name="playlist"
          tag="div"
          class="playlist-list-inner"
          :class="{ 'is-reordering': draggingPlaylistId !== null }"
        >
          <div
            v-for="(playlist, index) in playlists"
            :key="playlist.id || playlist._id"
            class="playlist-item"
            :class="{ dragging: draggingPlaylistId === (playlist.id || playlist._id) }"
            :style="getPlaylistItemStyle(playlist, index)"
            @click="handlePlaylistItemClick(playlist)"
          >
            <div
              class="drag-handle"
              @pointerdown="handlePlaylistDragStart($event, index, playlist.id || playlist._id)"
              @click.stop
              title="拖拽排序"
            >
              <Icon icon="mdi:drag-vertical" width="20" height="20" />
            </div>
            <div class="playlist-cover">
              <img
                v-if="playlist.cover || (playlist.tracks && playlist.tracks.length > 0)"
                :src="
                  getProxyUrl(playlist.cover || (playlist.tracks[0] && playlist.tracks[0].cover))
                "
                :alt="playlist.name"
                class="cover-image"
                loading="lazy"
                referrerpolicy="no-referrer"
                decoding="async"
              />
              <Icon v-else icon="mdi:music-note" width="24" height="24" />
            </div>
            <div class="playlist-info">
              <h4 class="playlist-name">{{ playlist.name }}</h4>
              <p class="playlist-count">{{ playlist.tracks.length }} 首</p>
            </div>
            <div class="playlist-actions">
              <button
                class="action-btn"
                @click.stop="openEditPlaylistModal(playlist)"
                title="编辑"
                aria-label="编辑"
              >
                <Icon icon="mdi:pencil" width="18" height="18" />
              </button>
              <button
                class="action-btn delete"
                @click.stop="deletePlaylist(playlist.id || playlist._id)"
                title="删除"
                aria-label="删除"
              >
                <Icon icon="mdi:delete" width="18" height="18" />
              </button>
            </div>
          </div>
        </TransitionGroup>
      </div>
    </div>

    <div v-if="currentPlaylist" class="playlist-detail" ref="detailScrollContainer">
      <div class="detail-header">
        <div class="detail-header-bar">
          <button class="back-btn" @click="currentPlaylist = null" aria-label="返回歌单列表">
            <Icon icon="mdi:arrow-left" width="20" height="20" />
            <span>返回</span>
          </button>
        </div>

        <div class="detail-hero">
          <div class="detail-cover">
            <img
              v-if="
                currentPlaylist.cover ||
                (currentPlaylist.tracks && currentPlaylist.tracks.length > 0)
              "
              :src="
                getProxyUrl(
                  currentPlaylist.cover ||
                    (currentPlaylist.tracks[0] && currentPlaylist.tracks[0].cover)
                )
              "
              :alt="currentPlaylist.name"
              class="detail-cover-image"
              loading="lazy"
              referrerpolicy="no-referrer"
              decoding="async"
            />
            <Icon v-else icon="mdi:music-note" width="56" height="56" />
          </div>
          <div class="detail-info">
            <h3>{{ currentPlaylist.name }}</h3>
            <p class="detail-meta">
              {{ currentPlaylist.tracks.length }} 首歌曲
              <span v-if="playlistDurationText"> · {{ playlistDurationText }}</span>
            </p>
            <p v-if="currentPlaylist.description" class="detail-description">
              {{ currentPlaylist.description }}
            </p>
          </div>
        </div>
      </div>

      <div class="detail-toolbar">
        <div class="detail-toolbar-primary">
          <button
            class="toolbar-btn primary"
            type="button"
            :disabled="currentPlaylist.tracks.length === 0"
            @click="playAll"
          >
            <Icon icon="mdi:play" width="18" height="18" />
            <span>播放全部</span>
          </button>
          <button
            class="toolbar-btn"
            type="button"
            :disabled="currentPlaylist.tracks.length === 0"
            @click="handleShufflePlay"
          >
            <Icon icon="mdi:shuffle" width="18" height="18" />
            <span>随机播放</span>
          </button>
          <label class="detail-sort">
            <span class="detail-sort-label">排序</span>
            <select
              :value="sortMode"
              aria-label="列表排序"
              @change="handleSortModeChange($event.target.value)"
            >
              <option v-for="option in trackSortOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>
        </div>

        <div class="detail-toolbar-secondary">
          <button class="detail-chip" type="button" @click="openEditPlaylistModal(currentPlaylist)">
            <Icon icon="mdi:pencil" width="16" height="16" />
            <span>编辑歌单</span>
          </button>
          <button
            v-if="currentPlaylist.tracks.length > 0"
            class="detail-chip"
            type="button"
            @click="shareCurrentPlaylist"
          >
            <Icon icon="mdi:share-variant" width="16" height="16" />
            <span>分享歌单</span>
          </button>
          <button
            v-if="currentPlaylist.tracks.length > 0"
            class="detail-chip"
            :class="{ active: isSelectMode }"
            type="button"
            @click="toggleSelectMode"
          >
            <Icon
              :icon="isSelectMode ? 'mdi:close' : 'mdi:checkbox-multiple-marked-outline'"
              width="16"
              height="16"
            />
            <span>{{ isSelectMode ? '取消选择' : '批量选择' }}</span>
          </button>
        </div>
      </div>

      <transition name="fade">
        <div v-if="isSelectMode" class="batch-actions">
          <button class="btn btn-outline" @click="toggleSelectAll">
            {{ isAllSelected ? '取消全选' : '全选' }}
          </button>
          <button
            class="btn btn-outline"
            @click="showBatchRemoveConfirm = true"
            :disabled="selectedIds.length === 0"
          >
            删除
          </button>
          <button
            class="btn btn-outline"
            @click="batchAddToPlaylist"
            :disabled="selectedIds.length === 0"
          >
            添加到歌单
          </button>
          <button
            class="btn btn-outline"
            @click="batchMoveToPlaylist"
            :disabled="selectedIds.length === 0"
          >
            移动到歌单
          </button>
        </div>
      </transition>

      <div v-if="currentPlaylist.tracks.length === 0" class="empty-state detail-empty-state">
        <p>歌单为空</p>
        <p class="hint">在搜索结果中点击"更多"按钮，选择"添加到歌单"</p>
      </div>

      <div v-else class="detail-track-section">
        <div class="list-header">
          <div class="header-checkbox"></div>
          <div class="header-song">歌曲</div>
          <div class="header-artist">作者</div>
          <div class="header-actions">操作</div>
        </div>
        <div
          class="track-list"
          ref="trackListRef"
          @mousemove="handleContainerMouseMove"
          @mouseup="handleContainerMouseUp"
          @mouseleave="handleContainerMouseUp"
          @touchmove="handleContainerTouchMove"
          @touchend="handleContainerMouseUp"
        >
          <div
            v-for="(track, index) in sortedPlaylistTracks"
            :key="track.id"
            class="track-item"
            :class="{
              selected: selectedIds.includes(track.id),
              active: audioStore.currentAudio?.id === track.id,
              'sort-dragging': dragSortIndex === index,
              'sort-over': overSortIndex === index && dragSortIndex !== null,
            }"
            @mousedown="handleDragSortMouseDown(index, $event)"
            @touchstart="handleDragSortMouseDown(index, $event)"
            @click="isSelectMode ? toggleSelect(track.id) : !hasTriggeredDrag && playTrack(track)"
          >
            <div v-if="isSelectMode" class="item-checkbox" @click.stop="toggleSelect(track.id)">
              <Icon
                :icon="
                  selectedIds.includes(track.id)
                    ? 'mdi:checkbox-marked'
                    : 'mdi:checkbox-blank-outline'
                "
                width="20"
                height="20"
              />
            </div>
            <div class="track-info">
              <HighlightedText class="track-title" :title="track.title" :text="track.title" />
            </div>
            <div class="track-artist-cell">
              <div class="track-artist" :title="track.artist">{{ track.artist }}</div>
            </div>
            <div class="track-actions">
              <button
                class="action-btn favorite-btn"
                :class="{ active: isFavorite(track.id) }"
                @click.stop="toggleFavorite(track)"
                :title="isFavorite(track.id) ? '取消收藏' : '收藏'"
                :aria-label="isFavorite(track.id) ? '取消收藏' : '收藏'"
              >
                <Icon
                  :icon="isFavorite(track.id) ? 'mdi:heart' : 'mdi:heart-outline'"
                  width="16"
                  height="16"
                />
              </button>
              <TrackActionMenu
                :items="playlistTrackMenuItems"
                @select="(action) => handleTrackMenuSelect(track, action)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showCreateModal" class="modal-overlay" @click="showCreateModal = false">
      <div class="modal" @click.stop>
        <h3>新建歌单</h3>
        <input
          v-model="newPlaylistName"
          class="input"
          placeholder="输入歌单名称"
          @keyup.enter="createPlaylist"
        />
        <div class="modal-actions">
          <button class="btn cancel" @click="showCreateModal = false">取消</button>
          <button class="btn confirm" @click="createPlaylist">创建</button>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showEditModal" class="modal-overlay" @click="cancelEditPlaylist">
        <div class="modal playlist-edit-modal" @click.stop>
          <h3>编辑歌单</h3>
          <input
            v-model="editPlaylistName"
            class="input"
            placeholder="歌单名称"
            maxlength="60"
            @keyup.enter="saveEditPlaylist"
          />
          <textarea
            v-model="editPlaylistDescription"
            class="playlist-edit-textarea"
            rows="3"
            maxlength="300"
            placeholder="歌单描述（可选，最多 300 字）"
          ></textarea>
          <div class="playlist-edit-cover">
            <div class="playlist-edit-cover-preview">
              <img
                v-if="editPlaylistCoverPreview"
                :src="editPlaylistCoverPreview"
                alt="歌单封面预览"
                referrerpolicy="no-referrer"
                decoding="async"
              />
              <Icon v-else icon="mdi:music-note" width="48" height="48" />
            </div>
            <div class="playlist-edit-cover-fields">
              <input
                v-model="editPlaylistCover"
                class="input playlist-edit-cover-input"
                placeholder="封面图片地址（https://...，留空沿用曲目封面）"
                @keyup.enter="saveEditPlaylist"
              />
              <button
                v-if="editPlaylistCover"
                type="button"
                class="btn btn-outline playlist-edit-cover-clear"
                @click="editPlaylistCover = ''"
              >
                清空封面
              </button>
            </div>
          </div>
          <div v-if="editPlaylistCoverCandidates.length > 0" class="playlist-cover-candidates">
            <span class="playlist-cover-candidates-label">或从曲目中选封面：</span>
            <div class="playlist-cover-candidates-list">
              <button
                v-for="candidate in editPlaylistCoverCandidates"
                :key="candidate.url"
                type="button"
                class="playlist-cover-candidate"
                :class="{ active: editPlaylistCover === candidate.url }"
                :aria-label="`使用曲目封面：${candidate.title || '未命名曲目'}`"
                :title="candidate.title || ''"
                @click="selectPlaylistCoverCandidate(candidate.url)"
              >
                <img
                  :src="getProxyUrl(candidate.url)"
                  alt=""
                  referrerpolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                />
              </button>
            </div>
          </div>
          <p v-if="editPlaylistCoverError" class="playlist-edit-error">
            {{ editPlaylistCoverError }}
          </p>
          <div class="modal-actions">
            <button class="btn cancel" @click="cancelEditPlaylist">取消</button>
            <button class="btn confirm" @click="saveEditPlaylist">保存</button>
          </div>
        </div>
      </div>
    </Teleport>

    <TitleEditModal
      :visible="showEditTrackTitleModal"
      v-model="editTrackTitle"
      title="修改歌曲标题"
      placeholder="输入新的歌曲标题"
      @update:visible="(value) => !value && cancelEditTrackTitle()"
      @confirm="saveTrackTitle"
    />

    <Teleport to="body">
      <div v-if="showImportPlaylistModal" class="modal-overlay" @click="closeImportPlaylistModal">
        <div class="modal import-playlist-modal" @click.stop>
          <h3>导入歌单</h3>
          <p class="import-playlist-hint">粘贴分享文本（从其他设备或其他歌单分享得到的文本）</p>
          <textarea
            v-model="importPlaylistText"
            class="import-playlist-textarea"
            rows="8"
            placeholder="粘贴歌单分享文本"
          ></textarea>
          <div class="modal-actions">
            <button class="btn cancel" @click="closeImportPlaylistModal">取消</button>
            <button
              class="btn confirm"
              :disabled="!importPlaylistText.trim()"
              @click="importPlaylist"
            >
              导入
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="showMoveToPlaylistModal"
        class="modal-overlay"
        @click="showMoveToPlaylistModal = false"
      >
        <div class="modal playlist-select-modal" @click.stop>
          <h3>选择目标歌单</h3>
          <div class="playlist-select-list">
            <div
              v-for="playlist in playlists.filter((p) => p.id !== currentPlaylist?.id)"
              :key="playlist.id"
              class="playlist-select-item"
              @click="moveToPlaylist(playlist.id)"
            >
              <div class="playlist-select-name">{{ playlist.name }}</div>
              <div class="playlist-select-count">{{ playlist.tracks.length }} 首</div>
            </div>
            <div
              v-if="playlists.filter((p) => p.id !== currentPlaylist?.id).length === 0"
              class="empty-state"
            >
              <p>暂无其他歌单</p>
              <p class="hint">请先创建新歌单</p>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn cancel" @click="showMoveToPlaylistModal = false">取消</button>
          </div>
        </div>
      </div>

      <div v-if="showBatchRemoveConfirm" class="modal-overlay" @click="cancelBatchRemove">
        <div class="modal" @click.stop>
          <h3>确认删除</h3>
          <div class="confirm-modal-content">
            确定要从歌单中移除选中的 {{ selectedIds.length }} 首歌曲吗？
          </div>
          <div class="modal-actions">
            <button class="btn cancel" @click="cancelBatchRemove">取消</button>
            <button class="btn confirm" @click="confirmBatchRemove">确定删除</button>
          </div>
        </div>
      </div>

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
                @click="handleAddToPlaylist(playlist.id)"
              >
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
import { ref, inject, computed, watch, onUnmounted } from 'vue'
import { useAudioStore } from '../stores/audio'
import { Icon } from '@iconify/vue/offline'
import userDataApi from '../api/userData'
import HighlightedText from './HighlightedText.vue'
import TrackActionMenu from './TrackActionMenu.vue'
import TitleEditModal from './TitleEditModal.vue'
import { getProxyUrl } from '../utils/media'
import { useTrackActions } from '../composables/useTrackActions'
import { useDragSort } from '../composables/useDragSort'
import { computeReorderShifts, reorderByDrop, resolveDropIndex } from '../utils/listReorder'
import { usePlaybackSortOrder } from '../composables/usePlaybackSortOrder'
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
import { shuffleTracks, sortTracks, TRACK_SORT_OPTIONS } from '../utils/trackSort'
import { hasStoredUserInfo } from '../utils/userInfoStorage'
import { copyTextToClipboard } from '../utils/clipboard'
import {
  buildPlaylistSharePayload,
  createPlaylistFromSharePayload,
  normalizePlaylistCover,
  normalizePlaylistDescription,
  parsePlaylistShareText,
  serializePlaylistShare,
  summarizePlaylistSharePayload,
} from '../utils/playlistShare'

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
const {
  handleDragSortMouseDown,
  handleContainerMouseMove,
  handleContainerTouchMove,
  handleContainerMouseUp,
  dragSortIndex,
  overSortIndex,
  hasTriggeredDrag,
} = useDragSort({
  containerRef: trackListRef,
  itemSelector: '.track-item',
  interactiveSelector:
    'button, a, input, textarea, select, label, [data-no-drag-sort], .item-checkbox, .track-actions',
  canStart: () => sortMode.value === 'default',
  live: true,
  triggerOnLongPress: true,
  onLiveReorder: (fromIndex, toIndex) => {
    const tracks = currentPlaylist.value?.tracks
    if (!Array.isArray(tracks)) return
    const draggedItem = tracks[fromIndex]
    tracks.splice(fromIndex, 1)
    tracks.splice(toIndex, 0, draggedItem)
  },
})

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
      tracks: currentPlaylist.value.tracks.filter((t) => !selectedIds.value.includes(t.id)),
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
      toastInfo(tracksToAdd.length > 1 ? '选中的歌曲都已在歌单中' : '这首歌已在歌单中')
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

  const tracks = currentPlaylist.value.tracks.filter((t) => selectedIds.value.includes(t.id))
  selectedTracksForPlaylist.value = tracks
  showAddToPlaylistMenu.value = true
}

const batchMoveToPlaylist = () => {
  if (selectedIds.value.length === 0) return

  const tracks = currentPlaylist.value.tracks.filter((t) => selectedIds.value.includes(t.id))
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
    toastInfo(selectedTrackCount > 1 ? '选中的歌曲都已在目标歌单中' : '这首歌已在目标歌单中')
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

const showCreateModal = ref(false)
const newPlaylistName = ref('')
const showImportPlaylistModal = ref(false)
const importPlaylistText = ref('')
const currentPlaylist = ref(null)
const sortMode = ref('default')
const trackSortOptions = TRACK_SORT_OPTIONS
const sortedPlaylistTracks = computed(() => {
  const tracks = currentPlaylist.value?.tracks
  if (!Array.isArray(tracks)) {
    return []
  }
  return sortTracks(tracks, sortMode.value)
})
const playlistDurationText = computed(() => {
  const tracks = currentPlaylist.value?.tracks
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return ''
  }
  const totalSeconds = tracks.reduce((sum, track) => sum + (Number(track?.duration) || 0), 0)
  if (totalSeconds <= 0) {
    return ''
  }
  const minutes = Math.round(totalSeconds / 60)
  if (minutes < 60) {
    return `${Math.max(1, minutes)} 分钟`
  }
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`
})
const { handleSortModeChange } = usePlaybackSortOrder(
  sortMode,
  (mode) => sortTracks(currentPlaylist.value?.tracks || [], mode),
  audioStore
)
const showEditModal = ref(false)
const editPlaylistName = ref('')
const editPlaylistDescription = ref('')
const editPlaylistCover = ref('')
const editPlaylistCoverError = ref('')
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
const editingPlaylistId = ref(null)
const playlistTrackMenuItems = [
  { key: 'next', label: '下一首播放', icon: 'mdi:playlist-play' },
  { key: 'queue', label: '添加到队列', icon: 'mdi:playlist-music' },
  { key: 'copy', label: '复制链接', icon: 'mdi:link-variant' },
  { key: 'rename', label: '修改标题', icon: 'mdi:pencil' },
  { key: 'divider-remove', divider: true },
  { key: 'remove', label: '从歌单移除', icon: 'mdi:close', danger: true },
]

// 歌单列表拖拽排序（指针跟随 + 其余项让位，松手才提交顺序）
const draggingPlaylistId = ref(null)
const dragStartIndex = ref(-1)
const dragDropIndex = ref(-1)
const dragOffsetPx = ref(0)
let playlistDragStartClientY = 0
let playlistDragPointerId = null
let playlistDragHandleEl = null
let playlistItemSlots = []
let playlistDragFinalized = true
let suppressPlaylistClick = false
let suppressPlaylistClickTimer = null

const measurePlaylistItemSlots = () => {
  const container = playlistScrollContainer.value
  if (!container) {
    return []
  }
  const containerRect = container.getBoundingClientRect()
  const items = Array.from(container.querySelectorAll('.playlist-item'))
  return items.map((el) => {
    const rect = el.getBoundingClientRect()
    return {
      top: Math.round(rect.top - containerRect.top + container.scrollTop),
      height: Math.round(rect.height),
    }
  })
}

const getPlaylistItemStyle = (playlist, index) => {
  const playlistId = playlist.id || playlist._id
  if (draggingPlaylistId.value === null) {
    return {}
  }
  if (draggingPlaylistId.value === playlistId) {
    return {
      transform: `translate3d(0, ${dragOffsetPx.value}px, 0) scale(1.03)`,
      zIndex: 20,
      position: 'relative',
    }
  }
  const shifts = computeReorderShifts(playlistItemSlots, dragStartIndex.value, dragDropIndex.value)
  const shift = shifts[index] || 0
  if (!shift) {
    return { transform: 'translate3d(0, 0, 0)' }
  }
  return { transform: `translate3d(0, ${shift}px, 0)` }
}

const handlePlaylistDragMove = (event) => {
  if (draggingPlaylistId.value === null || event.pointerId !== playlistDragPointerId) {
    return
  }
  const fromIndex = dragStartIndex.value
  const startSlot = playlistItemSlots[fromIndex]
  if (!startSlot) {
    return
  }
  dragOffsetPx.value = Math.round(event.clientY - playlistDragStartClientY)
  const centerY = startSlot.top + startSlot.height / 2 + dragOffsetPx.value
  const nextDropIndex = resolveDropIndex(centerY, playlistItemSlots)
  if (nextDropIndex >= 0 && nextDropIndex !== dragDropIndex.value) {
    dragDropIndex.value = nextDropIndex
  }
}

const cleanupPlaylistDrag = () => {
  window.removeEventListener('pointermove', handlePlaylistDragMove)
  window.removeEventListener('pointerup', handlePlaylistDragEnd)
  window.removeEventListener('pointercancel', handlePlaylistDragEnd)
  if (playlistDragHandleEl && playlistDragPointerId !== null) {
    try {
      playlistDragHandleEl.releasePointerCapture?.(playlistDragPointerId)
    } catch {
      // 指针可能已释放，忽略
    }
  }
  playlistDragHandleEl = null
  playlistDragPointerId = null
}

const handlePlaylistDragEnd = (event) => {
  if (playlistDragFinalized || draggingPlaylistId.value === null) {
    return
  }
  if (event && event.pointerId !== undefined && event.pointerId !== playlistDragPointerId) {
    return
  }
  playlistDragFinalized = true
  cleanupPlaylistDrag()

  const fromIndex = dragStartIndex.value
  const toIndex = dragDropIndex.value
  const moved = fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex

  // 拖动结束后短时间内忽略点击，避免误触进入歌单
  suppressPlaylistClick = true
  if (suppressPlaylistClickTimer) {
    clearTimeout(suppressPlaylistClickTimer)
  }
  suppressPlaylistClickTimer = setTimeout(() => {
    suppressPlaylistClick = false
    suppressPlaylistClickTimer = null
  }, 120)

  draggingPlaylistId.value = null
  dragStartIndex.value = -1
  dragDropIndex.value = -1
  dragOffsetPx.value = 0

  if (moved) {
    playlists.value = reorderByDrop(playlists.value, fromIndex, toIndex)
    void savePlaylists()
  }
}

const handlePlaylistDragStart = (event, index, id) => {
  if (draggingPlaylistId.value !== null) {
    return
  }
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return
  }
  event.preventDefault()
  event.stopPropagation()

  playlistItemSlots = measurePlaylistItemSlots()
  if (playlistItemSlots.length !== playlists.value.length) {
    return
  }

  playlistDragStartClientY = event.clientY
  playlistDragPointerId = event.pointerId
  playlistDragHandleEl = event.currentTarget
  playlistDragFinalized = false

  dragStartIndex.value = index
  dragDropIndex.value = index
  dragOffsetPx.value = 0
  draggingPlaylistId.value = id

  try {
    event.currentTarget?.setPointerCapture?.(event.pointerId)
  } catch {
    // 某些浏览器不支持，忽略
  }
  window.addEventListener('pointermove', handlePlaylistDragMove)
  window.addEventListener('pointerup', handlePlaylistDragEnd)
  window.addEventListener('pointercancel', handlePlaylistDragEnd)
}

const handlePlaylistItemClick = (playlist) => {
  if (suppressPlaylistClick) {
    return
  }
  openPlaylist(playlist)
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

  await userDataApi.updatePlaylists(playlists.value, { mergeWithCloud }).catch(() => undefined)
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

const openImportPlaylistModal = () => {
  importPlaylistText.value = ''
  showImportPlaylistModal.value = true
}

const closeImportPlaylistModal = () => {
  showImportPlaylistModal.value = false
  importPlaylistText.value = ''
}

const importPlaylist = async () => {
  const parsed = parsePlaylistShareText(importPlaylistText.value)
  if (!parsed.ok) {
    toastWarning(parsed.error || '歌单分享文本无效')
    return
  }

  await refreshCloudState()

  const playlist = createPlaylistFromSharePayload(parsed.payload, playlists.value)
  const summary = summarizePlaylistSharePayload(parsed.payload)

  playlists.value.unshift(playlist)
  await savePlaylists({ mergeWithCloud: false })
  closeImportPlaylistModal()
  toastSuccess(`已导入歌单「${playlist.name}」（${summary.trackCount} 首）`)
}

const shareCurrentPlaylist = async () => {
  if (!currentPlaylist.value) {
    return
  }

  const payload = buildPlaylistSharePayload(currentPlaylist.value)
  const summary = summarizePlaylistSharePayload(payload)

  try {
    await copyTextToClipboard(serializePlaylistShare(payload))
    toastSuccess(`已复制歌单「${summary.name}」分享文本（${summary.trackCount} 首）`)
  } catch (error) {
    toastWarning(error?.message || '复制分享文本失败')
  }
}

const openEditPlaylistModal = (playlist) => {
  editingPlaylistId.value = playlist.id
  editPlaylistName.value = playlist.name || ''
  editPlaylistDescription.value = playlist.description || ''
  editPlaylistCover.value = playlist.cover || ''
  editPlaylistCoverError.value = ''
  showEditModal.value = true
}

const editPlaylistCoverPreview = computed(() => {
  const normalized = normalizePlaylistCover(editPlaylistCover.value)
  if (normalized) return getProxyUrl(normalized)
  const playlist = playlists.value.find((p) => p.id === editingPlaylistId.value)
  const fallbackCover = playlist?.tracks?.[0]?.cover || ''
  return fallbackCover ? getProxyUrl(fallbackCover) : ''
})

const editPlaylistCoverCandidates = computed(() => {
  const playlist = playlists.value.find((p) => p.id === editingPlaylistId.value)
  const tracks = Array.isArray(playlist?.tracks) ? playlist.tracks : []
  const seen = new Set()
  const candidates = []
  tracks.forEach((track) => {
    const url = String(track?.cover || '').trim()
    if (!url || seen.has(url)) return
    seen.add(url)
    candidates.push({ url, title: track?.title || '' })
  })
  return candidates.slice(0, 8)
})

const selectPlaylistCoverCandidate = (url) => {
  editPlaylistCover.value = url
  editPlaylistCoverError.value = ''
}

const cancelEditPlaylist = () => {
  showEditModal.value = false
  editPlaylistName.value = ''
  editPlaylistDescription.value = ''
  editPlaylistCover.value = ''
  editPlaylistCoverError.value = ''
  editingPlaylistId.value = null
}

const saveEditPlaylist = async () => {
  if (!editPlaylistName.value.trim()) {
    toastWarning('请输入歌单名称')
    return
  }

  const coverText = editPlaylistCover.value.trim()
  const normalizedCover = normalizePlaylistCover(coverText)
  if (coverText && !normalizedCover) {
    editPlaylistCoverError.value = '请输入有效的图片地址（https:// 开头）'
    return
  }
  editPlaylistCoverError.value = ''

  await refreshCloudState()

  const playlist = playlists.value.find((p) => p.id === editingPlaylistId.value)
  if (playlist) {
    replacePlaylist(
      touchPlaylist(playlist, {
        name: editPlaylistName.value.trim(),
        description: normalizePlaylistDescription(editPlaylistDescription.value),
        cover: normalizedCover,
      })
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

  playlists.value = playlists.value.filter((p) => (p.id || p._id) !== playlistId)
  writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)
  markItemDeleted('playlists', playlistId)

  if ((currentPlaylist.value?.id || currentPlaylist.value?._id) === playlistId) {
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
      const updatedPlaylist = newPlaylists.find((p) => (p.id || p._id) === playlistId)
      if (updatedPlaylist) {
        currentPlaylist.value = updatedPlaylist
      }
    }
  },
  { deep: true }
)

onUnmounted(() => {
  setPlaylistDetailVisible(false)
  cleanupPlaylistDrag()
  if (suppressPlaylistClickTimer) {
    clearTimeout(suppressPlaylistClickTimer)
  }
})

const playTrack = (track) => {
  if (currentPlaylist.value?.tracks) {
    audioStore.setPlaylist(sortedPlaylistTracks.value)
  }
  audioStore.playAudio(track)
}

const playAll = () => {
  if (currentPlaylist.value.tracks.length > 0) {
    audioStore.setPlaylist(sortedPlaylistTracks.value)
    audioStore.playAudio(sortedPlaylistTracks.value[0])
  }
}

const handleShufflePlay = () => {
  const list = shuffleTracks(sortedPlaylistTracks.value)
  if (!list.length) {
    return
  }
  audioStore.setPlaylist(list)
  audioStore.playAudio(list[0])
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
    const playlist = playlists.value.find((item) => (item.id || item._id) === playlistId)

    if (!playlist) {
      throw new Error('歌单不存在或已被删除')
    }

    const targetTrack = playlist.tracks.find((item) => String(item.id) === editingTrackId.value)

    if (!targetTrack) {
      throw new Error('歌曲不存在或已被移除')
    }

    if ((targetTrack.title || '').trim() === nextTitle) {
      cancelEditTrackTitle()
      return
    }

    const nextTracks = playlist.tracks.map((item) =>
      String(item.id) === editingTrackId.value ? { ...item, title: nextTitle } : item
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

  const nextTracks = currentPlaylist.value.tracks.filter((t) => t.id !== trackId)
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
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 0 14px;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.playlist-header-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.playlist-header-count {
  font-size: 13px;
  color: var(--text-muted);
}

.playlist-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.create-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.import-playlist-modal {
  max-width: min(520px, 92vw);
}

.import-playlist-hint {
  margin: -12px 0 14px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.import-playlist-textarea {
  width: 100%;
  min-height: 150px;
  box-sizing: border-box;
  padding: 12px 14px;
  margin-bottom: 18px;
  border-radius: 12px;
  border: 1px solid rgba(14, 165, 233, 0.3);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.import-playlist-textarea:focus {
  border-color: var(--primary);
  background: var(--surface-3);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
}

.import-playlist-textarea::placeholder {
  color: var(--text-muted);
}

.detail-description {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.playlist-edit-modal {
  max-width: min(560px, 92vw);
}

.playlist-edit-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 84px;
  padding: 12px 14px;
  margin: -12px 0 18px;
  border-radius: 12px;
  border: 1px solid rgba(14, 165, 233, 0.3);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 14px;
  font-family: inherit;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.playlist-edit-textarea:focus {
  border-color: var(--primary);
  background: var(--surface-3);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
}

.playlist-edit-textarea::placeholder {
  color: var(--text-muted);
}

.playlist-edit-cover {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
}

.playlist-edit-cover-preview {
  width: 64px;
  height: 64px;
  flex-shrink: 0;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-muted);
}

.playlist-edit-cover-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.playlist-edit-cover-fields {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.playlist-edit-cover-input {
  margin-bottom: 0;
}

.playlist-edit-cover-clear {
  align-self: flex-start;
  padding: 6px 12px;
  font-size: 13px;
}

.playlist-cover-candidates {
  margin-bottom: 14px;
}

.playlist-cover-candidates-label {
  display: block;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--text-muted);
}

.playlist-cover-candidates-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.playlist-cover-candidate {
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid transparent;
  background: var(--surface-2);
  cursor: pointer;
  flex-shrink: 0;
}

.playlist-cover-candidate img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.playlist-cover-candidate.active {
  border-color: var(--primary);
}

.playlist-edit-error {
  margin: -8px 0 14px;
  font-size: 13px;
  color: #ef4444;
}

.playlist-header h3 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.playlist-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  /* 隐藏滚动条但保留滚动功能 */
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.playlist-content::-webkit-scrollbar {
  display: none;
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
  transition: transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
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
  border-radius: 14px;
  background: var(--surface-1);
  border: 1px solid var(--border-subtle);
  margin-bottom: 4px;
  padding: 10px 12px;
  cursor: pointer;
  transition:
    transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
    background 0.2s ease,
    border-color 0.2s ease;
  user-select: none;
  position: relative;
}

.playlist-item:hover {
  background: var(--surface-2);
  border-color: var(--border-default);
}

.playlist-item.dragging {
  cursor: grabbing;
  transition: none;
  background: var(--surface-2);
  border-color: var(--primary);
  box-shadow: 0 14px 32px rgba(2, 6, 23, 0.28);
}

.playlist-list-inner.is-reordering .playlist-item:not(.dragging) {
  pointer-events: none;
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
  touch-action: none;
  transition:
    background 0.2s ease,
    color 0.2s ease;
  border-radius: 6px;
  background: var(--surface-2);
}

.drag-handle:hover {
  color: var(--primary);
  background: rgba(14, 165, 233, 0.15);
}

.drag-handle:active {
  cursor: grabbing;
}

.playlist-cover {
  width: 56px;
  height: 56px;
  border-radius: 10px;
  background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  flex-shrink: 0;
  overflow: hidden;
  margin-right: 14px;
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
  font-size: 15px;
  font-weight: 600;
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
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.action-btn:hover {
  color: var(--primary);
}

.action-btn.delete {
  color: #dc2626;
}

.action-btn.delete:hover {
  color: #f44336;
}

.action-btn.queue-next,
.action-btn.queue-add {
  color: #0284c7;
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
  background: var(--panel-bg);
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
  padding: calc(14px + var(--safe-area-top)) 20px 16px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex-shrink: 0;
  z-index: 10;
  background: var(--panel-bg-strong);
  backdrop-filter: blur(20px);
}

.detail-header-bar {
  display: flex;
  align-items: center;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px 8px 10px;
  min-height: 36px;
  border-radius: 999px;
  border: 1px solid var(--border-default);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.back-btn:hover {
  background: var(--surface-hover);
}

.detail-hero {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.detail-cover {
  width: 96px;
  height: 96px;
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  flex-shrink: 0;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}

.detail-cover-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-info h3 {
  margin: 0;
  font-size: 22px;
  line-height: 1.3;
  font-weight: 600;
  color: var(--text-primary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.detail-info .detail-meta {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.detail-info .detail-description {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (max-width: 768px) {
  .detail-header {
    padding: calc(10px + var(--safe-area-top)) 16px 14px;
    gap: 12px;
  }

  .detail-hero {
    gap: 14px;
  }

  .detail-cover {
    width: 78px;
    height: 78px;
    border-radius: 12px;
  }

  .detail-info h3 {
    font-size: 19px;
  }
}

@media (max-width: 480px) {
  .detail-info h3 {
    font-size: 17px;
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
    padding: calc(10px + var(--safe-area-top)) 12px 12px;
    gap: 10px;
  }

  .back-btn {
    padding: 7px 12px 7px 8px;
    gap: 4px;
    font-size: 13px;
  }

  .detail-cover {
    width: 64px;
    height: 64px;
    border-radius: 10px;
  }

  .detail-info .detail-meta,
  .detail-info .detail-description {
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
  .detail-hero {
    gap: 10px;
  }

  .detail-cover {
    width: 56px;
    height: 56px;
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

.detail-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 20px 10px;
  flex-shrink: 0;
}

.detail-toolbar-primary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 16px;
  min-height: 40px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.toolbar-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-primary);
}

.toolbar-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.toolbar-btn.primary {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-color: transparent;
  color: var(--text-on-accent);
}

.detail-sort {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-muted);
}

.detail-sort select {
  padding: 8px 10px;
  min-height: 40px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.detail-toolbar-secondary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  min-height: 36px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.detail-chip:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.detail-chip.active {
  border-color: var(--primary);
  color: var(--primary);
  background: rgba(14, 165, 233, 0.12);
}

@media (max-width: 768px) {
  .detail-toolbar {
    padding: 12px 16px 8px;
  }

  .toolbar-btn {
    padding: 8px 14px;
    font-size: 13px;
  }

  .detail-sort {
    font-size: 12px;
  }

  .detail-sort select {
    font-size: 13px;
    padding: 7px 8px;
  }
}

@media (max-width: 480px) {
  .detail-toolbar {
    padding: 10px 12px 8px;
  }

  .detail-toolbar-primary {
    gap: 6px;
  }

  .toolbar-btn {
    padding: 8px 12px;
    min-height: 38px;
    font-size: 12px;
  }

  .detail-sort-label {
    display: none;
  }

  .detail-sort select {
    min-height: 38px;
    padding: 7px 8px;
    font-size: 12px;
  }

  .detail-chip {
    padding: 7px 10px;
    min-height: 34px;
    font-size: 12px;
  }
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
  background-color: var(--surface-2);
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
  border-bottom: 1px solid var(--surface-3);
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
  background: var(--overlay-backdrop);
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
  background: var(--panel-bg-strong);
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
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 15px;
  outline: none;
  margin-bottom: 28px;
  transition: all 0.2s ease;
  box-sizing: border-box;
}

.input:focus {
  border-color: var(--primary);
  background: var(--surface-3);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
}

.input::placeholder {
  color: var(--text-muted);
  opacity: 0.9;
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
  border: 1px solid var(--surface-hover);
  background: var(--surface-3);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
  margin-left: 12px;
}

.batch-select-btn:hover {
  background: var(--surface-hover);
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
  background: var(--surface-3);
  color: var(--text-primary);
  border: 1px solid var(--surface-hover);
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.2s;
  white-space: nowrap;
}

.btn-outline:hover:not(:disabled) {
  background: var(--surface-hover);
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
  border: 1px solid var(--surface-2);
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
  border-bottom: 1px solid var(--surface-2);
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
  background: var(--overlay-backdrop);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.add-to-playlist-modal {
  background: var(--panel-bg);
  backdrop-filter: blur(20px);
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  border: 1px solid var(--surface-3);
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
  border-bottom: 1px solid var(--border-subtle);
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
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.close-btn:hover {
  background: var(--surface-3);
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

.playlist-list .playlist-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.playlist-list .playlist-count {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 2px;
}
</style>
