<template>
  <div class="home-container">
    <div class="gradient-orbs">
      <div class="orb orb-1"></div>
      <div class="orb orb-2"></div>
      <div class="orb orb-3"></div>
    </div>

    <div class="top-nav">
      <div v-if="!hideTopNavActions"
           class="user-section">
        <div v-if="userInfo"
             class="user-info"
             title="账号菜单"
             @click.stop="toggleUserMenu">
          <div class="avatar-wrapper">
            <img :src="getProxyUrl(userInfo.avatar)"
                 class="user-avatar"
                 alt="头像"
                 referrerPolicy="no-referrer" />
            <div v-if="isSyncing"
                 class="sync-indicator"
                 title="正在同步...">
              <Icon icon="mdi:sync"
                    width="12"
                    height="12"
                    class="syncing-icon" />
            </div>
          </div>
          <span class="user-name">{{ userInfo.username }}</span>
          <Icon icon="mdi:chevron-down"
                class="user-chevron"
                width="16"
                height="16" />

          <div v-if="showUserMenu"
               class="user-menu">
            <div class="menu-header">
              <img :src="getProxyUrl(userInfo.avatar)"
                   class="menu-avatar"
                   alt="头像"
                   referrerPolicy="no-referrer" />
              <div class="menu-user-info">
                <div class="menu-username">{{ userInfo.username }}</div>
                <div class="menu-level">
                  <Icon icon="mdi:star"
                        width="14"
                        height="14" />
                  Lv.{{ userInfo.level }}
                  <span v-if="userInfo.isVip"
                        class="vip-badge">VIP</span>
                </div>
              </div>
            </div>
            <div class="menu-body">
              <div class="menu-meta-grid">
                <div class="menu-meta-item">
                  <span class="menu-meta-label">UID</span>
                  <span class="menu-meta-value">{{ accountUserIdLabel }}</span>
                </div>
                <div class="menu-meta-item">
                  <span class="menu-meta-label">同步账号</span>
                  <span class="menu-meta-value">{{ accountSyncScopeLabel }}</span>
                </div>
              </div>

              <div class="menu-sync-card"
                   :class="`is-${accountSyncStatus.tone}`">
                <div class="menu-sync-row">
                  <div class="menu-sync-title">
                    <Icon :icon="accountSyncStatus.icon"
                          width="16"
                          height="16" />
                    <span>{{ accountSyncStatus.title }}</span>
                  </div>
                  <span v-if="accountSyncStatus.timeLabel"
                        class="menu-sync-time">{{ accountSyncStatus.timeLabel }}</span>
                </div>
                <div class="menu-sync-description">{{ accountSyncStatus.description }}</div>
              </div>

              <div class="menu-stat-grid">
                <div class="menu-stat-item">
                  <span class="menu-stat-value">{{ accountSyncSnapshot.playHistory }}</span>
                  <span class="menu-stat-label">历史</span>
                </div>
                <div class="menu-stat-item">
                  <span class="menu-stat-value">{{ accountSyncSnapshot.playlists }}</span>
                  <span class="menu-stat-label">歌单</span>
                </div>
                <div class="menu-stat-item">
                  <span class="menu-stat-value">{{ accountSyncSnapshot.favorites }}</span>
                  <span class="menu-stat-label">最爱</span>
                </div>
                <div class="menu-stat-item">
                  <span class="menu-stat-value">{{ accountSyncSnapshot.downloads }}</span>
                  <span class="menu-stat-label">下载</span>
                </div>
              </div>

              <div class="menu-actions">
                <button class="menu-item"
                        :disabled="isPageRefreshing"
                        @click.stop="handlePageRefresh">
                  <Icon :icon="isPageRefreshing ? 'mdi:loading' : 'mdi:refresh'"
                        width="18"
                        height="18"
                        :class="{ spinning: isPageRefreshing }" />
                  重载页面缓存
                </button>
                <button class="menu-item"
                        :disabled="isSyncing"
                        @click.stop="handleUserMenuRefresh">
                  <Icon :icon="isSyncing ? 'mdi:loading' : 'mdi:cloud-sync'"
                        width="18"
                        height="18"
                        :class="{ spinning: isSyncing }" />
                  同步云端数据
                </button>
                <button class="menu-item"
                        @click.stop="openSettingsFromMenu">
                  <Icon icon="mdi:cog"
                        width="18"
                        height="18" />
                  账号与设置
                </button>
                <button class="menu-item danger"
                        @click.stop="requestLogoutConfirm">
                  <Icon icon="mdi:logout"
                        width="18"
                        height="18" />
                  退出登录
                </button>
              </div>

              <div class="menu-note">退出仅影响当前设备登录状态，不会删除云端数据。</div>
            </div>
          </div>
        </div>
        <button v-else
                class="login-link"
                title="登录账号"
                @click="openLoginModal">
          <Icon icon="mdi:login"
                width="18"
                height="18" />
          <span class="top-nav-label">登录</span>
        </button>
      </div>
    </div>

    <BilibiliLoginModal v-if="showLoginModal"
                        :visible="showLoginModal"
                        @close="closeLoginModal"
                        @login-success="handleLoginSuccess" />

    <!-- 登录提示弹窗 -->
    <transition name="prompt-fade">
      <div v-if="showLoginPrompt"
           class="login-prompt-overlay"
           @click="dismissLoginPrompt">
        <div class="login-prompt-modal"
             @click.stop>
          <div class="prompt-header">
            <Icon icon="mdi:account-sync"
                  width="32"
                  height="32"
                  class="prompt-icon" />
            <div class="prompt-title">同步您的歌曲数据</div>
          </div>
          <div class="prompt-body">
            <p>扫码登录B站账号后，您的播放历史、下载列表、歌单和收藏将自动同步到云端，换设备也能继续听！</p>
          </div>
          <div class="prompt-footer">
            <button class="prompt-btn primary"
                    @click="handlePromptClick">
              点击跳转登录
            </button>
            <button class="prompt-btn secondary"
                    @click="dismissLoginPrompt">
              暂不登录
            </button>
          </div>
        </div>
      </div>
    </transition>

    <div class="hero-section">
      <div class="hero-content">

        <div class="search-container">
          <form @submit.prevent="handleSearch"
                class="search-form"
                ref="searchFormRef">
            <div class="search-input-wrapper">
              <Icon icon="mdi:magnify"
                    width="24"
                    height="24"
                    class="search-icon" />
              <input type="text"
                     ref="searchInputRef"
                     v-model="keyword"
                     placeholder="搜索你喜欢的音乐..."
                     class="search-input"
                     @focus="handleInputFocus"
                     @input="handleSearchInput"
                     :disabled="loading" />
              <div class="search-glow"></div>
            </div>
            <button type="submit"
                    class="search-button"
                    :disabled="loading">
              <Icon v-if="!loading"
                    icon="mdi:search"
                    width="22"
                    height="22" />
              <Icon v-else
                    icon="mdi:loading"
                    width="22"
                    height="22"
                    class="spinning" />
              <span>搜索</span>
            </button>
          </form>
        </div>

      </div>
    </div>

    <div v-if="showSearchSuggestions"
         ref="searchHistoryRef"
         class="search-history"
         :style="historyStyle">
      <div class="history-header">
        <span class="history-title">{{ keyword.trim() ? '猜你想搜' : '搜索历史' }}</span>
        <button class="clear-history-btn"
                v-if="!keyword.trim() && searchHistory.length > 0"
                @click="showClearHistoryConfirm = true">
          <Icon icon="mdi:delete-outline"
                width="16"
                height="16" />
          清空
        </button>
      </div>
      <div class="history-list">
        <div v-for="(item, index) in visibleSearchSuggestions"
             :key="`${item.type}-${item.text}-${index}`"
             class="history-item">
          <div class="history-item-content"
               @mousedown.prevent="handleHistoryClick(item.text)">
            <Icon :icon="item.icon"
                  width="16"
                  height="16" />
            <span class="history-text">{{ item.text }}</span>
            <span v-if="item.label"
                  class="history-label">{{ item.label }}</span>
          </div>
          <button v-if="item.type === 'history'"
                  class="delete-history-item"
                  @mousedown.prevent.stop="deleteHistoryItem(item.historyIndex)"
                  title="删除">
            <Icon icon="mdi:close"
                  width="14"
                  height="14" />
          </button>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showClearHistoryConfirm"
           class="confirm-modal-overlay"
           @click="cancelClearHistory">
        <div class="confirm-modal"
             @click.stop>
          <div class="confirm-modal-title">确认清空</div>
          <div class="confirm-modal-content">确定要清空所有搜索历史吗？此操作不可撤销。</div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel"
                    @click="cancelClearHistory">取消</button>
            <button class="confirm-btn confirm"
                    @click="confirmClearHistory">确定清空</button>
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="showLogoutConfirm"
           class="confirm-modal-overlay"
           @click="cancelLogoutConfirm">
        <div class="confirm-modal"
             @click.stop>
          <div class="confirm-modal-title">确认退出</div>
          <div class="confirm-modal-content">
            将退出当前设备上的 {{ userInfo?.username || '当前账号' }}，不会删除云端数据，也不会影响其他设备已保存的数据。
          </div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel"
                    @click="cancelLogoutConfirm">取消</button>
            <button class="confirm-btn confirm"
                    @click="confirmLogout">确定退出</button>
          </div>
        </div>
      </div>
    </Teleport>

    <div class="results-container">
      <div class="tabs-container">
        <div class="tabs">
          <button class="tab"
                  :class="{ 'active': activeTab === 'search' }"
                  @click="activeTab = 'search'">
            <Icon icon="mdi:search"
                  width="18"
                  height="18" />
            <span>搜索结果</span>
          </button>
          <button class="tab"
                  :class="{ 'active': activeTab === 'history' }"
                  @click="activeTab = 'history'">
            <Icon icon="mdi:history"
                  width="18"
                  height="18" />
            <span>播放历史</span>
          </button>
          <button class="tab"
                  :class="{ 'active': activeTab === 'downloads' }"
                  @click="activeTab = 'downloads'">
            <Icon icon="mdi:download"
                  width="18"
                  height="18" />
            <span>下载列表</span>
          </button>
          <button class="tab"
                  :class="{ 'active': activeTab === 'local' }"
                  @click="activeTab = 'local'">
            <Icon icon="mdi:cloud-outline"
                  width="18"
                  height="18" />
            <span>云端音乐</span>
          </button>
          <button class="tab"
                  :class="{ 'active': activeTab === 'playlists' }"
                  @click="activeTab = 'playlists'">
            <Icon icon="mdi:playlist-music"
                  width="18"
                  height="18" />
            <span>我的歌单</span>
          </button>
          <button class="tab"
                  :class="{ 'active': activeTab === 'favorites' }"
                  @click="activeTab = 'favorites'">
            <Icon icon="mdi:heart"
                  width="18"
                  height="18" />
            <span>我的最爱</span>
          </button>
        </div>
      </div>

      <transition name="fade-slide"
                  mode="out-in">
        <div v-if="activeTab === 'search'"
             key="search"
             class="tab-content">
          <div v-if="loading"
               class="loading">
            <div class="results-loading-spinner"></div>
            <p>加载中...</p>
          </div>

          <div v-else-if="tracks.length > 0"
               class="search-results-shell">
            <div class="list-header">
              <div class="header-song">歌曲</div>
              <div class="header-artist">作者</div>
              <div class="header-actions">操作</div>
            </div>
            <div class="tracks-container">
              <TrackItem v-for="track in tracks"
                         :key="track.id"
                         :track="track"
                         :is-active="audioStore.currentAudio?.id === track.id"
                         @play="handlePlay" />
            </div>
          </div>

          <div v-if="totalPages > 1"
               class="pagination-container">
            <button class="pagination-btn"
                    :disabled="currentPage === 1"
                    @click="handlePrevPage">
              <Icon icon="mdi:chevron-left"
                    width="20"
                    height="20" />
              上一页
            </button>

            <div class="page-numbers">
              <button v-for="page in Math.min(5, totalPages)"
                      :key="page"
                      class="page-number"
                      :class="{ 'active': currentPage === page }"
                      @click="handlePageClick(page)">
                {{ page }}
              </button>
              <span v-if="totalPages > 5"
                    class="page-dots">...</span>
              <button v-if="totalPages > 5"
                      class="page-number"
                      :class="{ 'active': currentPage === totalPages }"
                      @click="handlePageClick(totalPages)">
                {{ totalPages }}
              </button>
            </div>

            <button class="pagination-btn"
                    :disabled="currentPage === totalPages"
                    @click="handleNextPage">
              下一页
              <Icon icon="mdi:chevron-right"
                    width="20"
                    height="20" />
            </button>
          </div>

          <div v-if="!loading && tracks.length === 0"
               class="empty-container">
            <div class="empty-icon">
              <Icon icon="mdi:music-note-off"
                    width="64"
                    height="64" />
            </div>
            <p v-if="searched">暂无搜索结果</p>
            <p v-else>请输入关键词搜索</p>
          </div>
        </div>

        <div v-else-if="activeTab === 'history'"
             key="history"
             class="tab-content">
          <PlayHistory />
        </div>

        <div v-else-if="activeTab === 'downloads'"
             key="downloads"
             class="tab-content">
          <DownloadList />
        </div>

        <div v-else-if="activeTab === 'local'"
             key="local"
             class="tab-content">
          <LocalMusic />
        </div>

        <div v-else-if="activeTab === 'playlists'"
             key="playlists"
             class="tab-content">
          <PlaylistManager />
        </div>

        <div v-else-if="activeTab === 'favorites'"
             key="favorites"
             class="tab-content">
          <MyFavorites />
        </div>
      </transition>
    </div>
  </div>
</template>

<script setup>
import {
  defineAsyncComponent,
  ref,
  computed,
  onMounted,
  onUnmounted,
  provide,
  inject,
  nextTick,
  Teleport,
  watch,
} from 'vue'
import { useAudioStore } from '../stores/audio'
import { bilibiliApi } from '../api'
import TrackItem from '../components/TrackItem.vue'
import { Icon } from '@iconify/vue'
import axios from 'axios'
import { API_BASE_URL } from '../config/api'
import userDataApi from '../api/userData'
import { toastInfo, toastSuccess } from '../utils/toast'
import { getProxyUrl } from '../utils/media'
import {
  readAccountJsonStorage,
  readAccountTextStorage,
  removeAccountStorage,
  writeAccountTextStorage,
  writeAccountJsonStorage,
} from '../utils/accountStorage'
import { useRoute, useRouter } from 'vue-router'
import {
  getSyncState,
  getCurrentSyncUserId,
  mergeSyncState,
  normalizeSyncStateData,
  PLAYLISTS_STORAGE_KEY,
  readScopedStorageItem,
  serializeSyncState,
  writeSyncState,
} from '../utils/syncData'
import {
  clearStoredUserInfo,
  readStoredUserInfo,
  setStoredUserInfo,
} from '../utils/userInfoStorage'

const SEARCH_HISTORY_STORAGE_KEY = 'search-history'
const LAST_SYNC_AT_STORAGE_KEY = 'last-cloud-sync-at'
const LOGIN_PROMPT_HANDLED_SESSION_KEY = 'omni-tune-login-prompt-handled'

const PlayHistory = defineAsyncComponent(() =>
  import('../components/PlayHistory.vue')
)
const BilibiliLoginModal = defineAsyncComponent(() =>
  import('../components/BilibiliLoginModal.vue')
)
const DownloadList = defineAsyncComponent(() =>
  import('../components/DownloadList.vue')
)
const LocalMusic = defineAsyncComponent(() =>
  import('../components/LocalMusic.vue')
)
const PlaylistManager = defineAsyncComponent(() =>
  import('../components/PlaylistManager.vue')
)
const MyFavorites = defineAsyncComponent(() =>
  import('../components/MyFavorites.vue')
)

const router = useRouter()
const route = useRoute()
const audioStore = useAudioStore()
const keyword = ref('')
const activeTab = ref('search')
const loading = ref(false)
const allTracks = ref([])
const currentPage = ref(1)
const totalPages = ref(1)
const searched = ref(false)
const showLoginModal = ref(false)
const userInfo = ref(null)
const showUserMenu = ref(false)
const showLoginPrompt = ref(false)
const isSyncing = ref(false)
const isPageRefreshing = ref(false)
const playlists = inject('playlists')
const isPlaylistDetailOpen = ref(false)
const searchHistory = ref([])
let hasLoadedSearchHistory = false
const showSearchHistory = ref(false)
const searchFormRef = ref(null)
const searchInputRef = ref(null)
const searchHistoryRef = ref(null)
const historyStyle = ref({})
const showClearHistoryConfirm = ref(false)
const showLogoutConfirm = ref(false)
const accountSyncSnapshot = ref({
  playHistory: 0,
  playlists: 0,
  favorites: 0,
  downloads: 0,
})
const lastSyncAt = ref(0)
const lastSyncErrorMessage = ref('')
const isMobileClient =
  typeof window !== 'undefined' &&
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  )
const AUTO_SYNC_INTERVAL_MS = isMobileClient ? 5 * 60 * 1000 : 2 * 60 * 1000
const SYNC_VISIBILITY_DELAY_MS = isMobileClient ? 1400 : 250
const SYNC_ONLINE_DELAY_MS = isMobileClient ? 2200 : 500
const SYNC_MIN_GAP_MS = isMobileClient ? 45 * 1000 : 20 * 1000
const MOBILE_AUTO_SYNC_DELAY_MS = AUTO_SYNC_INTERVAL_MS
const CONSTRAINED_NETWORK_AUTO_SYNC_DELAY_MS = 8 * 60 * 1000
const SEARCH_API_PAGE_SIZE = 20
const SEARCH_API_MAX_PAGES = 3
const SEARCH_UI_PAGE_SIZE = 10
const MAX_SEARCH_UI_PAGES =
  (SEARCH_API_PAGE_SIZE * SEARCH_API_MAX_PAGES) / SEARCH_UI_PAGE_SIZE
const SEARCH_SUGGESTION_LIMIT = 8
let activeSearchRequestToken = 0
let historyPositionFrame = null
let historyPositionListenersBound = false
let outsideClickListenerBound = false
let syncTimer = null
let autoSyncTimer = null
let loginPromptTimer = null

const readLoginPromptHandled = () => {
  if (typeof sessionStorage === 'undefined') {
    return false
  }

  try {
    return sessionStorage.getItem(LOGIN_PROMPT_HANDLED_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

const writeLoginPromptHandled = () => {
  if (typeof sessionStorage === 'undefined') {
    return
  }

  try {
    sessionStorage.setItem(LOGIN_PROMPT_HANDLED_SESSION_KEY, '1')
  } catch {}
}

const hasHandledLoginPrompt = ref(readLoginPromptHandled())

const getNetworkConnection = () =>
  typeof navigator !== 'undefined'
    ? navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection ||
      null
    : null

const isConstrainedNetwork = () => {
  const connection = getNetworkConnection()
  if (!connection) {
    return false
  }

  if (connection.saveData) {
    return true
  }

  return ['slow-2g', '2g', '3g'].includes(connection.effectiveType)
}

const getMobileAutoSyncDelay = () =>
  isConstrainedNetwork()
    ? CONSTRAINED_NETWORK_AUTO_SYNC_DELAY_MS
    : MOBILE_AUTO_SYNC_DELAY_MS
let loadedSearchApiPages = new Set()
let searchHasMoreApiPages = false

const accountUserId = computed(
  () => userInfo.value?.uid || userInfo.value?.mid || userInfo.value?.id || null
)

const accountUserIdLabel = computed(() =>
  accountUserId.value == null || accountUserId.value === ''
    ? '未识别'
    : String(accountUserId.value)
)

const accountSyncScopeLabel = computed(() =>
  accountUserId.value == null || accountUserId.value === ''
    ? '游客本地数据'
    : `账号 ${accountUserId.value}`
)

const formatTimestampLabel = (value) => {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const syncStateLabel = computed(() => {
  const state = getSyncState()
  return {
    playHistory: Array.isArray(state.playHistory)
      ? state.playHistory.length
      : 0,
    playlists: Array.isArray(state.playlists) ? state.playlists.length : 0,
    favorites: Array.isArray(state.favorites) ? state.favorites.length : 0,
    downloads: Array.isArray(state.downloads) ? state.downloads.length : 0,
  }
})

const accountSyncStatus = computed(() => {
  if (!userInfo.value) {
    return {
      tone: 'muted',
      icon: 'mdi:account-off-outline',
      title: '未登录',
      description: '当前设备还未绑定云同步账号',
      timeLabel: '',
    }
  }

  if (isSyncing.value) {
    return {
      tone: 'active',
      icon: 'mdi:sync',
      title: '同步中',
      description: '正在拉取并合并当前账号的云端数据',
      timeLabel: '',
    }
  }

  if (lastSyncErrorMessage.value) {
    return {
      tone: 'danger',
      icon: 'mdi:alert-circle-outline',
      title: '最近同步失败',
      description: lastSyncErrorMessage.value,
      timeLabel: formatTimestampLabel(lastSyncAt.value),
    }
  }

  if (lastSyncAt.value > 0) {
    return {
      tone: 'success',
      icon: 'mdi:check-circle-outline',
      title: '同步正常',
      description: '当前设备数据已和云端完成最近一次同步',
      timeLabel: formatTimestampLabel(lastSyncAt.value),
    }
  }

  return {
    tone: 'muted',
    icon: 'mdi:cloud-clock-outline',
    title: '等待首次同步',
    description: '账号已登录，首次同步完成后会显示同步时间',
    timeLabel: '',
  }
})

const refreshAccountPanelState = () => {
  accountSyncSnapshot.value = syncStateLabel.value
  const storedLastSync = Number(
    readAccountTextStorage(LAST_SYNC_AT_STORAGE_KEY, '0', accountUserId.value)
  )
  lastSyncAt.value = Number.isFinite(storedLastSync) ? storedLastSync : 0
}

const persistLastSyncAt = (value = Date.now()) => {
  lastSyncAt.value = value
  writeAccountTextStorage(
    LAST_SYNC_AT_STORAGE_KEY,
    String(value),
    accountUserId.value
  )
}

const tracks = computed(() => {
  const start = (currentPage.value - 1) * SEARCH_UI_PAGE_SIZE
  const end = start + SEARCH_UI_PAGE_SIZE
  return allTracks.value.slice(start, end)
})

const normalizeSuggestionText = (value) =>
  value == null ? '' : String(value).trim()

const addSearchSuggestion = (suggestions, seenTexts, text, meta = {}) => {
  const normalizedText = normalizeSuggestionText(text)
  if (!normalizedText) {
    return
  }

  const normalizedKey = normalizedText.toLowerCase()
  if (seenTexts.has(normalizedKey)) {
    return
  }

  seenTexts.add(normalizedKey)
  suggestions.push({
    text: normalizedText,
    type: meta.type || 'track',
    label: meta.label || '',
    icon: meta.icon || 'mdi:magnify',
    historyIndex: meta.historyIndex ?? -1,
  })
}

const collectSuggestionTracks = () => {
  const syncState = getSyncState()
  const playlistTracks = Array.isArray(playlists.value)
    ? playlists.value.flatMap((playlist) => playlist.tracks || [])
    : []

  return [
    ...allTracks.value,
    ...(Array.isArray(syncState.playHistory) ? syncState.playHistory : []),
    ...(Array.isArray(syncState.downloads) ? syncState.downloads : []),
    ...(Array.isArray(syncState.favorites) ? syncState.favorites : []),
    ...playlistTracks,
  ]
}

const visibleSearchSuggestions = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  const suggestions = []
  const seenTexts = new Set()

  if (!query) {
    searchHistory.value.forEach((item, index) => {
      addSearchSuggestion(suggestions, seenTexts, item, {
        type: 'history',
        label: '历史',
        icon: 'mdi:history',
        historyIndex: index,
      })
    })
    return suggestions.slice(0, SEARCH_SUGGESTION_LIMIT)
  }

  searchHistory.value.forEach((item, index) => {
    const text = normalizeSuggestionText(item)
    if (text.toLowerCase().includes(query)) {
      addSearchSuggestion(suggestions, seenTexts, text, {
        type: 'history',
        label: '历史',
        icon: 'mdi:history',
        historyIndex: index,
      })
    }
  })

  collectSuggestionTracks().some((track) => {
    const title = normalizeSuggestionText(track?.title || track?.name)
    const artist = normalizeSuggestionText(
      track?.artist || track?.author || track?.artistName || track?.artist?.name
    )
    const haystack = `${title} ${artist}`.toLowerCase()

    if (title && haystack.includes(query)) {
      addSearchSuggestion(suggestions, seenTexts, title, {
        type: 'track',
        label: artist || '歌曲',
        icon: 'mdi:music-note',
      })
    }

    if (artist && artist.toLowerCase().includes(query)) {
      addSearchSuggestion(suggestions, seenTexts, artist, {
        type: 'artist',
        label: '作者',
        icon: 'mdi:account-music',
      })
    }

    return suggestions.length >= SEARCH_SUGGESTION_LIMIT
  })

  if (!seenTexts.has(query)) {
    addSearchSuggestion(suggestions, seenTexts, keyword.value.trim(), {
      type: 'keyword',
      label: '直接搜索',
      icon: 'mdi:magnify',
    })
  }

  return suggestions.slice(0, SEARCH_SUGGESTION_LIMIT)
})

const showSearchSuggestions = computed(
  () => showSearchHistory.value && visibleSearchSuggestions.value.length > 0
)

const hideTopNavActions = computed(
  () => activeTab.value === 'playlists' && isPlaylistDetailOpen.value
)

const saveSearchHistory = (keywordText) => {
  const history = readAccountJsonStorage(SEARCH_HISTORY_STORAGE_KEY, [])
  const filteredHistory = history.filter((item) => item !== keywordText)
  const newHistory = [keywordText, ...filteredHistory].slice(0, 10)
  writeAccountJsonStorage(SEARCH_HISTORY_STORAGE_KEY, newHistory)
  searchHistory.value = newHistory
  hasLoadedSearchHistory = true
}

const loadSearchHistory = () => {
  const history = readAccountJsonStorage(SEARCH_HISTORY_STORAGE_KEY, [])
  searchHistory.value = history
  hasLoadedSearchHistory = true
}

const ensureSearchHistoryLoaded = () => {
  if (hasLoadedSearchHistory) {
    return
  }

  loadSearchHistory()
}

const resetSearchHistoryState = () => {
  hasLoadedSearchHistory = false
  searchHistory.value = []
  showSearchHistory.value = false
}

const handleHistoryClick = (historyKeyword) => {
  keyword.value = historyKeyword
  handleSearch()
}

const clearSearchHistory = () => {
  showClearHistoryConfirm.value = true
}

const cancelClearHistory = () => {
  showClearHistoryConfirm.value = false
}

const confirmClearHistory = () => {
  removeAccountStorage(SEARCH_HISTORY_STORAGE_KEY)
  searchHistory.value = []
  showSearchHistory.value = false
  showClearHistoryConfirm.value = false
}

const deleteHistoryItem = (index) => {
  searchHistory.value.splice(index, 1)
  writeAccountJsonStorage(SEARCH_HISTORY_STORAGE_KEY, searchHistory.value)

  if (searchHistory.value.length === 0) {
    showSearchHistory.value = false
  }
}

const handleInputFocus = () => {
  ensureSearchHistoryLoaded()

  if (visibleSearchSuggestions.value.length > 0) {
    showSearchHistory.value = true
    scheduleHistoryPositionUpdate()
  }
}

const handleSearchInput = () => {
  ensureSearchHistoryLoaded()
  showSearchHistory.value = visibleSearchSuggestions.value.length > 0

  if (showSearchHistory.value) {
    scheduleHistoryPositionUpdate()
  }
}

const scheduleHistoryPositionUpdate = () => {
  if (!showSearchHistory.value || typeof window === 'undefined') {
    return
  }

  if (historyPositionFrame != null) {
    return
  }

  historyPositionFrame = window.requestAnimationFrame(() => {
    historyPositionFrame = null
    updateHistoryPosition()
  })
}

const updateHistoryPosition = () => {
  if (searchFormRef.value) {
    const rect = searchFormRef.value.getBoundingClientRect()
    historyStyle.value = {
      position: 'fixed',
      top: `${rect.bottom + 8}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      zIndex: 9999,
    }
  }
}

const bindHistoryPositionListeners = () => {
  if (historyPositionListenersBound || typeof window === 'undefined') {
    return
  }

  window.addEventListener('resize', scheduleHistoryPositionUpdate)
  window.addEventListener('scroll', scheduleHistoryPositionUpdate, true)
  historyPositionListenersBound = true
}

const unbindHistoryPositionListeners = () => {
  if (!historyPositionListenersBound || typeof window === 'undefined') {
    return
  }

  window.removeEventListener('resize', scheduleHistoryPositionUpdate)
  window.removeEventListener('scroll', scheduleHistoryPositionUpdate, true)
  historyPositionListenersBound = false

  if (historyPositionFrame != null) {
    window.cancelAnimationFrame(historyPositionFrame)
    historyPositionFrame = null
  }
}

const fetchUserInfo = async (shouldSync = false) => {
  const previousUserId = getCurrentSyncUserId()
  try {
    const response = await axios.get(`${API_BASE_URL}/bilibili/user-info`, {
      withCredentials: true,
    })

    if (response.data.success && response.data.isLoggedIn) {
      userInfo.value = response.data.data
      setStoredUserInfo(response.data.data)
      stopPendingLoginPrompt()
      showLoginPrompt.value = false

      const nextUserId =
        response.data.data.uid ||
        response.data.data.mid ||
        response.data.data.id ||
        null

      if (nextUserId !== previousUserId) {
        applySyncState(getSyncState(nextUserId))
        resetSearchHistoryState()
      }

      if (shouldSync) {
        await syncDataFromCloud()
      }

      refreshAccountPanelState()
    } else {
      userInfo.value = null
      clearStoredUserInfo()
      applySyncState(getSyncState())
      resetSearchHistoryState()
      lastSyncErrorMessage.value = ''
      refreshAccountPanelState()
    }
  } catch {
    userInfo.value = null
    clearStoredUserInfo()
    applySyncState(getSyncState())
    resetSearchHistoryState()
    lastSyncErrorMessage.value = ''
    refreshAccountPanelState()
  }
}

const applySyncState = (state) => {
  const normalizedState = normalizeSyncStateData(state)

  audioStore.playHistory = normalizedState.playHistory
  audioStore.favorites = normalizedState.favorites
  playlists.value = normalizedState.playlists
  writeSyncState(normalizedState)
  refreshAccountPanelState()

  return normalizedState
}

const syncDataFromCloud = async (options = {}) => {
  const { showError = true } = options

  try {
    isSyncing.value = true
    const localState = getSyncState()
    const response = await userDataApi.getData()
    const remoteState =
      response.success && response.data
        ? normalizeSyncStateData(response.data)
        : {}
    const mergedState = mergeSyncState(localState, remoteState)
    const localComparable = serializeSyncState(localState)
    const remoteComparable = serializeSyncState(remoteState)
    const mergedComparable = serializeSyncState(mergedState)

    if (mergedComparable !== localComparable) {
      applySyncState(mergedState)
    }

    if (mergedComparable !== remoteComparable) {
      await userDataApi.syncData(
        mergedState.playHistory,
        mergedState.playlists,
        mergedState.favorites,
        mergedState.downloads,
        { mergeWithCloud: false }
      )
    }

    persistLastSyncAt(Date.now())
    lastSyncErrorMessage.value = ''
    return mergedState
  } catch (error) {
    lastSyncErrorMessage.value = error?.message || '同步请求失败'
    if (showError) {
      toastInfo('数据同步失败: ' + error.message)
    }

    return null
  } finally {
    isSyncing.value = false
  }
}

let syncInterval = null

const stopPendingSync = () => {
  if (syncTimer) {
    clearTimeout(syncTimer)
    syncTimer = null
  }
}

const stopPendingAutoSync = () => {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer)
    autoSyncTimer = null
  }
}

const stopPendingLoginPrompt = () => {
  if (loginPromptTimer) {
    clearTimeout(loginPromptTimer)
    loginPromptTimer = null
  }
}

const markLoginPromptHandled = () => {
  hasHandledLoginPrompt.value = true
  writeLoginPromptHandled()
}

const shouldShowLoginPrompt = () =>
  !userInfo.value && !showLoginModal.value && !hasHandledLoginPrompt.value

const scheduleLoginPrompt = (delay = 10000) => {
  stopPendingLoginPrompt()

  if (!shouldShowLoginPrompt()) {
    return
  }

  loginPromptTimer = setTimeout(() => {
    loginPromptTimer = null

    if (shouldShowLoginPrompt()) {
      showLoginPrompt.value = true
    }
  }, delay)
}

const dismissLoginPrompt = () => {
  markLoginPromptHandled()
  stopPendingLoginPrompt()
  showLoginPrompt.value = false
}

const openLoginModal = () => {
  markLoginPromptHandled()
  stopPendingLoginPrompt()
  showLoginPrompt.value = false
  showUserMenu.value = false
  showLoginModal.value = true
}

const closeLoginModal = () => {
  showLoginModal.value = false
}

const isDocumentVisible = () =>
  typeof document === 'undefined' || document.visibilityState === 'visible'

const performSafeSync = async ({ showError = false, force = false } = {}) => {
  if (!userInfo.value || isSyncing.value) {
    return null
  }

  if (!force && Date.now() - lastSyncAt.value < SYNC_MIN_GAP_MS) {
    return null
  }

  return syncDataFromCloud({ showError })
}

const scheduleCloudSync = ({
  delay = 0,
  showError = false,
  force = false,
} = {}) => {
  if (!userInfo.value) {
    return
  }

  if (isMobileClient && !isDocumentVisible()) {
    return
  }

  stopPendingSync()
  syncTimer = setTimeout(() => {
    syncTimer = null
    void performSafeSync({ showError, force })
  }, delay)
}

const scheduleNextMobileAutoSync = (delay = getMobileAutoSyncDelay()) => {
  if (!isMobileClient || autoSyncTimer || !userInfo.value) {
    return
  }

  autoSyncTimer = setTimeout(() => {
    autoSyncTimer = null

    if (userInfo.value && isDocumentVisible()) {
      scheduleCloudSync({
        delay: 1200,
      })
    }

    scheduleNextMobileAutoSync()
  }, delay)
}

const startAutoSync = () => {
  if (isMobileClient) {
    if (!userInfo.value) {
      return
    }

    scheduleNextMobileAutoSync()
    return
  }

  if (syncInterval) return

  syncInterval = setInterval(() => {
    if (userInfo.value) {
      scheduleCloudSync({
        delay: isMobileClient ? 1200 : 0,
      })
    }
  }, AUTO_SYNC_INTERVAL_MS)
}

const stopAutoSync = () => {
  if (syncInterval) {
    clearInterval(syncInterval)
    syncInterval = null
  }

  stopPendingSync()
  stopPendingAutoSync()
}

const syncDataToCloud = async () => {
  try {
    if (!readStoredUserInfo()) {
      return
    }

    isSyncing.value = true
    const localState = getSyncState()
    const response = await userDataApi.saveAllData(localState, {
      mergeWithCloud: true,
    })

    if (response?.success && response.data) {
      applySyncState(mergeSyncState(localState, response.data))
      persistLastSyncAt(Date.now())
      lastSyncErrorMessage.value = ''
    }
  } catch (error) {
    lastSyncErrorMessage.value = error?.message || '同步请求失败'
  } finally {
    isSyncing.value = false
  }
}

const toggleUserMenu = () => {
  showUserMenu.value = !showUserMenu.value

  if (showUserMenu.value) {
    refreshAccountPanelState()
  }
}

const handleManualRefresh = async () => {
  if (!userInfo.value || isSyncing.value) {
    return
  }

  stopPendingSync()
  const result = await performSafeSync({ showError: true, force: true })
  if (result) {
    toastSuccess('同步数据已刷新')
  }
}

const clearBrowserCaches = async () => {
  if (typeof window === 'undefined') {
    return
  }

  if ('caches' in window) {
    const cacheKeys = await caches.keys()
    await Promise.all(cacheKeys.map((cacheKey) => caches.delete(cacheKey)))
  }

  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(
      registrations.map((registration) => registration.update().catch(() => {}))
    )
  }
}

const handlePageRefresh = async () => {
  if (typeof window === 'undefined' || isPageRefreshing.value) {
    return
  }

  isPageRefreshing.value = true
  toastInfo('正在强制刷新页面...')

  try {
    await clearBrowserCaches()
  } catch {}

  const nextUrl = new URL(window.location.href)
  nextUrl.searchParams.set('_refresh', String(Date.now()))
  window.location.replace(nextUrl.toString())
}

const handleUserMenuRefresh = async () => {
  showUserMenu.value = false
  await handleManualRefresh()
}

const openSettingsFromMenu = () => {
  showUserMenu.value = false
  router.push('/settings')
}

const handleVisibilityChange = async () => {
  if (document.visibilityState === 'visible' && userInfo.value) {
    scheduleCloudSync({
      delay: SYNC_VISIBILITY_DELAY_MS,
    })
    scheduleNextMobileAutoSync()
  }
}

const handleOnline = async () => {
  if (userInfo.value) {
    scheduleCloudSync({
      delay: SYNC_ONLINE_DELAY_MS,
      force: true,
    })
    scheduleNextMobileAutoSync()
  }
}

const requestLogoutConfirm = () => {
  showLogoutConfirm.value = true
}

const cancelLogoutConfirm = () => {
  showLogoutConfirm.value = false
}

const confirmLogout = async () => {
  try {
    showLogoutConfirm.value = false
    await axios.post(`${API_BASE_URL}/bilibili/logout`, null, {
      withCredentials: true,
    })
    userInfo.value = null
    showUserMenu.value = false
    clearStoredUserInfo()

    stopAutoSync()

    applySyncState(getSyncState())
    resetSearchHistoryState()
    lastSyncErrorMessage.value = ''
    refreshAccountPanelState()
  } catch {}
}

const handleClickOutside = (e) => {
  if (!e.target.closest('.user-section')) {
    showUserMenu.value = false
  }
  if (
    searchHistoryRef.value &&
    !searchFormRef.value?.contains(e.target) &&
    !searchHistoryRef.value.contains(e.target)
  ) {
    showSearchHistory.value = false
  }
}

watch(keyword, () => {
  if (!showSearchHistory.value) {
    return
  }

  if (visibleSearchSuggestions.value.length === 0) {
    showSearchHistory.value = false
    return
  }

  scheduleHistoryPositionUpdate()
})

const bindOutsideClickListener = () => {
  if (outsideClickListenerBound || typeof document === 'undefined') {
    return
  }

  document.addEventListener('click', handleClickOutside)
  outsideClickListenerBound = true
}

const unbindOutsideClickListener = () => {
  if (!outsideClickListenerBound || typeof document === 'undefined') {
    return
  }

  document.removeEventListener('click', handleClickOutside)
  outsideClickListenerBound = false
}

const updateSearchResults = (
  requestToken,
  nextResults,
  { replace = false } = {}
) => {
  if (requestToken !== activeSearchRequestToken) {
    return false
  }

  if (replace) {
    allTracks.value = Array.isArray(nextResults) ? nextResults : []
  } else {
    const existingIds = new Set(allTracks.value.map((track) => track.id))
    const mergedResults = Array.isArray(nextResults)
      ? nextResults.filter((track) => track && !existingIds.has(track.id))
      : []
    allTracks.value = [...allTracks.value, ...mergedResults]
  }

  return true
}

const resetSearchPaginationState = () => {
  loadedSearchApiPages = new Set()
  searchHasMoreApiPages = false
}

const syncSearchPaginationState = () => {
  const loadedPages = Math.max(
    Math.ceil(allTracks.value.length / SEARCH_UI_PAGE_SIZE),
    1
  )

  totalPages.value = searchHasMoreApiPages
    ? Math.min(
        Math.max(loadedPages + 1, currentPage.value),
        MAX_SEARCH_UI_PAGES
      )
    : Math.max(loadedPages, currentPage.value, 1)
}

const markSearchApiPageLoaded = (page, resultCount) => {
  loadedSearchApiPages.add(page)
  searchHasMoreApiPages =
    page < SEARCH_API_MAX_PAGES && resultCount === SEARCH_API_PAGE_SIZE
  syncSearchPaginationState()
}

const getSearchApiPageForUiPage = (page) =>
  Math.min(
    Math.max(Math.ceil((page * SEARCH_UI_PAGE_SIZE) / SEARCH_API_PAGE_SIZE), 1),
    SEARCH_API_MAX_PAGES
  )

const loadSearchResultsPage = async ({ query, requestToken, page }) => {
  if (page < 1 || page > SEARCH_API_MAX_PAGES) {
    return false
  }

  if (loadedSearchApiPages.has(page)) {
    return searchHasMoreApiPages
  }

  const results = await bilibiliApi.searchAudio(
    query,
    page,
    SEARCH_API_PAGE_SIZE
  )
  const normalizedResults = Array.isArray(results) ? results : []

  if (
    !updateSearchResults(requestToken, normalizedResults, {
      replace: page === 1,
    })
  ) {
    return false
  }

  markSearchApiPageLoaded(page, normalizedResults.length)
  return searchHasMoreApiPages
}

const ensureSearchPageLoaded = async (
  page,
  requestToken = activeSearchRequestToken
) => {
  const normalizedKeyword = audioStore.searchKeyword || keyword.value.trim()

  if (!normalizedKeyword) {
    return false
  }

  const targetApiPage = getSearchApiPageForUiPage(page)

  for (let apiPage = 1; apiPage <= targetApiPage; apiPage += 1) {
    if (loadedSearchApiPages.has(apiPage)) {
      continue
    }

    const hasMore = await loadSearchResultsPage({
      query: normalizedKeyword,
      requestToken,
      page: apiPage,
    })

    if (requestToken !== activeSearchRequestToken) {
      return false
    }

    if (!hasMore && apiPage < targetApiPage) {
      break
    }
  }

  syncSearchPaginationState()
  return true
}

const goToSearchPage = async (page) => {
  const safeTargetPage = Math.max(1, Number(page) || 1)
  const requestToken = activeSearchRequestToken
  const requiredTrackCount = safeTargetPage * SEARCH_UI_PAGE_SIZE

  if (
    requiredTrackCount > allTracks.value.length &&
    safeTargetPage <= MAX_SEARCH_UI_PAGES
  ) {
    loading.value = true

    try {
      await ensureSearchPageLoaded(safeTargetPage, requestToken)
    } finally {
      if (requestToken === activeSearchRequestToken) {
        loading.value = false
      }
    }
  }

  if (requestToken !== activeSearchRequestToken) {
    return
  }

  currentPage.value = Math.min(safeTargetPage, totalPages.value)
}

watch(showSearchHistory, (visible) => {
  if (visible) {
    bindHistoryPositionListeners()
    nextTick(() => {
      scheduleHistoryPositionUpdate()
    })
    return
  }

  unbindHistoryPositionListeners()
})

watch(
  () => showUserMenu.value || showSearchHistory.value,
  (shouldListen) => {
    if (shouldListen) {
      bindOutsideClickListener()
      return
    }

    unbindOutsideClickListener()
  }
)

const consumeKaraokeBlockedNotice = () => {
  if (route.query.karaokeBlocked !== 'mobile') {
    return
  }

  toastInfo('手机端暂不开放 K 歌，请在桌面端使用')

  const nextQuery = { ...route.query }
  delete nextQuery.karaokeBlocked
  void router.replace({
    name: 'Home',
    query: nextQuery,
    hash: route.hash,
  })
}

watch(
  () => route.query.karaokeBlocked,
  (value) => {
    if (value === 'mobile') {
      consumeKaraokeBlockedNotice()
    }
  },
  { immediate: true }
)

onMounted(async () => {
  // 先从 localStorage 加载本地数据

  loadPlaylists()

  // 已登录时先从云端拉一次，避免本地旧数据覆盖手机端新数据
  await fetchUserInfo(true)

  if (!userInfo.value) {
    scheduleLoginPrompt()
  } else {
    startAutoSync()
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('online', handleOnline)
})

onUnmounted(() => {
  unbindOutsideClickListener()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('online', handleOnline)
  unbindHistoryPositionListeners()
  stopPendingLoginPrompt()
  stopAutoSync()
})

const handleLoginSuccess = async () => {
  closeLoginModal()
  dismissLoginPrompt()
  await fetchUserInfo(true)
  startAutoSync()
}

const handlePromptClick = () => {
  openLoginModal()
}

const handleSearch = async () => {
  const normalizedKeyword = keyword.value.trim()
  if (!normalizedKeyword || loading.value) return

  const requestToken = activeSearchRequestToken + 1
  activeSearchRequestToken = requestToken

  saveSearchHistory(normalizedKeyword)

  loading.value = true
  searched.value = true
  currentPage.value = 1
  audioStore.searchKeyword = normalizedKeyword
  showSearchHistory.value = false
  activeTab.value = 'search'
  allTracks.value = []
  totalPages.value = 1
  resetSearchPaginationState()

  try {
    await loadSearchResultsPage({
      query: normalizedKeyword,
      requestToken,
      page: 1,
    })
  } catch {
  } finally {
    if (requestToken === activeSearchRequestToken) {
      loading.value = false
    }
  }
}

const handlePlay = (track) => {
  audioStore.setPlaylist(allTracks.value)
  audioStore.playAudio(track)
}

const loadPlaylists = () => {
  playlists.value = readScopedStorageItem(PLAYLISTS_STORAGE_KEY, [])
}
provide('syncDataFromCloud', syncDataFromCloud)
provide('setPlaylistDetailVisible', (visible) => {
  isPlaylistDetailOpen.value = Boolean(visible)
})
provide('searchKeyword', keyword)
provide('searchByArtist', (artistName) => {
  if (
    !artistName ||
    artistName === '本地音乐' ||
    artistName === '已下载' ||
    artistName === '未知作者' ||
    artistName === '未知艺术家'
  )
    return
  keyword.value = artistName
  handleSearch()
})

const handlePrevPage = () => {
  if (currentPage.value > 1) {
    currentPage.value--
  }
}

const handleNextPage = async () => {
  if (currentPage.value < totalPages.value) {
    await goToSearchPage(currentPage.value + 1)
  }
}

const handlePageClick = async (page) => {
  await goToSearchPage(page)
}
</script>

<style scoped>
.login-prompt-overlay {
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

.login-prompt-modal {
  background: linear-gradient(
    135deg,
    rgba(30, 41, 59, 0.98),
    rgba(15, 23, 42, 0.98)
  );
  border-radius: 20px;
  padding: 32px;
  max-width: 420px;
  width: 90%;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), 0 0 40px rgba(14, 165, 233, 0.3);
  border: 1px solid rgba(14, 165, 233, 0.3);
}

.prompt-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.prompt-icon {
  color: var(--primary);
  filter: drop-shadow(0 0 20px rgba(14, 165, 233, 0.5));
}

.prompt-title {
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
}

.prompt-body {
  text-align: center;
  margin-bottom: 32px;
}

.prompt-body p {
  font-size: 15px;
  line-height: 1.8;
  color: var(--text-secondary);
  margin: 0;
}

.prompt-footer {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.prompt-btn {
  padding: 12px 32px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  border: none;
}

.prompt-btn.primary {
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.prompt-btn.primary:hover {
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.6);
}

.prompt-btn.secondary {
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.prompt-btn.secondary:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.prompt-fade-enter-active,
.prompt-fade-leave-active {
  transition: all 0.3s ease;
}

.prompt-fade-enter-from,
.prompt-fade-leave-to {
  opacity: 0;
}

.home-container {
  min-height: var(--app-viewport-height);
  height: var(--app-viewport-height);
  background: linear-gradient(
    135deg,
    var(--dark) 0%,
    #0a0e27 50%,
    var(--dark) 100%
  );
  padding: calc(24px + var(--safe-area-top)) calc(20px + var(--safe-area-right))
    calc(var(--player-bar-reserved-height) + 20px + var(--safe-area-bottom))
    calc(20px + var(--safe-area-left));
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.gradient-orbs {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  animation: pulse 8s ease-in-out infinite;
}

.orb-1 {
  width: 600px;
  height: 600px;
  background: radial-gradient(
    circle,
    rgba(14, 165, 233, 0.3) 0%,
    transparent 70%
  );
  top: -200px;
  left: -200px;
  animation-delay: 0s;
}

.orb-2 {
  width: 500px;
  height: 500px;
  background: radial-gradient(
    circle,
    rgba(139, 92, 246, 0.3) 0%,
    transparent 70%
  );
  top: 50%;
  right: -150px;
  animation-delay: 2s;
}

.orb-3 {
  width: 400px;
  height: 400px;
  background: radial-gradient(
    circle,
    rgba(236, 72, 153, 0.2) 0%,
    transparent 70%
  );
  bottom: -100px;
  left: 30%;
  animation-delay: 4s;
}

@keyframes pulse {
  0%,
  100% {
    transform: scale(1) translate(0, 0);
    opacity: 0.5;
  }
  50% {
    transform: scale(1.2) translate(30px, -30px);
    opacity: 0.8;
  }
}

.top-nav {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  align-items: center;
  z-index: 20;
}

.user-section {
  position: relative;
}

.user-info {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  cursor: pointer;
}

.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--primary);
  box-shadow: 0 0 12px rgba(14, 165, 233, 0.4);
}

.avatar-wrapper {
  position: relative;
  display: inline-block;
}

.sync-indicator {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 16px;
  height: 16px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--dark);
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.5);
}

.syncing-icon {
  animation: spin 1s linear infinite;
  color: white;
}

.user-name {
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 340px;
  max-width: calc(100vw - 24px);
  background: rgba(30, 41, 59, 0.95);
  backdrop-filter: blur(20px);
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  z-index: 1000;
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.menu-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
}

.menu-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid white;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.menu-user-info {
  flex: 1;
  min-width: 0;
}

.menu-username {
  font-size: 18px;
  font-weight: 600;
  color: white;
  margin-bottom: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-level {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
}

.vip-badge {
  background: linear-gradient(135deg, #ffd700, #ffaa00);
  color: #000;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 700;
  margin-left: 6px;
}

.menu-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.1);
}

.menu-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.menu-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.menu-meta-item {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.menu-meta-label {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 6px;
}

.menu-meta-value {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-sync-card {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.menu-sync-card.is-active {
  border-color: rgba(14, 165, 233, 0.35);
  background: rgba(14, 165, 233, 0.08);
}

.menu-sync-card.is-success {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.08);
}

.menu-sync-card.is-danger {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
}

.menu-sync-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.menu-sync-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.menu-sync-time {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}

.menu-sync-description {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.menu-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.menu-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 8px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.menu-stat-value {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
}

.menu-stat-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.menu-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.menu-item:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.1);
  border-color: rgba(14, 165, 233, 0.25);
  color: var(--primary);
}

.menu-item:disabled {
  opacity: 0.65;
  cursor: wait;
}

.menu-item.danger:hover {
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.28);
  color: #f87171;
}

.menu-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
  padding-top: 2px;
}

.login-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  background: rgba(30, 41, 59, 0.8);
  backdrop-filter: blur(20px);
  color: var(--text-primary);
  border-radius: 28px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}

.login-link:hover {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
  border-color: transparent;
}

.hero-section {
  position: relative;
  z-index: 1;
  text-align: center;
  min-height: 10vh;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.hero-content {
  max-width: 900px;
  width: 100%;
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 20px;
  background: rgba(14, 165, 233, 0.1);
  border: 1px solid rgba(14, 165, 233, 0.3);
  border-radius: 20px;
  color: var(--primary);
  font-size: 14px;
  font-weight: 500;
  animation: fadeInDown 0.6s ease;
}

.hero-subtitle {
  font-size: 1.3rem;
  color: var(--text-secondary);
  margin-bottom: 48px;
  animation: fadeInUp 0.8s ease 0.2s both;
  line-height: 1.6;
}

.search-container {
  position: relative;
  animation: fadeInUp 0.8s ease 0.4s both;
  z-index: 2000;
}

.search-form {
  display: flex;
  gap: 10px;
  max-width: 700px;
  margin: 0 auto;
  position: relative;
}

.search-input-wrapper {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 16px;
  color: var(--primary);
  pointer-events: none;
  z-index: 2;
}

.search-input {
  width: 100%;
  padding: 14px 16px 14px 48px;
  border: 2px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  background: rgba(30, 41, 59, 0.6);
  backdrop-filter: blur(20px);
  color: var(--text-primary);
  font-size: 16px;
  outline: none;
  transition: all 0.3s ease;
  position: relative;
  z-index: 1;
}

.search-input::placeholder {
  color: var(--text-secondary);
}

.search-input:focus {
  border-color: var(--primary);
  background: rgba(30, 41, 59, 0.8);
  box-shadow: 0 0 0 4px rgba(14, 165, 233, 0.1),
    0 8px 32px rgba(14, 165, 233, 0.3);
}

.search-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 100%;
  height: 100%;
  border-radius: 32px;
  background: radial-gradient(
    circle,
    rgba(14, 165, 233, 0.2) 0%,
    transparent 70%
  );
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.search-input:focus ~ .search-glow {
  opacity: 1;
}

.search-button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  border: none;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.4);
  position: relative;
  overflow: hidden;
}

.search-button::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.3),
    transparent
  );
  transition: left 0.5s ease;
}

.search-button:hover::before {
  left: 100%;
}

.search-button:hover {
  box-shadow: 0 12px 32px rgba(14, 165, 233, 0.6);
}

.search-button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.search-input:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.search-history {
  background: rgb(30 41 59 / 66%);
  backdrop-filter: blur(20px);
  border: 2px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  padding: 10px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  z-index: 9999;
  animation: fadeInDown 0.3s ease;
  max-height: 400px;
  overflow: hidden;
  overscroll-behavior: contain;
  overscroll-behavior-y: contain;
}

@keyframes fadeInDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.history-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-secondary);
}

.clear-history-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  color: var(--text-muted);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.clear-history-btn:hover {
  color: #ef4444;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 300px;
  overflow-y: auto;
  cursor: grab;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  overscroll-behavior-y: contain;
  touch-action: pan-y;
}

.history-list::-webkit-scrollbar {
  display: none;
}

.history-list {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  transition: all 0.2s ease;
  color: var(--text-secondary);
}

.history-item-content {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  cursor: pointer;
  min-width: 0;
}

.history-item:hover .history-item-content {
  color: var(--primary);
}

.history-text {
  flex: 1;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-label {
  flex-shrink: 0;
  max-width: 72px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.12);
  color: rgba(186, 230, 253, 0.9);
  font-size: 11px;
}

.delete-history-item {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-muted);
  cursor: pointer;
  opacity: 1;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.delete-history-item:hover {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

.results-container {
  position: relative;
  z-index: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  scroll-margin-top: calc(108px + var(--safe-area-top));
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.tabs-container {
  margin-bottom: 20px;
  flex-shrink: 0;
}

.tabs {
  display: flex;
  gap: 8px;
  background: rgba(30, 41, 59, 0.4);
  backdrop-filter: blur(20px);
  padding: 6px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.tab {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 10px 22px;
  background: transparent;
  border: none;
  border-radius: 12px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;
}

.tab:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.05);
}

.tab.active {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.tab-content {
  animation: fadeIn 0.3s ease;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.search-results-shell {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.tracks-container {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  cursor: grab;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
}

.tracks-container::-webkit-scrollbar {
  display: none;
}

.tracks-container {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.list-header {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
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

.pagination-container {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 32px;
  gap: 16px;
}

.pagination-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  background: rgba(30, 41, 59, 0.6);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  white-space: nowrap;
}

.pagination-btn:hover:not(:disabled) {
  background: var(--primary);
  border-color: transparent;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.pagination-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.page-numbers {
  display: flex;
  align-items: center;
  gap: 8px;
}

.page-number {
  min-width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(30, 41, 59, 0.6);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
}

/* 移动端适配 */
@media (max-width: 768px) {
  .pagination-container {
    margin-top: 20px;
    gap: 10px;
  }

  .pagination-btn {
    padding: 4px 8px;
    font-size: 12px;
    border-radius: 12px;
  }

  .pagination-btn .icon {
    width: 14px !important;
    height: 14px !important;
  }

  .page-numbers {
    gap: 6px;
  }

  .page-number {
    min-width: 32px;
    height: 32px;
    font-size: 12px;
    border-radius: 8px;
  }

  .page-number.active {
    min-width: 32px;
    height: 32px;
  }
}

/* 小屏手机适配 */
@media (max-width: 480px) {
  .pagination-container {
    margin-top: 10px;
    gap: 3px;
  }

  .pagination-btn {
    font-size: 11px;
  }

  .page-numbers {
    gap: 4px;
  }

  .page-number {
    min-width: 28px;
    height: 28px;
    font-size: 11px;
  }

  .page-number.active {
    min-width: 28px;
    height: 28px;
  }
}

.page-number:hover:not(.active) {
  background: rgba(14, 165, 233, 0.2);
  border-color: rgba(14, 165, 233, 0.3);
  color: var(--primary);
}

.page-number.active {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-color: transparent;
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.page-dots {
  color: var(--text-muted);
  font-size: 14px;
  padding: 0 4px;
}

.empty-container {
  text-align: center;
  padding: 80px 20px;
}

.empty-icon {
  width: 120px;
  height: 120px;
  margin: 0 auto 24px;
  border-radius: 50%;
  background: rgba(30, 41, 59, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}

.empty-container p {
  color: var(--text-secondary);
  font-size: 16px;
}

.confirm-modal-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(2, 6, 23, 0.65);
  backdrop-filter: blur(8px);
  z-index: 1200;
}

.confirm-modal {
  width: 100%;
  max-width: 420px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 18px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  padding: 24px;
}

.confirm-modal-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 10px;
}

.confirm-modal-content {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.confirm-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 22px;
}

.confirm-btn {
  min-width: 96px;
  padding: 10px 16px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.confirm-btn.cancel:hover {
  background: rgba(255, 255, 255, 0.08);
}

.confirm-btn.confirm {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-color: transparent;
  color: white;
}

.confirm-btn.confirm:hover {
  box-shadow: 0 10px 24px rgba(14, 165, 233, 0.35);
}

.loading {
  text-align: center;
  padding: 80px 20px;
}

.results-loading-spinner {
  width: 60px;
  height: 60px;
  margin: 0 auto 24px;
  border: 4px solid rgba(14, 165, 233, 0.2);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.loading p {
  color: var(--text-secondary);
  font-size: 16px;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fadeInDown {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.3s ease;
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

@media (max-width: 768px) {
  .home-container {
    padding: calc(14px + var(--safe-area-top))
      calc(14px + var(--safe-area-right))
      calc(var(--player-bar-reserved-height) + 14px + var(--safe-area-bottom))
      calc(14px + var(--safe-area-left));
  }

  .gradient-orbs {
    opacity: 0.72;
  }

  .orb {
    animation: none;
    filter: blur(56px);
  }

  .hero-title {
    font-size: 2.5rem;
  }

  .hero-subtitle {
    font-size: 1rem;
  }

  .search-input {
    padding: 12px 14px 12px 44px;
    font-size: 16px;
  }

  .tabs {
    flex-wrap: wrap;
  }

  .tabs-container {
    margin-bottom: 16px;
  }

  .results-container {
    scroll-margin-top: calc(88px + var(--safe-area-top));
  }
  .user-info {
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    padding: 4px 8px 4px 4px;
    border-radius: 16px;
    backdrop-filter: none;
  }

  .user-avatar {
    width: 32px;
    height: 32px;
  }

  .user-name {
    max-width: 72px;
    font-size: 13px;
  }

  .login-link {
    min-height: 36px;
    padding: 0 12px;
    border-radius: 14px;
    font-size: 13px;
    justify-content: center;
    backdrop-filter: none;
  }

  .user-menu {
    position: fixed;
    top: max(calc(var(--safe-area-top) + 20px), calc(29% - 213px));
    left: 50%;
    right: auto;
    width: min(320px, calc(100vw - 24px));
    max-height: calc(
      var(--app-viewport-height) - 40px - var(--safe-area-top) -
        var(--safe-area-bottom)
    );
    transform: translateX(-50%);
    overflow-y: auto;
    overscroll-behavior: contain;
    backdrop-filter: blur(12px);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.38);
    animation: mobileUserMenuIn 0.2s ease;
  }

  .menu-meta-grid,
  .menu-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .menu-header {
    flex-direction: row;
    justify-content: flex-start;
    text-align: left;
    padding: 12px 14px;
    gap: 8px;
  }

  .menu-body {
    padding: 12px;
    gap: 10px;
  }

  .menu-avatar {
    width: 44px;
    height: 44px;
  }

  .menu-user-info {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
  }

  .menu-username {
    font-size: 15px;
    margin-bottom: 4px;
  }

  .menu-level {
    justify-content: flex-start;
    font-size: 11px;
  }

  .menu-meta-item {
    padding: 8px 10px;
  }

  .menu-meta-label {
    font-size: 11px;
    margin-bottom: 4px;
  }

  .menu-meta-value {
    font-size: 12px;
  }

  .menu-sync-card {
    padding: 10px 12px;
  }

  .menu-sync-row {
    margin-bottom: 4px;
  }

  .menu-sync-title {
    font-size: 13px;
  }

  .menu-sync-time,
  .menu-sync-description {
    font-size: 12px;
  }

  .menu-stat-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .menu-stat-item {
    gap: 3px;
    padding: 8px 4px;
    border-radius: 10px;
  }

  .menu-stat-value {
    font-size: 14px;
    line-height: 1;
  }

  .menu-stat-label {
    font-size: 10px;
  }

  .menu-item {
    padding: 10px 12px;
    font-size: 13px;
  }

  .menu-note {
    font-size: 11px;
  }

  .search-input,
  .search-history,
  .tabs,
  .pagination-btn,
  .page-number {
    backdrop-filter: blur(10px);
    justify-content: center;
  }

  .search-input:focus {
    box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1),
      0 6px 18px rgba(14, 165, 233, 0.2);
  }

  .search-glow,
  .search-button::before {
    display: none;
  }

  .confirm-modal-overlay {
    backdrop-filter: blur(4px);
  }
}

@media (max-width: 480px) {
  .home-container {
    padding: calc(10px + var(--safe-area-top))
      calc(10px + var(--safe-area-right))
      calc(var(--player-bar-reserved-height) + 10px + var(--safe-area-bottom))
      calc(10px + var(--safe-area-left));
  }

  .hero-section {
    margin: 10px 0 14px;
  }

  .search-form {
    gap: 6px;
  }

  .search-input {
    padding: 10px 12px 10px 38px;
  }

  .search-icon {
    left: 12px;
    width: 20px;
    height: 20px;
  }

  .search-button {
    padding: 10px 12px;
    gap: 4px;
    border-radius: 12px;
  }

  .search-button span {
    font-size: 12px;
  }

  .tabs-container {
    margin-bottom: 10px;
  }

  .tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    padding: 5px;
    border-radius: 14px;
  }

  .tab {
    justify-content: center;
    padding: 7px 4px;
    border-radius: 10px;
    font-size: 13px;
    line-height: 1;
  }

  .tab .iconify {
    width: 15px;
    height: 15px;
  }

  .tab span {
    white-space: nowrap;
  }

  .results-container {
    scroll-margin-top: calc(70px + var(--safe-area-top));
  }

  .user-info {
    padding-right: 6px;
  }

  .user-name {
    max-width: 56px;
  }

  .user-chevron {
    display: none;
  }

  .login-link {
    min-height: 34px;
    padding: 0 10px;
    gap: 6px;
  }

  .user-menu {
    width: min(300px, calc(100vw - 20px));
  }

  .menu-stat-grid {
    gap: 4px;
  }

  .menu-stat-item {
    padding: 7px 2px;
  }

  .menu-stat-value {
    font-size: 13px;
  }

  .menu-stat-label {
    font-size: 9px;
  }
}

@media (max-width: 375px) {
  .tabs {
    gap: 4px;
    padding: 4px;
  }

  .tab .iconify {
    width: 14px;
    height: 14px;
  }

  .history-label {
    display: none;
  }
}

@keyframes mobileUserMenuIn {
  from {
    opacity: 0;
    transform: translate(-50%, -8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
}
</style>
