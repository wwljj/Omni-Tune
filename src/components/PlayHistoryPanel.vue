<template>
  <Teleport to="body">
    <transition name="history-panel">
      <div
        v-if="isVisible"
        class="history-panel-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="播放历史"
        @click="close"
      >
        <div class="history-panel" @click.stop>
          <div class="history-panel-header">
            <div class="history-panel-title">
              <Icon icon="mdi:history" width="20" height="20" />
              <span>播放历史</span>
              <span v-if="historyCount > 0" class="history-panel-count">{{ historyCount }}</span>
            </div>
            <button
              class="history-panel-close"
              type="button"
              aria-label="关闭播放历史"
              @click="close"
            >
              <Icon icon="mdi:close" width="20" height="20" />
            </button>
          </div>
          <div class="history-panel-body">
            <PlayHistory />
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { useAudioStore } from '../stores/audio'
import { useHistoryPanel } from '../composables/useHistoryPanel'
import PlayHistory from './PlayHistory.vue'

const audioStore = useAudioStore()
const { isHistoryPanelVisible, closeHistoryPanel } = useHistoryPanel()

const isVisible = computed(() => isHistoryPanelVisible.value)
const historyCount = computed(() => audioStore.playHistory.length)
const close = () => closeHistoryPanel()

const handleKeydown = (event) => {
  if (event.key === 'Escape' && isVisible.value) {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown, true)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, true)
})
</script>

<style scoped>
.history-panel-overlay {
  position: fixed;
  inset: 0;
  z-index: 9000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background: var(--overlay-backdrop);
  backdrop-filter: blur(6px);
}

.history-panel {
  width: 100%;
  max-width: 720px;
  height: min(80vh, 680px);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  padding: 16px 18px 18px;
  border-radius: 18px;
  border: 1px solid var(--border-default);
  background: var(--panel-bg-strong);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  color: var(--text-primary);
  overflow: hidden;
}

.history-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  flex-shrink: 0;
}

.history-panel-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}

.history-panel-count {
  min-width: 22px;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  background: var(--surface-3);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  text-align: center;
}

.history-panel-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.2s ease;
}

.history-panel-close:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.history-panel-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.history-panel-enter-active,
.history-panel-leave-active {
  transition: opacity 0.2s ease;
}

.history-panel-enter-active .history-panel,
.history-panel-leave-active .history-panel {
  transition:
    transform 0.22s ease,
    opacity 0.2s ease;
}

.history-panel-enter-from,
.history-panel-leave-to {
  opacity: 0;
}

.history-panel-enter-from .history-panel,
.history-panel-leave-to .history-panel {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}

@media (max-width: 768px) {
  .history-panel-overlay {
    align-items: flex-end;
    padding: 0;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .history-panel {
    max-width: none;
    width: 100%;
    height: min(84vh, 760px);
    height: min(84dvh, 760px);
    max-height: 94vh;
    border-radius: 18px 18px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    padding: 14px 14px calc(16px + var(--safe-area-bottom));
  }

  .history-panel-enter-from .history-panel,
  .history-panel-leave-to .history-panel {
    transform: translateY(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .history-panel-enter-active,
  .history-panel-leave-active,
  .history-panel-enter-active .history-panel,
  .history-panel-leave-active .history-panel {
    transition: none;
  }
}
</style>
