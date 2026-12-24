<template>
  <div class="app-container" :class="{ 'player-hidden': isPlayerHidden }">
    <router-view />
    <PlayerBar
      :show-mini-lyrics="showMiniLyrics"
      @toggle-lyrics="handleOpenLyricsPage"
      @toggle-song-detail="showSongDetailModal = true"
      @open-history-panel="openHistoryPanel"
      @toggle-mini="showMiniPlayer = !showMiniPlayer"
      @toggle-mini-lyrics="handleToggleMiniLyricsBtn"
      @visibility-change="isPlayerHidden = $event"
    />

    <LyricsPage
      v-if="showLyricsPage"
      :visible="showLyricsPage"
      @close="showLyricsPage = false"
      @toggle-mini-lyrics="handleToggleMiniLyrics"
    />

    <MiniPlayer
      v-if="showMiniPlayer"
      :show-mini-player="showMiniPlayer"
      @close="showMiniPlayer = false"
    />

    <MiniLyrics
      v-if="showMiniLyrics && !isMobileClient"
      :show="showMiniLyrics"
      :lyrics="miniLyricsData.lyrics"
      :font-size="miniLyricsData.fontSize"
      @close="showMiniLyrics = false"
      @open-lyrics-page="handleOpenLyricsPage"
    />
    <Toast />

    <SongDetailModal
      v-if="showSongDetailModal"
      :visible="showSongDetailModal"
      :track="audioStore.currentAudio"
      @close="showSongDetailModal = false"
    />

    <ShortcutsHelpModal />
    <PlayQueuePanel />
    <PlayHistoryPanel />

    <Teleport to="body">
      <div
        v-if="showAddToPlaylistMenu"
        class="add-to-playlist-overlay"
        @click="closeAddToPlaylistMenu"
      >
        <div class="add-to-playlist-modal" @click.stop>
          <div class="modal-header">
            <h3>选择歌单</h3>
            <button class="close-btn" @click="closeAddToPlaylistMenu">
              <Icon icon="mdi:close" width="20" height="20" />
            </button>
          </div>
          <div class="modal-body">
            <div
              v-for="playlist in playlists"
              :key="playlist.id"
              class="playlist-item"
              @click="handleAddToPlaylist(playlist.id)"
            >
              <div class="playlist-icon">
                <Icon icon="mdi:playlist-music" width="24" height="24" />
              </div>
              <div class="playlist-info">
                <div class="playlist-name">{{ playlist.name }}</div>
                <div class="playlist-count">{{ playlist.tracks.length }} 首</div>
              </div>
            </div>
            <div v-if="playlists.length === 0" class="empty-playlists">
              <p>暂无歌单，请先创建歌单</p>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { defineAsyncComponent, provide, ref, watch, computed } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { useAudioStore } from './stores/audio'
import userDataApi from './api/userData'
import { isMobileDevice } from './config/api'
import { usePlaybackShortcuts } from './composables/usePlaybackShortcuts'
import { useCoverAccent } from './composables/useCoverAccent'
import { useHistoryPanel } from './composables/useHistoryPanel'
import { toastInfo, toastSuccess, toastWarning } from './utils/toast'
import { hasSameTrack } from './utils/trackIdentity'
import {
  PLAYLISTS_STORAGE_KEY,
  readScopedStorageItem,
  touchPlaylist,
  writeScopedStorageItem,
} from './utils/syncData'

const PlayerBar = defineAsyncComponent(() => import('./components/PlayerBar.vue'))
const LyricsPage = defineAsyncComponent(() => import('./components/LyricsPage.vue'))
const MiniPlayer = defineAsyncComponent(() => import('./components/MiniPlayer.vue'))
const MiniLyrics = defineAsyncComponent(() => import('./components/MiniLyrics.vue'))
const Toast = defineAsyncComponent(() => import('./components/Toast.vue'))
const SongDetailModal = defineAsyncComponent(() => import('./components/SongDetailModal.vue'))
const ShortcutsHelpModal = defineAsyncComponent(() => import('./components/ShortcutsHelpModal.vue'))
const PlayQueuePanel = defineAsyncComponent(() => import('./components/PlayQueuePanel.vue'))
const PlayHistoryPanel = defineAsyncComponent(() => import('./components/PlayHistoryPanel.vue'))

const audioStore = useAudioStore()
const isMobileClient = typeof window !== 'undefined' && isMobileDevice()

const showMiniPlayer = ref(false)
const isPlayerHidden = ref(false)
const showLyricsPage = ref(false)
const showMiniLyrics = ref(false)
const miniLyricsData = ref({
  lyrics: [],
  fontSize: 18,
})

const showAddToPlaylistMenu = ref(false)
const tracksToAddToPlaylist = ref([])
const playlists = ref([])
const { openHistoryPanel } = useHistoryPanel()
const showSongDetailModal = ref(false)

const loadPlaylists = () => {
  playlists.value = readScopedStorageItem(PLAYLISTS_STORAGE_KEY, [])
}

const openAddToPlaylistMenu = (tracks) => {
  const nextTracks = (Array.isArray(tracks) ? tracks : [tracks]).filter(Boolean)
  if (nextTracks.length === 0) {
    toastInfo('没有可添加的歌曲')
    return
  }
  tracksToAddToPlaylist.value = nextTracks
  loadPlaylists()
  showAddToPlaylistMenu.value = true
}

const closeAddToPlaylistMenu = () => {
  showAddToPlaylistMenu.value = false
  tracksToAddToPlaylist.value = []
}

const handleAddToPlaylist = (playlistId) => {
  const playlist = playlists.value.find((p) => p.id === playlistId)
  const tracksToAdd = tracksToAddToPlaylist.value.filter(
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

    const updatedPlaylist = touchPlaylist(playlist)
    playlists.value = playlists.value.map((item) =>
      item.id === updatedPlaylist.id ? updatedPlaylist : item
    )

    writeScopedStorageItem(PLAYLISTS_STORAGE_KEY, playlists.value)

    const userInfo = localStorage.getItem('bilibili-user-info')
    if (userInfo) {
      void userDataApi
        .updatePlaylists(playlists.value)
        .catch(() => toastWarning('歌单云同步失败，请稍后重试'))
    }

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

provide('openAddToPlaylistMenu', openAddToPlaylistMenu)
provide('playlists', playlists)

const handleToggleMiniLyricsBtn = () => {
  if (isMobileClient) {
    toastInfo('手机端不显示桌面歌词，请直接使用歌词页')
    return
  }

  const currentTrack = audioStore.currentAudio

  if (!currentTrack) {
    toastInfo('请先播放歌曲')
    return
  }

  showMiniLyrics.value = !showMiniLyrics.value
}

const handleToggleMiniLyrics = (data) => {
  if (isMobileClient) {
    showMiniLyrics.value = false
    return
  }

  miniLyricsData.value = data
  showMiniLyrics.value = data.show
}

const handleOpenLyricsPage = () => {
  showLyricsPage.value = true
  showMiniLyrics.value = false
}

usePlaybackShortcuts(audioStore)
useCoverAccent(audioStore)

const currentAudio = computed(() => audioStore.currentAudio)

watch(currentAudio, () => {
  if (showMiniLyrics.value && currentAudio.value) {
    miniLyricsData.value.lyrics = currentAudio.value.lyricsCache || []
  }
})
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background: var(--page-bg);
  color: var(--text-primary);
  overflow-x: hidden;
}

.app-container {
  min-height: var(--app-viewport-height);
  position: relative;
}

.app-container.player-hidden {
  --player-bar-reserved-height: 64px;
}

@media (max-width: 768px) {
  .app-container {
    padding-bottom: calc(var(--player-bar-reserved-height) + var(--safe-area-bottom));
  }
}

@media (max-width: 380px) {
  .app-container {
    padding-bottom: calc(var(--player-bar-reserved-height) + var(--safe-area-bottom));
  }
}

.add-to-playlist-overlay {
  position: fixed;
  inset: 0;
  padding: calc(20px + var(--safe-area-top)) calc(16px + var(--safe-area-right))
    calc(20px + var(--safe-area-bottom)) calc(16px + var(--safe-area-left));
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
  border: 1px solid var(--border-default);
  overflow: hidden;
  width: 400px;
  max-width: 90vw;
  animation: scaleIn 0.3s ease;
}

@media (max-width: 768px) {
  .add-to-playlist-overlay {
    backdrop-filter: blur(4px);
  }

  .add-to-playlist-modal {
    width: min(420px, 100%);
    max-width: 100%;
    backdrop-filter: blur(12px);
  }

  .modal-header {
    padding-top: calc(12px + var(--safe-area-top));
  }

  .modal-body {
    padding-bottom: calc(20px + var(--safe-area-bottom));
  }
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
  padding: 10px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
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
  color: var(--text-on-accent);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.3);
  transform: rotate(90deg);
}

.modal-body {
  padding: 20px;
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
  background: var(--surface-2);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 1px solid var(--border-subtle);
  margin-bottom: 8px;
  white-space: nowrap; /* 强制不换行 */
  overflow: hidden; /* 超出部分隐藏 */
  text-overflow: ellipsis; /* 显示省略号 */
}

.playlist-item:hover {
  background: rgba(14, 165, 233, 0.1);
  border-color: rgba(14, 165, 233, 0.3);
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
</style>
