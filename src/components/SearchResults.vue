<template>
  <div class="search-results">
    <div
      v-if="loading"
      class="loading skeleton-loading"
      aria-busy="true"
      aria-label="正在加载搜索结果"
    >
      <div v-for="n in 6" :key="n" class="skeleton-row">
        <div class="skeleton-block skeleton-cover"></div>
        <div class="skeleton-lines">
          <div class="skeleton-block skeleton-line skeleton-line-title"></div>
          <div class="skeleton-block skeleton-line skeleton-line-sub"></div>
        </div>
      </div>
    </div>

    <div v-else-if="tracks.length > 0" class="search-results-shell">
      <div class="list-header">
        <div class="header-song">歌曲</div>
        <div class="header-artist">作者</div>
        <div class="header-actions">操作</div>
      </div>
      <div class="tracks-container">
        <TrackItem
          v-for="track in tracks"
          :key="track.id"
          :track="track"
          :is-active="audioStore.currentAudio?.id === track.id"
          @play="$emit('play', track)"
        />
      </div>
    </div>

    <div v-if="totalPages > 1" class="pagination-container">
      <button class="pagination-btn" :disabled="currentPage === 1" @click="$emit('prev')">
        <Icon icon="mdi:chevron-left" width="20" height="20" />
        上一页
      </button>

      <div class="page-numbers">
        <button
          v-for="page in Math.min(5, totalPages)"
          :key="page"
          class="page-number"
          :class="{ active: currentPage === page }"
          @click="$emit('page', page)"
        >
          {{ page }}
        </button>
        <span v-if="totalPages > 5" class="page-dots">...</span>
        <button
          v-if="totalPages > 5"
          class="page-number"
          :class="{ active: currentPage === totalPages }"
          @click="$emit('page', totalPages)"
        >
          {{ totalPages }}
        </button>
      </div>

      <button class="pagination-btn" :disabled="currentPage === totalPages" @click="$emit('next')">
        下一页
        <Icon icon="mdi:chevron-right" width="20" height="20" />
      </button>
    </div>

    <div v-if="!loading && errorMessage" class="empty-container error-container">
      <div class="empty-icon">
        <Icon icon="mdi:alert-circle-outline" width="64" height="64" />
      </div>
      <p>{{ errorMessage }}</p>
      <button class="retry-button" @click="$emit('retry')">重新搜索</button>
    </div>

    <div v-else-if="!loading && tracks.length === 0" class="empty-container">
      <div class="empty-icon">
        <Icon icon="mdi:music-note-off" width="64" height="64" />
      </div>
      <p v-if="searched">暂无搜索结果</p>
      <p v-else>请输入关键词搜索</p>
    </div>
  </div>
</template>

<script setup>
import { Icon } from '@iconify/vue/offline'
import TrackItem from './TrackItem.vue'
import { useAudioStore } from '../stores/audio'

defineProps({
  tracks: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  searched: { type: Boolean, default: false },
  currentPage: { type: Number, default: 1 },
  totalPages: { type: Number, default: 1 },
  errorMessage: { type: String, default: '' },
})

defineEmits(['play', 'prev', 'next', 'page', 'retry'])

const audioStore = useAudioStore()
</script>

<style lang="less" scoped>
.search-results {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}

/* 以下样式沿用 Home.vue 中搜索 tab 的既有样式（拆分后随组件作用域生效） */
.error-container {
  color: var(--text-muted);
}

.error-container .empty-icon {
  color: var(--error);
}

.retry-button {
  margin-top: 12px;
  padding: 8px 18px;
  border: none;
  border-radius: 10px;
  background: var(--primary);
  color: var(--text-on-accent);
  cursor: pointer;
  font-size: 13px;
}

.retry-button:hover {
  filter: brightness(1.08);
}
.skeleton-loading {
  align-items: stretch;
  gap: 10px;
  padding: 12px 0;
}

.skeleton-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
}

.skeleton-block {
  background: linear-gradient(
    90deg,
    var(--surface-1) 25%,
    var(--surface-3) 50%,
    var(--surface-1) 75%
  );
  background-size: 300% 100%;
  animation: skeletonShimmer 1.4s ease-in-out infinite;
  border-radius: 8px;
}

.skeleton-cover {
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  border-radius: 10px;
}

.skeleton-lines {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton-line {
  height: 12px;
}

.skeleton-line-title {
  width: 42%;
}

.skeleton-line-sub {
  width: 24%;
}

@keyframes skeletonShimmer {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-block {
    animation: none;
  }
}

.loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  color: var(--text-muted);
}

.results-loading-spinner {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 3px solid var(--border-subtle);
  border-top-color: var(--primary);
  animation: spin 0.8s linear infinite;
  margin-bottom: 12px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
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
  background: var(--panel-bg-soft);
  border: 1px solid var(--surface-3);
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.pagination-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.pagination-btn:not(:disabled):hover {
  background: var(--surface-2);
  border-color: var(--primary);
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
  background: var(--panel-bg-soft);
  border: 1px solid var(--surface-3);
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.page-number:hover {
  background: var(--surface-2);
  border-color: var(--primary);
}

.page-number.active {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-color: transparent;
  color: var(--text-on-accent);
}

.page-dots {
  color: var(--text-muted);
}

.empty-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  color: var(--text-muted);
}

.empty-icon {
  margin-bottom: 12px;
  color: var(--text-muted);
}

@media (max-width: 768px) {
  .pagination-container {
    margin-top: 20px;
    gap: 10px;
  }

  .pagination-btn {
    padding: 10px 14px;
    font-size: 13px;
  }

  .page-number {
    min-width: 36px;
    height: 36px;
  }
}
</style>
