<template>
  <div class="home-container">
    <div class="gradient-orbs">
      <div class="orb orb-1"></div>
      <div class="orb orb-2"></div>
      <div class="orb orb-3"></div>
    </div>

    <TopNavAccount
      :user-info="userInfo"
      :is-syncing="isSyncing"
      :is-page-refreshing="isPageRefreshing"
      :show-user-menu="showUserMenu"
      :account-user-id-label="accountUserIdLabel"
      :account-sync-scope-label="accountSyncScopeLabel"
      :account-sync-status="accountSyncStatus"
      :account-sync-snapshot="accountSyncSnapshot"
      :hide-actions="hideTopNavActions"
      @toggle-user-menu="toggleUserMenu"
      @page-refresh="handlePageRefresh"
      @user-menu-refresh="handleUserMenuRefresh"
      @open-settings="openSettingsFromMenu"
      @request-logout="requestLogoutConfirm"
      @open-login="openLoginModal"
    />

    <BilibiliLoginModal
      v-if="showLoginModal"
      :visible="showLoginModal"
      @close="closeLoginModal"
      @login-success="handleLoginSuccess"
    />

    <!-- 登录提示弹窗 -->
    <transition name="prompt-fade">
      <div v-if="showLoginPrompt" class="login-prompt-overlay" @click="dismissLoginPrompt">
        <div class="login-prompt-modal" @click.stop>
          <div class="prompt-header">
            <Icon icon="mdi:account-sync" width="32" height="32" class="prompt-icon" />
            <div class="prompt-title">同步您的歌曲数据</div>
          </div>
          <div class="prompt-body">
            <p>
              扫码登录B站账号后，您的播放历史、下载列表、歌单和收藏将自动同步到云端，换设备也能继续听！
            </p>
          </div>
          <div class="prompt-footer">
            <button class="prompt-btn primary" @click="handlePromptClick">点击跳转登录</button>
            <button class="prompt-btn secondary" @click="dismissLoginPrompt">暂不登录</button>
          </div>
        </div>
      </div>
    </transition>

    <SearchSection
      v-if="!hideTopNavActions"
      v-model:keyword="keyword"
      :loading="loading"
      :search-history="searchHistory"
      :suggestions="visibleSearchSuggestions"
      :show-suggestions="showSearchSuggestions"
      @focus="handleInputFocus"
      @input="handleSearchInput"
      @search="handleSearch"
      @history-click="handleHistoryClick"
      @delete-history="deleteHistoryItem"
      @clear-history="confirmClearHistory"
      @close="showSearchHistory = false"
    />

    <Teleport to="body">
      <div v-if="showLogoutConfirm" class="confirm-modal-overlay" @click="cancelLogoutConfirm">
        <div class="confirm-modal" @click.stop>
          <div class="confirm-modal-title">确认退出</div>
          <div class="confirm-modal-content">
            将退出当前设备上的
            {{
              userInfo?.username || '当前账号'
            }}，不会删除云端数据，也不会影响其他设备已保存的数据。
          </div>
          <div class="confirm-modal-actions">
            <button class="confirm-btn cancel" @click="cancelLogoutConfirm">取消</button>
            <button class="confirm-btn confirm" @click="confirmLogout">确定退出</button>
          </div>
        </div>
      </div>
    </Teleport>

    <div class="results-container">
      <div class="tabs-container">
        <div class="tabs" role="tablist" aria-label="内容分类">
          <button
            v-for="tab in NAV_TABS"
            :key="tab.value"
            class="tab"
            :class="{ active: activeTab === tab.value }"
            @click="activeTab = tab.value"
            role="tab"
            :aria-selected="activeTab === tab.value"
          >
            <Icon :icon="tab.icon" width="18" height="18" />
            <span>{{ tab.label }}</span>
          </button>
        </div>
        <button
          class="tabs-mobile-trigger"
          type="button"
          aria-label="切换内容分类"
          aria-haspopup="dialog"
          :aria-expanded="showMobileNavSheet"
          @click="showMobileNavSheet = true"
        >
          <span class="tabs-mobile-trigger-icon">
            <Icon :icon="activeTabMeta.icon" width="18" height="18" />
          </span>
          <span class="tabs-mobile-trigger-text">
            <span class="tabs-mobile-trigger-caption">当前分类</span>
            <span class="tabs-mobile-trigger-label">{{ activeTabMeta.label }}</span>
          </span>
          <span class="tabs-mobile-trigger-action">
            <span>切换</span>
            <Icon
              icon="mdi:chevron-down"
              width="18"
              height="18"
              class="tabs-mobile-trigger-chevron"
            />
          </span>
        </button>
      </div>

      <Teleport to="body">
        <transition name="nav-sheet">
          <div v-if="showMobileNavSheet" class="nav-sheet-overlay" @click="closeMobileNavSheet">
            <div
              class="nav-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="内容分类"
              @click.stop
            >
              <div class="nav-sheet-handle"></div>
              <div class="nav-sheet-header">
                <div class="nav-sheet-title">内容分类</div>
                <div class="nav-sheet-hint">选择一个分类查看内容</div>
              </div>
              <div class="nav-sheet-list">
                <button
                  v-for="tab in NAV_TABS"
                  :key="tab.value"
                  type="button"
                  class="nav-sheet-item"
                  :class="{ active: activeTab === tab.value }"
                  :aria-current="activeTab === tab.value ? 'page' : undefined"
                  @click="selectMobileTab(tab.value)"
                >
                  <span class="nav-sheet-item-icon">
                    <Icon :icon="tab.icon" width="20" height="20" />
                  </span>
                  <span class="nav-sheet-item-text">
                    <span class="nav-sheet-item-label">{{ tab.label }}</span>
                    <span class="nav-sheet-item-desc">{{ tab.desc }}</span>
                  </span>
                  <Icon
                    v-if="activeTab === tab.value"
                    icon="mdi:check"
                    width="18"
                    height="18"
                    class="nav-sheet-check"
                  />
                </button>
              </div>
            </div>
          </div>
        </transition>
      </Teleport>

      <transition name="fade-slide" mode="out-in">
        <div v-if="activeTab === 'search'" key="search" class="tab-content">
          <SearchResults
            :tracks="tracks"
            :loading="loading"
            :searched="searched"
            :error-message="searchError"
            :current-page="currentPage"
            :total-pages="totalPages"
            @play="handlePlay"
            @prev="handlePrevPage"
            @next="handleNextPage"
            @page="handlePageClick"
            @retry="handleSearch"
          />
        </div>

        <div v-else-if="activeTab === 'history'" key="history" class="tab-content">
          <PlayHistory />
        </div>

        <div v-else-if="activeTab === 'downloads'" key="downloads" class="tab-content">
          <DownloadList />
        </div>

        <div v-else-if="activeTab === 'local'" key="local" class="tab-content">
          <LocalMusic />
        </div>

        <div v-else-if="activeTab === 'playlists'" key="playlists" class="tab-content">
          <PlaylistManager />
        </div>

        <div v-else-if="activeTab === 'favorites'" key="favorites" class="tab-content">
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
  watch,
} from 'vue'
import { useAudioStore } from '../stores/audio'
import { useQueuePanel } from '../composables/useQueuePanel'
import { bilibiliApi } from '../api'
import TopNavAccount from '../components/TopNavAccount.vue'
import SearchSection from '../components/SearchSection.vue'
import { Icon } from '@iconify/vue/offline'
import http from '../api/http'
import { API_BASE_URL } from '../config/api'
import userDataApi from '../api/userData'
import { toastInfo, toastSuccess } from '../utils/toast'
import { getErrorMessage } from '../utils/error'
import {
  readAccountJsonStorage,
  readAccountTextStorage,
  removeAccountStorage,
  writeAccountTextStorage,
  writeAccountJsonStorage,
} from '../utils/accountStorage'
import { useRouter, useRoute } from 'vue-router'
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

const PlayHistory = defineAsyncComponent(() => import('../components/PlayHistory.vue'))
const BilibiliLoginModal = defineAsyncComponent(
  () => import('../components/BilibiliLoginModal.vue')
)
const DownloadList = defineAsyncComponent(() => import('../components/DownloadList.vue'))
const LocalMusic = defineAsyncComponent(() => import('../components/LocalMusic.vue'))
const PlaylistManager = defineAsyncComponent(() => import('../components/PlaylistManager.vue'))
const MyFavorites = defineAsyncComponent(() => import('../components/MyFavorites.vue'))
const SearchResults = defineAsyncComponent(() => import('../components/SearchResults.vue'))

const router = useRouter()
const route = useRoute()
const audioStore = useAudioStore()
const { openQueuePanel } = useQueuePanel()
const keyword = ref('')

const NAV_TABS = [
  { value: 'search', label: '搜索结果', icon: 'mdi:search', desc: '搜索并播放 B 站音频' },
  { value: 'history', label: '播放历史', icon: 'mdi:history', desc: '最近播放过的歌曲' },
  { value: 'downloads', label: '下载列表', icon: 'mdi:download', desc: '已下载到本地的音频' },
  { value: 'local', label: '云端音乐', icon: 'mdi:cloud-outline', desc: '上传到云端的音乐' },
  { value: 'playlists', label: '我的歌单', icon: 'mdi:playlist-music', desc: '管理你收藏的歌单' },
  { value: 'favorites', label: '我的最爱', icon: 'mdi:heart', desc: '收藏的歌曲列表' },
]
const HOME_TABS = NAV_TABS.map((tab) => tab.value)
const resolveInitialTab = () => {
  const queryTab = typeof route.query.tab === 'string' ? route.query.tab : ''
  return HOME_TABS.includes(queryTab) ? queryTab : 'search'
}
const activeTab = ref(resolveInitialTab())
const activeTabMeta = computed(
  () => NAV_TABS.find((tab) => tab.value === activeTab.value) || NAV_TABS[0]
)
const showMobileNavSheet = ref(false)
const selectMobileTab = (tab) => {
  if (HOME_TABS.includes(tab)) {
    activeTab.value = tab
  }
  showMobileNavSheet.value = false
}
const closeMobileNavSheet = () => {
  showMobileNavSheet.value = false
}
const handleNavSheetKeydown = (event) => {
  if (event.key === 'Escape' && showMobileNavSheet.value) {
    event.preventDefault()
    closeMobileNavSheet()
  }
}

watch(
  () => route.query.tab,
  (tab) => {
    if (tab === 'queue') {
      openQueuePanel()
      return
    }
    if (typeof tab === 'string' && HOME_TABS.includes(tab)) {
      activeTab.value = tab
    }
  }
)
const loading = ref(false)
const allTracks = ref([])
const currentPage = ref(1)
const totalPages = ref(1)
const searched = ref(false)
const searchError = ref('')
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
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
const AUTO_SYNC_INTERVAL_MS = isMobileClient ? 5 * 60 * 1000 : 2 * 60 * 1000
const SYNC_VISIBILITY_DELAY_MS = isMobileClient ? 1400 : 250
const SYNC_ONLINE_DELAY_MS = isMobileClient ? 2200 : 500
const SYNC_MIN_GAP_MS = isMobileClient ? 45 * 1000 : 20 * 1000
const MOBILE_AUTO_SYNC_DELAY_MS = AUTO_SYNC_INTERVAL_MS
const CONSTRAINED_NETWORK_AUTO_SYNC_DELAY_MS = 8 * 60 * 1000
const SEARCH_API_PAGE_SIZE = 20
const SEARCH_API_MAX_PAGES = 3
const SEARCH_UI_PAGE_SIZE = 10
const MAX_SEARCH_UI_PAGES = (SEARCH_API_PAGE_SIZE * SEARCH_API_MAX_PAGES) / SEARCH_UI_PAGE_SIZE
const SEARCH_SUGGESTION_LIMIT = 8
let activeSearchRequestToken = 0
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
    ? navigator.connection || navigator.mozConnection || navigator.webkitConnection || null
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
  isConstrainedNetwork() ? CONSTRAINED_NETWORK_AUTO_SYNC_DELAY_MS : MOBILE_AUTO_SYNC_DELAY_MS
let loadedSearchApiPages = new Set()
let searchHasMoreApiPages = false

const accountUserId = computed(
  () => userInfo.value?.uid || userInfo.value?.mid || userInfo.value?.id || null
)

const accountUserIdLabel = computed(() =>
  accountUserId.value == null || accountUserId.value === '' ? '未识别' : String(accountUserId.value)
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
    playHistory: Array.isArray(state.playHistory) ? state.playHistory.length : 0,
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
  writeAccountTextStorage(LAST_SYNC_AT_STORAGE_KEY, String(value), accountUserId.value)
}

const tracks = computed(() => {
  const start = (currentPage.value - 1) * SEARCH_UI_PAGE_SIZE
  const end = start + SEARCH_UI_PAGE_SIZE
  return allTracks.value.slice(start, end)
})

const normalizeSuggestionText = (value) => (value == null ? '' : String(value).trim())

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

const confirmClearHistory = () => {
  removeAccountStorage(SEARCH_HISTORY_STORAGE_KEY)
  searchHistory.value = []
  showSearchHistory.value = false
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
  }
}

const handleSearchInput = () => {
  ensureSearchHistoryLoaded()
  showSearchHistory.value = visibleSearchSuggestions.value.length > 0
}

const fetchUserInfo = async (shouldSync = false) => {
  const previousUserId = getCurrentSyncUserId()
  try {
    let sessionUser = null

    try {
      const authResponse = await http.get(`${API_BASE_URL}/auth/me`)
      if (authResponse.data?.success && authResponse.data?.isLoggedIn) {
        sessionUser = authResponse.data.data
      }
    } catch {}

    if (!sessionUser) {
      const bilibiliResponse = await http.get(`${API_BASE_URL}/bilibili/user-info`)
      if (bilibiliResponse.data?.success && bilibiliResponse.data?.isLoggedIn) {
        sessionUser = bilibiliResponse.data.data
      }
    }

    if (sessionUser) {
      userInfo.value = sessionUser
      setStoredUserInfo(sessionUser)
      stopPendingLoginPrompt()
      showLoginPrompt.value = false

      const nextUserId = sessionUser.uid || sessionUser.mid || sessionUser.id || null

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
  } catch (error) {
    // 网络/服务端失败时不直接登出：保留本地已存用户，只在面板上暴露错误
    const storedUser = readStoredUserInfo()
    if (!storedUser) {
      userInfo.value = null
      clearStoredUserInfo()
      applySyncState(getSyncState())
      resetSearchHistoryState()
    }
    lastSyncErrorMessage.value = getErrorMessage(error, '获取账号信息失败')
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
      response.success && response.data ? normalizeSyncStateData(response.data) : {}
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

const scheduleCloudSync = ({ delay = 0, showError = false, force = false } = {}) => {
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
    await Promise.all(registrations.map((registration) => registration.update().catch(() => {})))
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
  showLogoutConfirm.value = false
  try {
    await http.post(`${API_BASE_URL}/auth/logout`, null)
  } catch {}
  try {
    await http.post(`${API_BASE_URL}/bilibili/logout`, null)
  } catch (error) {
    toastInfo(getErrorMessage(error, '退出登录请求失败'))
  }

  userInfo.value = null
  showUserMenu.value = false
  clearStoredUserInfo()

  stopAutoSync()

  applySyncState(getSyncState())
  resetSearchHistoryState()
  lastSyncErrorMessage.value = ''
  refreshAccountPanelState()
}

const handleClickOutside = (e) => {
  if (!e.target.closest('.user-section')) {
    showUserMenu.value = false
  }
}

watch(keyword, () => {
  if (!showSearchHistory.value) {
    return
  }

  if (visibleSearchSuggestions.value.length === 0) {
    showSearchHistory.value = false
  }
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

const updateSearchResults = (requestToken, nextResults, { replace = false } = {}) => {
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
  const loadedPages = Math.max(Math.ceil(allTracks.value.length / SEARCH_UI_PAGE_SIZE), 1)

  totalPages.value = searchHasMoreApiPages
    ? Math.min(Math.max(loadedPages + 1, currentPage.value), MAX_SEARCH_UI_PAGES)
    : Math.max(loadedPages, currentPage.value, 1)
}

const markSearchApiPageLoaded = (page, resultCount) => {
  loadedSearchApiPages.add(page)
  searchHasMoreApiPages = page < SEARCH_API_MAX_PAGES && resultCount === SEARCH_API_PAGE_SIZE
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

  let results
  try {
    results = await bilibiliApi.searchAudio(query, page, SEARCH_API_PAGE_SIZE)
  } catch (error) {
    if (requestToken === activeSearchRequestToken) {
      searchError.value = getErrorMessage(error, '搜索失败，请稍后重试')
      toastInfo(searchError.value)
    }
    return false
  }
  const normalizedResults = Array.isArray(results) ? results : []
  if (requestToken === activeSearchRequestToken) {
    searchError.value = ''
  }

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

const ensureSearchPageLoaded = async (page, requestToken = activeSearchRequestToken) => {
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

  if (requiredTrackCount > allTracks.value.length && safeTargetPage <= MAX_SEARCH_UI_PAGES) {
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

onMounted(async () => {
  if (route.query.tab === 'queue') {
    openQueuePanel()
  }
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
  window.addEventListener('keydown', handleNavSheetKeydown)
})

onUnmounted(() => {
  unbindOutsideClickListener()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('keydown', handleNavSheetKeydown)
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
  searchError.value = ''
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
  } catch (error) {
    if (requestToken === activeSearchRequestToken && !searchError.value) {
      searchError.value = getErrorMessage(error, '搜索失败，请稍后重试')
    }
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
  background: var(--overlay-backdrop);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.login-prompt-modal {
  background: var(--panel-bg-strong);
  border-radius: 20px;
  padding: 32px;
  max-width: 420px;
  width: 90%;
  box-shadow:
    0 20px 60px rgba(0, 0, 0, 0.5),
    0 0 40px rgba(14, 165, 233, 0.3);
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
  background: var(--surface-2);
  color: var(--text-secondary);
  border: 1px solid var(--surface-3);
}

.prompt-btn.secondary:hover {
  background: var(--surface-3);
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
  background: linear-gradient(135deg, var(--dark) 0%, #0a0e27 50%, var(--dark) 100%);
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
  opacity: 0.6;
}

.orb-1 {
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(14, 165, 233, 0.3) 0%, transparent 70%);
  top: -200px;
  left: -200px;
}

.orb-2 {
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(139, 92, 246, 0.3) 0%, transparent 70%);
  top: 50%;
  right: -150px;
}

.orb-3 {
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(236, 72, 153, 0.2) 0%, transparent 70%);
  bottom: -100px;
  left: 30%;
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
  background: var(--panel-bg-soft);
  backdrop-filter: blur(20px);
  padding: 6px;
  border-radius: 16px;
  border: 1px solid var(--surface-2);
}

.tab {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 12px;
  background: transparent;
  border: none;
  border-radius: 12px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.2s ease,
    color 0.2s ease,
    box-shadow 0.2s ease;
  position: relative;
  white-space: nowrap;
}

.tab:hover {
  color: var(--text-primary);
  background: var(--surface-2);
}

.tab.active {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.tabs-mobile-trigger {
  display: none;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid var(--border-default);
  background: var(--panel-bg-soft);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease;
}

.tabs-mobile-trigger:active {
  transform: scale(0.99);
}

.tabs-mobile-trigger-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: var(--text-on-accent);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.3);
}

.tabs-mobile-trigger-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.tabs-mobile-trigger-caption {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
  letter-spacing: 0.2px;
}

.tabs-mobile-trigger-label {
  font-size: 15px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tabs-mobile-trigger-action {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  padding: 5px 8px 5px 10px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.12);
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
}

.tabs-mobile-trigger-chevron {
  color: currentColor;
}

.nav-sheet-overlay {
  position: fixed;
  inset: 0;
  z-index: 9500;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--overlay-backdrop);
  backdrop-filter: blur(6px);
}

.nav-sheet {
  width: 100%;
  max-width: 520px;
  padding: 10px 16px calc(16px + var(--safe-area-bottom));
  border-radius: 22px 22px 0 0;
  border-top: 1px solid var(--border-default);
  background: var(--panel-bg-strong);
  box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.35);
  color: var(--text-primary);
}

.nav-sheet-handle {
  width: 40px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: 2px;
  background: var(--surface-hover);
}

.nav-sheet-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 0 6px 12px;
}

.nav-sheet-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.nav-sheet-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.nav-sheet-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nav-sheet-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease,
    transform 0.15s ease;
}

.nav-sheet-item:active {
  transform: scale(0.985);
}

.nav-sheet-item:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.nav-sheet-item.active {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.12);
  color: var(--primary);
  font-weight: 600;
}

.nav-sheet-item-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--text-secondary);
}

.nav-sheet-item.active .nav-sheet-item-icon {
  background: rgba(14, 165, 233, 0.16);
  color: var(--primary);
}

.nav-sheet-item-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.nav-sheet-item-label {
  font-size: 15px;
  line-height: 1.3;
}

.nav-sheet-item-desc {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-muted);
  line-height: 1.3;
}

.nav-sheet-item.active .nav-sheet-item-desc {
  color: var(--primary);
  opacity: 0.78;
}

.nav-sheet-check {
  margin-left: auto;
  flex-shrink: 0;
  color: var(--primary-light, var(--primary));
}

.nav-sheet-enter-active,
.nav-sheet-leave-active {
  transition: opacity 0.2s ease;
}

.nav-sheet-enter-active .nav-sheet,
.nav-sheet-leave-active .nav-sheet {
  transition: transform 0.22s ease;
}

.nav-sheet-enter-from,
.nav-sheet-leave-to {
  opacity: 0;
}

.nav-sheet-enter-from .nav-sheet,
.nav-sheet-leave-to .nav-sheet {
  transform: translateY(100%);
}

.tab-content {
  animation: fadeIn 0.3s ease;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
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
  background: var(--panel-bg);
  border: 1px solid var(--surface-3);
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
  border: 1px solid var(--surface-3);
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.confirm-btn.cancel:hover {
  background: var(--surface-3);
}

.confirm-btn.confirm {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-color: transparent;
  color: white;
}

.confirm-btn.confirm:hover {
  box-shadow: 0 10px 24px rgba(14, 165, 233, 0.35);
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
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
    padding: calc(14px + var(--safe-area-top)) calc(14px + var(--safe-area-right))
      calc(var(--player-bar-reserved-height) + 14px + var(--safe-area-bottom))
      calc(14px + var(--safe-area-left));
  }

  .gradient-orbs {
    opacity: 0.72;
  }

  .orb {
    filter: blur(56px);
  }

  .tabs {
    display: none;
  }

  .tabs-mobile-trigger {
    display: flex;
  }

  .tabs-container {
    margin-bottom: 12px;
  }

  .nav-sheet-overlay {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .results-container {
    scroll-margin-top: calc(88px + var(--safe-area-top));
  }
  .confirm-modal-overlay {
    backdrop-filter: blur(4px);
  }
}

@media (max-width: 480px) {
  .home-container {
    padding: calc(10px + var(--safe-area-top)) calc(10px + var(--safe-area-right))
      calc(var(--player-bar-reserved-height) + 10px + var(--safe-area-bottom))
      calc(10px + var(--safe-area-left));
  }

  .tabs-container {
    margin-bottom: 10px;
  }

  .nav-sheet {
    padding: 10px 12px calc(14px + var(--safe-area-bottom));
  }

  .nav-sheet-item {
    min-height: 52px;
    padding: 9px 10px;
    gap: 10px;
    font-size: 14px;
  }

  .nav-sheet-item-icon {
    width: 32px;
    height: 32px;
  }

  .nav-sheet-item-label {
    font-size: 14px;
  }

  .tabs-mobile-trigger {
    padding: 9px 10px;
    gap: 10px;
  }

  .tabs-mobile-trigger-label {
    font-size: 14px;
  }

  .results-container {
    scroll-margin-top: calc(70px + var(--safe-area-top));
  }
}
</style>
