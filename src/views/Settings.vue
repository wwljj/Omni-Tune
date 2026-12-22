<template>
  <div class="settings-container">
    <div class="settings-header">
      <button class="back-btn"
              @click="goBack"
              title="返回">
        <Icon icon="mdi:arrow-left"
              width="24"
              height="24" />
      </button>
      <h2 class="settings-title">
        <Icon icon="mdi:cog"
              width="32"
              height="32" />
        设置
      </h2>
      <div class="header-spacer"></div>
    </div>

    <div class="settings-content">
      <transition-group name="fade-slide"
                        tag="div"
                        class="settings-grid">
        <div key="theme"
             class="setting-card">
          <div class="card-header">
            <div class="card-icon">
              <Icon icon="mdi:palette"
                    width="24"
                    height="24" />
            </div>
            <div class="card-title">
              <h3>主题设置</h3>
              <p>自定义你的界面风格</p>
            </div>
          </div>

          <div class="card-content">
            <div class="theme-section">
              <h4>预设主题</h4>
              <div class="color-options">
                <div v-for="theme in themes"
                     :key="theme.name"
                     class="color-option"
                     :class="{ 'active': currentTheme === theme.name }"
                     @click="changeTheme(theme.name)">
                  <div class="color-preview"
                       :style="{ background: theme.primary }">
                    <Icon v-if="currentTheme === theme.name"
                          icon="mdi:check"
                          width="20"
                          height="20" />
                  </div>
                  <span>{{ theme.label }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div key="sync"
             class="setting-card">
          <div class="card-header">
            <div class="card-icon">
              <Icon icon="mdi:cloud-sync"
                    width="24"
                    height="24" />
            </div>
            <div class="card-title">
              <h3>数据同步</h3>
              <p>同步您的数据到云端</p>
            </div>
          </div>

          <div class="card-content">
            <div class="sync-section">
              <div class="sync-info">
                <div class="sync-item">
                  <Icon icon="mdi:history"
                        width="20"
                        height="20" />
                  <span>播放历史: {{ playHistoryCount }} 首</span>
                </div>
                <div class="sync-item">
                  <Icon icon="mdi:playlist-music"
                        width="20"
                        height="20" />
                  <span>我的歌单: {{ playlistsCount }} 个</span>
                </div>
                <div class="sync-item">
                  <Icon icon="mdi:heart"
                        width="20"
                        height="20" />
                  <span>我的最爱: {{ favoritesCount }} 首</span>
                </div>
                <div class="sync-item">
                  <Icon icon="mdi:download"
                        width="20"
                        height="20" />
                  <span>下载列表: {{ downloadsCount }} 个</span>
                </div>
              </div>

              <div class="sync-actions">
                <button class="sync-btn"
                        @click="syncToCloud"
                        :disabled="isSyncing">
                  <Icon :icon="isSyncing ? 'mdi:loading' : 'mdi:cloud-upload'"
                        :class="{ 'spinning': isSyncing }"
                        width="20"
                        height="20" />
                  {{ isSyncing ? '同步中..' : '上传到云端' }}
                </button>
                <button class="sync-btn download"
                        @click="syncFromCloud"
                        :disabled="isSyncing">
                  <Icon :icon="isSyncing ? 'mdi:loading' : 'mdi:cloud-download'"
                        :class="{ 'spinning': isSyncing }"
                        width="20"
                        height="20" />
                  {{ isSyncing ? '同步中..' : '从云端下载' }}
                </button>
              </div>

              <div v-if="syncStatus"
                   class="sync-status"
                   :class="syncStatus.type">
                <Icon :icon="syncStatus.type === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'"
                      width="20"
                      height="20" />
                <span>{{ syncStatus.message }}</span>
              </div>
            </div>
          </div>
        </div>

        <div key="status"
             class="setting-card status-card">
          <div class="card-header">
            <div class="card-icon">
              <Icon icon="mdi:chart-box"
                    width="24"
                    height="24" />
            </div>
            <div class="card-title">
              <h3>系统状态</h3>
              <p>当前配置信息</p>
            </div>
          </div>

          <div class="card-content">
            <div class="status-grid">
              <div class="status-item">
                <div class="status-icon"
                     :class="isLoggedIn ? 'success' : 'warning'">
                  <Icon :icon="isLoggedIn ? 'mdi:account-check' : 'mdi:account-off'"
                        width="32"
                        height="32" />
                </div>
                <div class="status-info">
                  <span class="status-label">账号状态</span>
                  <span class="status-value"
                        :class="isLoggedIn ? 'success' : 'warning'">
                    {{ isLoggedIn ? currentUserLabel : '未登录' }}
                  </span>
                </div>
              </div>

              <div class="status-item">
                <div class="status-icon primary">
                  <Icon icon="mdi:account-sync"
                        width="32"
                        height="32" />
                </div>
                <div class="status-info">
                  <span class="status-label">同步范围</span>
                  <span class="status-value">{{ syncScopeLabel }}</span>
                </div>
              </div>

              <div class="status-item">
                <div class="status-icon primary">
                  <Icon icon="mdi:palette"
                        width="32"
                        height="32" />
                </div>
                <div class="status-info">
                  <span class="status-label">当前主题</span>
                  <span class="status-value">{{ currentThemeName }}</span>
                </div>
              </div>
            </div>

            <div class="cache-summary">
              <div class="cache-summary-info">
                <div class="cache-summary-title">歌词缓存</div>
                <div class="cache-summary-text">当前设备已缓存 {{ lyricCacheCount }} 首歌词，可查看详情后按需删除。</div>
              </div>
              <button class="cache-detail-btn"
                      @click="openLyricCacheModal">
                查看详情
              </button>
            </div>

            <div class="cache-summary">
              <div class="cache-summary-info">
                <div class="cache-summary-title">歌曲缓存</div>
                <div class="cache-summary-text">
                  当前设备已缓存 {{ audioCacheStats.count }} 首歌曲，占用 {{ audioCacheSizeText }} / {{ audioCacheMaxSizeText }}。
                </div>
              </div>
              <button class="cache-detail-btn"
                      :disabled="isClearingAudioCache || audioCacheStats.count === 0"
                      @click="clearAllAudioCaches">
                {{ isClearingAudioCache ? '清理中' : '清空歌曲缓存' }}
              </button>
            </div>
          </div>
        </div>

        <div key="about"
             class="setting-card about-card">
          <div class="card-header">
            <div class="card-icon">
              <Icon icon="mdi:information"
                    width="24"
                    height="24" />
            </div>
            <div class="card-title">
              <h3>关于</h3>
              <p>应用信息</p>
            </div>
          </div>

          <div class="card-content">
            <div class="about-content">
              <div class="app-logo">
                <Icon icon="mdi:music-circle"
                      width="48"
                      height="48" />
              </div>
              <div class="app-info">
                <h4>B站音频播放器</h4>
                <p class="version">版本 1.0.0</p>
                <p class="description">一个简洁优雅的B站音频播放器</p>
              </div>
            </div>
          </div>
        </div>
      </transition-group>
    </div>

    <Teleport to="body">
      <div v-if="showLyricCacheModal"
           class="cache-modal-overlay"
           @click="closeLyricCacheModal">
        <div class="cache-modal"
             @click.stop>
          <div class="cache-modal-header">
            <div>
              <h3>歌词缓存详情</h3>
              <p>共 {{ lyricCacheCount }} 条，可勾选后批量删除。</p>
            </div>
            <button class="cache-modal-close"
                    @click="closeLyricCacheModal"
                    title="关闭">
              <Icon icon="mdi:close"
                    width="20"
                    height="20" />
            </button>
          </div>

          <div class="cache-modal-toolbar">
            <label class="cache-select-all">
              <input type="checkbox"
                     :checked="allLyricCachesSelected"
                     @change="toggleAllLyricCaches" />
              <span>全选</span>
            </label>
            <div class="cache-toolbar-actions">
              <span class="cache-selected-count">已选 {{ selectedLyricCacheCount }} 条</span>
              <button class="cache-toolbar-btn danger"
                      :disabled="selectedLyricCacheCount === 0"
                      @click="removeSelectedLyricCaches">
                删除选中
              </button>
              <button class="cache-toolbar-btn"
                      :disabled="lyricCacheCount === 0"
                      @click="clearAllLyricCaches">
                清空全部
              </button>
            </div>
          </div>

          <div v-if="lyricCacheEntries.length === 0"
               class="cache-empty-state">
            <Icon icon="mdi:file-document-remove-outline"
                  width="42"
                  height="42" />
            <p>当前没有歌词缓存</p>
          </div>

          <div v-else
               class="cache-entry-list">
            <div v-for="entry in lyricCacheEntries"
                 :key="entry.bvid"
                 class="cache-entry-item">
              <label class="cache-entry-select">
                <input type="checkbox"
                       :checked="selectedLyricCacheIds.includes(entry.bvid)"
                       @change="toggleLyricCacheSelection(entry.bvid)" />
              </label>

              <div class="cache-entry-content">
                <div class="cache-entry-title">{{ entry.title }}</div>
                <div class="cache-entry-meta">
                  <span>{{ entry.lineCount }} 行</span>
                  <span>{{ formatCacheTime(entry.time) }}</span>
                  <span>{{ entry.bvid }}</span>
                </div>
                <div v-if="entry.preview"
                     class="cache-entry-preview">{{ entry.preview }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import userDataApi from '../api/userData'
import { toastSuccess } from '../utils/toast'
import {
  getCurrentSyncUserId,
  getSyncState,
  markCollectionCleared,
  markItemDeleted,
  mergeSyncState,
  writeSyncState,
} from '../utils/syncData'
import {
  clearLyricCache,
  getLyricCacheCount,
  getLyricCacheEntries,
  removeLyricCache,
  removeLyricCaches,
} from '../utils/lyricCache'
import { clearAudioCache, getAudioCacheStats } from '../utils/audioCache'
import { readStoredUserInfo } from '../utils/userInfoStorage'

const router = useRouter()
const isSyncing = ref(false)
const syncStatus = ref(null)
const syncVersion = ref(0)
const lyricCacheEntries = ref([])
const lyricCacheCount = ref(0)
const showLyricCacheModal = ref(false)
const selectedLyricCacheIds = ref([])
const audioCacheStats = ref({
  count: 0,
  size: 0,
  maxSize: 0,
})
const isClearingAudioCache = ref(false)

const getStoredItemCount = (collectionKey) => {
  syncVersion.value
  const state = getSyncState()
  return Array.isArray(state?.[collectionKey]) ? state[collectionKey].length : 0
}

const playHistoryCount = computed(() => {
  return getStoredItemCount('playHistory')
})

const playlistsCount = computed(() => {
  return getStoredItemCount('playlists')
})

const favoritesCount = computed(() => {
  return getStoredItemCount('favorites')
})

const downloadsCount = computed(() => {
  return getStoredItemCount('downloads')
})

const themes = [
  { name: 'default', label: '默认蓝', primary: '#0ea5e9' },
  { name: 'purple', label: '优雅紫', primary: '#8b5cf6' },
  { name: 'pink', label: '浪漫粉', primary: '#ec4899' },
  { name: 'green', label: '清新绿', primary: '#10b981' },
  { name: 'orange', label: '活力橙', primary: '#f97316' },
  { name: 'red', label: '热情红', primary: '#ef4444' },
]

const currentTheme = ref('default')
const currentThemeName = computed(() => {
  const theme = themes.find((t) => t.name === currentTheme.value)
  return theme ? theme.label : '自定义'
})

const currentUserInfo = computed(() => readStoredUserInfo())

const isLoggedIn = computed(() => !!currentUserInfo.value)

const currentUserLabel = computed(() => {
  const username =
    currentUserInfo.value?.username || currentUserInfo.value?.uname
  const uid =
    currentUserInfo.value?.uid ||
    currentUserInfo.value?.mid ||
    currentUserInfo.value?.id ||
    null

  if (!username && !uid) {
    return '未登录'
  }

  if (!username) {
    return `UID ${uid}`
  }

  return uid ? `${username} · UID ${uid}` : username
})

const syncScopeLabel = computed(() => {
  const syncUserId = getCurrentSyncUserId()
  return syncUserId == null || syncUserId === ''
    ? '游客本地数据'
    : `账号 ${syncUserId}`
})

const goBack = () => {
  router.back()
}

onMounted(async () => {
  syncVersion.value += 1
  loadThemeSettings()
  refreshLyricCacheState()
  await refreshAudioCacheState()
})

const refreshLyricCacheState = () => {
  lyricCacheEntries.value = getLyricCacheEntries()
  lyricCacheCount.value = getLyricCacheCount()
  selectedLyricCacheIds.value = selectedLyricCacheIds.value.filter((id) =>
    lyricCacheEntries.value.some((entry) => entry.bvid === id)
  )
}

const formatBytes = (bytes = 0) => {
  const value = Number(bytes) || 0
  if (value < 1024) {
    return `${value} B`
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`
  }

  if (value < 1024 * 1024 * 1024) {
    return `${(value / 1024 / 1024).toFixed(1)} MB`
  }

  return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
}

const refreshAudioCacheState = async () => {
  audioCacheStats.value = await getAudioCacheStats()
}

const audioCacheSizeText = computed(() =>
  formatBytes(audioCacheStats.value.size)
)

const audioCacheMaxSizeText = computed(() =>
  formatBytes(audioCacheStats.value.maxSize)
)

const loadThemeSettings = () => {
  const savedTheme = localStorage.getItem('theme')
  if (savedTheme) {
    currentTheme.value = savedTheme
    applyTheme(savedTheme)
  }
}

const changeTheme = (themeName) => {
  currentTheme.value = themeName
  localStorage.setItem('theme', themeName)
  applyTheme(themeName)
}

const applyTheme = (themeName) => {
  const theme = themes.find((t) => t.name === themeName)
  if (theme) {
    document.documentElement.style.setProperty('--primary', theme.primary)
  }
}

const selectedLyricCacheCount = computed(
  () => selectedLyricCacheIds.value.length
)

const allLyricCachesSelected = computed(() => {
  return (
    lyricCacheEntries.value.length > 0 &&
    selectedLyricCacheIds.value.length === lyricCacheEntries.value.length
  )
})

const formatCacheTime = (timestamp) => {
  if (!timestamp) {
    return '未知时间'
  }

  return new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const openLyricCacheModal = () => {
  refreshLyricCacheState()
  showLyricCacheModal.value = true
}

const closeLyricCacheModal = () => {
  showLyricCacheModal.value = false
}

const toggleLyricCacheSelection = (bvid) => {
  const current = new Set(selectedLyricCacheIds.value)
  if (current.has(bvid)) {
    current.delete(bvid)
  } else {
    current.add(bvid)
  }
  selectedLyricCacheIds.value = Array.from(current)
}

const toggleAllLyricCaches = () => {
  if (allLyricCachesSelected.value) {
    selectedLyricCacheIds.value = []
    return
  }

  selectedLyricCacheIds.value = lyricCacheEntries.value.map(
    (entry) => entry.bvid
  )
}

const removeSingleLyricCache = (bvid) => {
  removeLyricCache(bvid)
  markItemDeleted('lyricCaches', bvid)
  refreshLyricCacheState()
}

const removeSelectedLyricCaches = () => {
  if (selectedLyricCacheIds.value.length === 0) {
    return
  }

  if (
    !window.confirm(
      `确定删除选中的 ${selectedLyricCacheIds.value.length} 条歌词缓存吗？`
    )
  ) {
    return
  }

  removeLyricCaches(selectedLyricCacheIds.value)
  selectedLyricCacheIds.value.forEach((cacheKey) => {
    markItemDeleted('lyricCaches', cacheKey)
  })
  refreshLyricCacheState()
}

const clearAllLyricCaches = () => {
  if (!window.confirm('确定清空全部歌词缓存吗？')) {
    return
  }

  clearLyricCache()
  markCollectionCleared('lyricCaches')
  refreshLyricCacheState()
}

const clearAllAudioCaches = async () => {
  if (!window.confirm('确定清空全部歌曲缓存吗？清空后歌曲仍可正常在线播放。')) {
    return
  }

  isClearingAudioCache.value = true
  try {
    await clearAudioCache()
    await refreshAudioCacheState()
    toastSuccess('歌曲缓存已清空')
  } finally {
    isClearingAudioCache.value = false
  }
}

const syncToCloud = async () => {
  isSyncing.value = true
  syncStatus.value = null

  try {
    const localState = getSyncState()
    const response = await userDataApi.saveAllData(localState, {
      mergeWithCloud: true,
    })

    if (response.success) {
      if (response.data) {
        writeSyncState(mergeSyncState(localState, response.data))
        syncVersion.value += 1
      }

      syncStatus.value = {
        type: 'success',
        message: '数据已成功上传到云端！',
      }
    } else {
      throw new Error(response.message || '上传失败')
    }
  } catch (error) {
    syncStatus.value = {
      type: 'error',
      message: '上传失败: ' + error.message,
    }
  } finally {
    isSyncing.value = false
  }
}

const syncFromCloud = async () => {
  isSyncing.value = true
  syncStatus.value = null

  try {
    const localState = getSyncState()
    const response = await userDataApi.getData()

    if (response.success && response.data) {
      const mergedState = mergeSyncState(localState, response.data)
      writeSyncState(mergedState)
      syncVersion.value += 1

      syncStatus.value = {
        type: 'success',
        message: '数据已成功从云端下载！',
      }
    } else {
      syncStatus.value = {
        type: 'error',
        message: '云端暂无数据',
      }
    }
  } catch (error) {
    syncStatus.value = {
      type: 'error',
      message: '下载失败: ' + error.message,
    }
  } finally {
    isSyncing.value = false
  }
}
</script>

<style scoped>
.settings-container {
  min-height: 100dvh;
  height: 100dvh;
  background: linear-gradient(135deg, var(--dark) 0%, var(--dark-light) 100%);
  padding-bottom: calc(40px + env(safe-area-inset-bottom));
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.settings-container::-webkit-scrollbar {
  display: none;
}

.settings-header {
  position: sticky;
  top: 0;
  background: rgba(15, 23, 42, 0.95);
  backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  padding: 14px 22px;
  display: flex;
  align-items: center;
  gap: 14px;
  z-index: 100;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.back-btn {
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: var(--text-primary);
  width: 42px;
  height: 42px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.back-btn:hover {
  background: var(--primary);
  transform: translateX(-4px);
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.4);
}

.settings-title {
  flex: 1;
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 10px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.header-spacer {
  width: 42px;
}

.settings-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 16px 20px 20px;
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.setting-card {
  background: linear-gradient(
    135deg,
    rgba(30, 41, 59, 0.8),
    rgba(15, 23, 42, 0.9)
  );
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  transition: all 0.3s ease;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
}

.setting-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 48px rgba(14, 165, 233, 0.2);
  border-color: rgba(14, 165, 233, 0.3);
}

.card-header {
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.1),
    rgba(14, 165, 233, 0.05)
  );
  padding: 16px 18px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.card-icon {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.card-title h3 {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 4px 0;
}

.card-title p {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0;
}

.card-content {
  padding: 18px;
}

.theme-section {
  margin-bottom: 0;
}

.theme-section:last-child {
  margin-bottom: 0;
}

.theme-section h4 {
  font-size: 14px;
  color: var(--text-secondary);
  margin: 0 0 12px 0;
  font-weight: 500;
}

.color-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.color-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 10px;
  border-radius: 14px;
  border: 2px solid rgba(255, 255, 255, 0.1);
  cursor: pointer;
  transition: all 0.3s ease;
  background: rgba(255, 255, 255, 0.02);
}

.color-option:hover {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.1);
  transform: translateY(-2px);
}

.color-option.active {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.15);
  box-shadow: 0 4px 20px rgba(14, 165, 233, 0.3);
}

.color-preview {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  transition: all 0.3s ease;
}

.color-option.active .color-preview {
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
}

.color-option span {
  font-size: 12px;
  color: var(--text-secondary);
  font-weight: 500;
}

.sync-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sync-info {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
}

.sync-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.02);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
  font-size: 13px;
  transition: all 0.3s ease;
}

.sync-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}

.sync-actions {
  display: flex;
  gap: 10px;
}

.sync-btn {
  flex: 1;
  padding: 12px 16px;
  border: none;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: all 0.3s ease;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.sync-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 24px rgba(14, 165, 233, 0.6);
}

.sync-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.sync-btn.download {
  background: linear-gradient(135deg, #10b981, #34d399);
  box-shadow: 0 4px 16px rgba(16, 185, 129, 0.4);
}

.sync-btn.download:hover:not(:disabled) {
  box-shadow: 0 6px 24px rgba(16, 185, 129, 0.6);
}

.sync-status {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  animation: slideIn 0.3s ease;
}

.sync-status span {
  white-space: normal;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.6;
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.sync-status.success {
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #10b981;
}

.sync-status.error {
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: rgba(255, 255, 255, 0.02);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.status-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}

.status-icon {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
}

.status-icon.success {
  background: linear-gradient(135deg, #10b981, #34d399);
  box-shadow: 0 4px 16px rgba(16, 185, 129, 0.4);
}

.status-icon.warning {
  background: linear-gradient(135deg, #f59e0b, #fbbf24);
  box-shadow: 0 4px 16px rgba(245, 158, 11, 0.4);
}

.status-icon.primary {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.4);
}

.status-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.status-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.status-value.success {
  color: #10b981;
}

.status-value.warning {
  color: #f59e0b;
}

.cache-summary {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.cache-summary-info {
  min-width: 0;
}

.cache-summary-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.cache-summary-text {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.cache-detail-btn {
  flex-shrink: 0;
  padding: 10px 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.cache-detail-btn:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.12);
  border-color: rgba(14, 165, 233, 0.3);
  color: var(--primary);
}

.cache-detail-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cache-modal-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(2, 6, 23, 0.68);
  backdrop-filter: blur(10px);
  z-index: 1300;
}

.cache-modal {
  width: min(920px, 100%);
  max-height: min(80vh, 760px);
  display: flex;
  flex-direction: column;
  background: rgba(15, 23, 42, 0.97);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.cache-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.cache-modal-header h3 {
  margin: 0 0 6px;
  font-size: 20px;
  color: var(--text-primary);
}

.cache-modal-header p {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.cache-modal-close {
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  cursor: pointer;
}

.cache-modal-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.cache-select-all {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.cache-select-all input,
.cache-entry-select input {
  width: 16px;
  height: 16px;
  accent-color: var(--primary);
  cursor: pointer;
}

.cache-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.cache-selected-count {
  font-size: 12px;
  color: var(--text-secondary);
}

.cache-toolbar-btn {
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.cache-toolbar-btn:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.12);
  border-color: rgba(14, 165, 233, 0.3);
}

.cache-toolbar-btn.danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.28);
  color: #f87171;
}

.cache-toolbar-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.cache-empty-state {
  flex: 1;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-secondary);
}

.cache-entry-list {
  flex: 1;
  overflow: auto;
  padding: 8px 20px 20px;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.cache-entry-list::-webkit-scrollbar {
  display: none;
}

.cache-entry-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.cache-entry-item:last-child {
  border-bottom: none;
}

.cache-entry-select {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cache-entry-content {
  min-width: 0;
}

.cache-entry-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.cache-entry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.cache-entry-preview {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.about-content {
  display: flex;
  align-items: center;
  gap: 16px;
}

.app-logo {
  width: 64px;
  height: 64px;
  border-radius: 18px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
}

.app-info h4 {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 8px 0;
}

.version {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0 0 4px 0;
}

.description {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0;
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

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.5s ease;
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(20px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-20px);
}

@media (max-width: 768px) {
  .settings-header {
    padding: 14px 16px;
  }

  .settings-title {
    font-size: 20px;
  }

  .settings-content {
    padding: 14px;
  }

  .settings-grid {
    grid-template-columns: 1fr;
  }

  .color-options {
    grid-template-columns: repeat(3, 1fr);
  }

  .status-grid {
    grid-template-columns: 1fr;
  }

  .cache-summary,
  .cache-modal-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .cache-toolbar-actions {
    justify-content: flex-start;
  }

  .cache-modal {
    max-height: calc(100vh - 24px);
  }

  .cache-entry-item {
    grid-template-columns: auto minmax(0, 1fr);
  }
}
</style>
