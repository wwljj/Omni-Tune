<template>
  <div class="hero-section">
    <div class="hero-content">
      <div class="search-container" ref="searchContainerRef">
        <form @submit.prevent="$emit('search')" class="search-form" ref="searchFormRef">
          <div class="search-input-wrapper">
            <Icon icon="mdi:magnify" width="24" height="24" class="search-icon" />
            <input
              type="text"
              ref="searchInputRef"
              :value="keyword"
              placeholder="搜索你喜欢的音乐..."
              class="search-input"
              @input="handleInput"
              @focus="$emit('focus')"
              :disabled="loading"
            />
            <div class="search-glow"></div>
          </div>
          <button type="submit" class="search-button" :disabled="loading">
            <Icon v-if="!loading" icon="mdi:search" width="22" height="22" />
            <Icon v-else icon="mdi:loading" width="22" height="22" class="spinning" />
            <span>搜索</span>
          </button>
        </form>

        <div v-if="showSuggestions" ref="searchHistoryRef" class="search-history">
          <div class="history-header">
            <span class="history-title">{{ keyword.trim() ? '猜你想搜' : '搜索历史' }}</span>
            <button
              class="clear-history-btn"
              v-if="!keyword.trim() && searchHistory.length > 0"
              @click="showClearHistoryConfirm = true"
            >
              <Icon icon="mdi:delete-outline" width="16" height="16" />
              清空
            </button>
          </div>
          <div class="history-list">
            <div
              v-for="(item, index) in suggestions"
              :key="`${item.type}-${item.text}-${index}`"
              class="history-item"
            >
              <div
                class="history-item-content"
                @mousedown.prevent="$emit('history-click', item.text)"
              >
                <Icon :icon="item.icon" width="16" height="16" />
                <span class="history-text">{{ item.text }}</span>
                <span v-if="item.label" class="history-label">{{ item.label }}</span>
              </div>
              <button
                v-if="item.type === 'history'"
                class="delete-history-item"
                @mousedown.prevent.stop="$emit('delete-history', item.historyIndex)"
                title="删除"
                aria-label="删除"
              >
                <Icon icon="mdi:close" width="14" height="14" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <Teleport to="body">
    <div
      v-if="showClearHistoryConfirm"
      class="confirm-modal-overlay"
      @click="showClearHistoryConfirm = false"
    >
      <div class="confirm-modal" @click.stop>
        <div class="confirm-modal-title">确认清空</div>
        <div class="confirm-modal-content">确定要清空所有搜索历史吗？此操作不可撤销。</div>
        <div class="confirm-modal-actions">
          <button class="confirm-btn cancel" @click="showClearHistoryConfirm = false">取消</button>
          <button class="confirm-btn confirm" @click="confirmClearHistory">确定清空</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue/offline'

const props = defineProps({
  keyword: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  searchHistory: { type: Array, default: () => [] },
  suggestions: { type: Array, default: () => [] },
  showSuggestions: { type: Boolean, default: false },
})

const emit = defineEmits([
  'update:keyword',
  'search',
  'input',
  'focus',
  'history-click',
  'delete-history',
  'clear-history',
  'close',
])
const searchContainerRef = ref(null)
const searchFormRef = ref(null)
const searchInputRef = ref(null)
const searchHistoryRef = ref(null)
const showClearHistoryConfirm = ref(false)

const confirmClearHistory = () => {
  showClearHistoryConfirm.value = false
  emit('clear-history')
}

let outsideClickBound = false
const handleDocumentClick = (event) => {
  const container = searchContainerRef.value
  if (container && !container.contains(event.target)) {
    emit('close')
  }
}
const bindOutsideClick = () => {
  if (outsideClickBound || typeof document === 'undefined') return
  document.addEventListener('click', handleDocumentClick)
  outsideClickBound = true
}
const unbindOutsideClick = () => {
  if (!outsideClickBound || typeof document === 'undefined') return
  document.removeEventListener('click', handleDocumentClick)
  outsideClickBound = false
}

watch(
  () => props.showSuggestions,
  (visible) => {
    if (visible) {
      bindOutsideClick()
      return
    }
    unbindOutsideClick()
  }
)

onUnmounted(() => {
  unbindOutsideClick()
})

defineExpose({
  searchContainerRef,
  searchFormRef,
  searchInputRef,
  searchHistoryRef,
})

const handleInput = (event) => {
  emit('update:keyword', event.target.value)
  emit('input', event)
}
</script>

<style scoped>
.hero-section {
  position: relative;
  /* 高于 .results-container（z-index: 1）但低于 .top-nav（z-index: 20），
     否则搜索联想下拉会被下方搜索结果列表盖住；也不能盖住右上角账号菜单 */
  z-index: 10;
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
  border: 2px solid var(--border-default);
  border-radius: 14px;
  background: var(--panel-bg-soft);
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
  background: var(--panel-bg-mid);
  box-shadow:
    0 0 0 4px rgba(14, 165, 233, 0.1),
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
  background: radial-gradient(circle, rgba(14, 165, 233, 0.2) 0%, transparent 70%);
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
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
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
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  width: 100%;
  background: var(--panel-bg);
  backdrop-filter: blur(20px);
  border: 2px solid var(--border-default);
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

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--surface-3);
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
  border: 1px solid var(--surface-3);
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
  color: var(--text-secondary);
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

@media (max-width: 768px) {
  .search-input,
  .search-history {
    backdrop-filter: blur(10px);
    justify-content: center;
  }

  .search-input:focus {
    box-shadow:
      0 0 0 3px rgba(14, 165, 233, 0.1),
      0 6px 18px rgba(14, 165, 233, 0.2);
  }

  .search-glow,
  .search-button::before {
    display: none;
  }
}

@media (max-width: 480px) {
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
}

@media (max-width: 375px) {
  .history-label {
    display: none;
  }
}
</style>
