<template>
  <Teleport to="body">
    <div class="modal-overlay" @click="$emit('close')">
      <div
        class="modal-container"
        role="dialog"
        aria-modal="true"
        aria-label="搜索歌词"
        @click.stop
      >
        <div class="modal-header">
          <h3>搜索歌词</h3>
          <button class="close-btn" @click="$emit('close')" aria-label="关闭">
            <Icon icon="mdi:close" width="20" height="20" />
          </button>
        </div>

        <div class="modal-body">
          <div class="search-box">
            <div class="search-row">
              <div class="input-group">
                <Icon icon="mdi:music-note" width="18" height="18" class="input-icon" />
                <input
                  type="text"
                  v-model="searchTitle"
                  placeholder="歌曲名称"
                  class="search-input"
                  @keyup.enter="handleSearch"
                />
              </div>
              <div class="input-group">
                <Icon icon="mdi:account" width="18" height="18" class="input-icon" />
                <input
                  type="text"
                  v-model="searchArtist"
                  placeholder="歌手"
                  class="search-input"
                  @keyup.enter="handleSearch"
                />
              </div>
            </div>
            <div class="source-row" role="tablist" aria-label="歌词来源">
              <button
                v-for="sourceItem in sourceOptions"
                :key="sourceItem.value"
                type="button"
                class="source-btn"
                role="tab"
                :aria-selected="source === sourceItem.value"
                :class="{ active: source === sourceItem.value }"
                :disabled="searching"
                @click="changeSource(sourceItem.value)"
              >
                {{ sourceItem.label }}
              </button>
            </div>
            <button class="search-btn" @click="handleSearch" :disabled="searching">
              <Icon v-if="!searching" icon="mdi:magnify" width="18" height="18" />
              <div v-else class="btn-spinner"></div>
              <span>{{ searching ? '搜索中' : '搜索歌词' }}</span>
            </button>
          </div>

          <div v-if="searching" class="loading-state">
            <div class="loading-spinner"></div>
            <p>搜索中...</p>
          </div>

          <div v-else-if="results.length === 0 && searched" class="empty-state">
            <Icon icon="mdi:emoticon-sad-outline" width="48" height="48" />
            <p>{{ errorMessage || '未找到歌词' }}</p>
          </div>

          <p v-if="fallbackNotice" class="fallback-notice">{{ fallbackNotice }}</p>

          <div v-else-if="results.length > 0" class="results-container">
            <div
              v-for="item in results"
              :key="item.id"
              class="result-item"
              @click="handleSelect(item)"
            >
              <div class="result-icon">
                <Icon icon="mdi:text-box-multiple" width="20" height="20" />
              </div>
              <div class="result-info">
                <div class="result-title">{{ item.title }}</div>
                <div class="result-artist">{{ item.artist }}</div>
              </div>
              <div class="result-badges">
                <span v-if="item.hasTranslation" class="badge translated">
                  <Icon icon="mdi:translate" width="12" height="12" />
                  双语
                </span>
                <span v-if="item.syncedLyrics" class="badge synced">
                  <Icon icon="mdi:sync" width="12" height="12" />
                  同步
                </span>
                <span v-else-if="item.plainLyrics" class="badge plain">
                  <Icon icon="mdi:text" width="12" height="12" />
                  文本
                </span>
              </div>
              <Icon icon="mdi:chevron-right" width="20" height="20" class="result-arrow" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useAudioStore } from '../stores/audio'
import lyricsApi from '../api/lyrics'
import { Icon } from '@iconify/vue/offline'
import { cleanTitle } from '../utils/cleanTitle'

const props = defineProps({
  title: {
    type: String,
    default: '',
  },
  artist: {
    type: String,
    default: '',
  },
  autoSearch: {
    type: Boolean,
    default: true,
  },
  duration: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['close', 'select'])

const audioStore = useAudioStore()

const searchTitle = ref('')
const searchArtist = ref('')
const results = ref([])
const searching = ref(false)
const searched = ref(false)
const errorMessage = ref('')
const fallbackNotice = ref('')
const source = ref(lyricsApi.DEFAULT_SOURCE || 'netease')
const sourceOptions = lyricsApi.SOURCES

const changeSource = (nextSource) => {
  if (source.value === nextSource || searching.value) return
  source.value = nextSource
  results.value = []
  searched.value = false
  errorMessage.value = ''
  fallbackNotice.value = ''
  if (searchTitle.value.trim()) {
    handleSearch()
  }
}

const handleSearch = async () => {
  if (!searchTitle.value.trim()) return

  searching.value = true
  searched.value = false
  errorMessage.value = ''
  fallbackNotice.value = ''

  try {
    const result = await lyricsApi.searchLyrics(
      searchTitle.value,
      searchArtist.value,
      source.value,
      props.duration
    )

    if (result.success) {
      results.value = result.data || []
      if (result.fallback && result.requestedSource === 'netease') {
        fallbackNotice.value = '网易云歌词接口暂不可用，已自动改用 LRCLIB 结果'
      }

      if (props.autoSearch && results.value.length > 0) {
        const firstSyncedLyrics = results.value.find((item) => item.syncedLyrics)

        if (firstSyncedLyrics) {
          await handleSelect(firstSyncedLyrics)
          return
        }
      }
    } else {
      results.value = []
      errorMessage.value = result.message || '搜索歌词失败'
    }
  } catch (error) {
    results.value = []
    errorMessage.value = error?.message || '搜索歌词失败'
  } finally {
    searching.value = false
    searched.value = true

    audioStore.searchKeyword = null
  }
}

const handleSelect = async (item) => {
  if (item.syncedLyrics || item.plainLyrics) {
    emit('select', item)
    emit('close')
  } else {
    const result = await lyricsApi.getLyrics(item.id, item.source || source.value, {
      title: searchTitle.value,
      artist: searchArtist.value,
      duration: props.duration,
    })
    if (result.success) {
      emit('select', { ...result.data, source: result.data?.source || item.source || source.value })
      emit('close')
    }
  }
}

onMounted(() => {
  if (audioStore.searchKeyword) {
    searchTitle.value = audioStore.searchKeyword
  } else {
    const originalTitle = props.title || ''
    const cleanedTitle = cleanTitle(originalTitle)
    searchTitle.value = cleanedTitle || originalTitle
  }

  searchArtist.value = props.artist || ''

  if (props.autoSearch && searchTitle.value) {
    handleSearch()
  }
})
</script>

<style scoped>
.modal-overlay {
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
  z-index: 999999;
  padding: 20px;
  box-sizing: border-box;
}

.modal-container {
  background: var(--panel-bg);
  backdrop-filter: blur(20px);
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  border: 1px solid var(--surface-3);
  width: 100%;
  max-width: 550px;
  min-height: 500px;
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
  flex-shrink: 0;
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.close-btn {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  border: 1px solid var(--border-default);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.close-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.modal-body {
  padding: 20px 24px 24px;
  overflow-y: auto;
  flex: 1;
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.modal-body::-webkit-scrollbar {
  display: none;
}

.search-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 20px;
}

.search-row {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.source-row {
  display: flex;
  gap: 8px;
}

.source-btn {
  flex: 1;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--surface-3);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.source-btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--primary);
}

.source-btn.active {
  background: linear-gradient(135deg, var(--primary) 0%, #0284c7 100%);
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.source-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.input-group {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.input-icon {
  position: absolute;
  left: 14px;
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 12px 14px 12px 42px;
  border-radius: 10px;
  background: var(--surface-2);
  border: 1px solid var(--surface-3);
  color: var(--text-primary);
  font-size: 14px;
  outline: none;
  transition: all 0.2s;
  box-sizing: border-box;
}

.search-input::placeholder {
  color: var(--text-muted);
}

.search-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
}

.search-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 20px;
  border-radius: 10px;
  border: none;
  background: linear-gradient(135deg, var(--primary) 0%, #0284c7 100%);
  color: white;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.3);
  width: 100%;
}

.search-btn:hover:not(:disabled) {
  box-shadow: 0 6px 16px rgba(14, 165, 233, 0.4);
  transform: translateY(-1px);
}

.search-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--border-strong);
  border-top: 2px solid white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.loading-state,
.empty-state {
  padding: 60px 20px;
  text-align: center;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--surface-3);
  border-top: 3px solid var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

.fallback-notice {
  margin: -12px 0 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.12);
  color: #d97706;
  font-size: 12px;
  line-height: 1.5;
}

.results-container {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.result-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--surface-1);
  border: 1px solid var(--surface-2);
  cursor: pointer;
  transition: all 0.2s;
}

.result-item:hover {
  background: var(--surface-2);
  border-color: rgba(14, 165, 233, 0.3);
  transform: translateX(4px);
}

.result-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(139, 92, 246, 0.2));
  color: var(--primary);
  flex-shrink: 0;
}

.result-info {
  flex: 1;
  min-width: 0;
}

.result-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.result-artist {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.result-badges {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 600;
}

.badge.synced {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.badge.plain {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
}

.badge.translated {
  background: rgba(139, 92, 246, 0.16);
  color: #a78bfa;
}

.result-arrow {
  color: var(--text-muted);
  flex-shrink: 0;
  opacity: 0;
  transition: all 0.2s;
  transform: translateX(-8px);
}

.result-item:hover .result-arrow {
  opacity: 1;
  transform: translateX(0);
  color: var(--primary);
}
</style>
