<template>
  <Teleport to="body">
    <transition name="queue-panel">
      <div
        v-if="isVisible"
        class="queue-panel-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="播放队列"
        @click="close"
      >
        <div class="queue-panel" role="dialog" aria-modal="true" aria-label="播放队列" @click.stop>
          <div class="queue-panel-header">
            <div class="queue-panel-title">
              <Icon icon="mdi:playlist-music" width="20" height="20" />
              <span>播放队列</span>
              <span v-if="queueCount > 0" class="queue-panel-count">{{ queueCount }}</span>
            </div>
            <button
              class="queue-panel-close"
              type="button"
              aria-label="关闭播放队列"
              @click="close"
            >
              <Icon icon="mdi:close" width="20" height="20" />
            </button>
          </div>
          <div class="queue-panel-body">
            <PlayQueue />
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
import { useQueuePanel } from '../composables/useQueuePanel'
import PlayQueue from './PlayQueue.vue'

const audioStore = useAudioStore()
const { isQueuePanelVisible, closeQueuePanel } = useQueuePanel()

const isVisible = computed(() => isQueuePanelVisible.value)
const queueCount = computed(() => audioStore.playQueue.length)
const close = () => closeQueuePanel()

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
.queue-panel-overlay {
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

.queue-panel {
  width: 100%;
  max-width: 620px;
  height: min(78vh, 640px);
  max-height: 88vh;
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

.queue-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  flex-shrink: 0;
}

.queue-panel-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}

.queue-panel-count {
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

.queue-panel-close {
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

.queue-panel-close:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.queue-panel-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.queue-panel-enter-active,
.queue-panel-leave-active {
  transition: opacity 0.2s ease;
}

.queue-panel-enter-active .queue-panel,
.queue-panel-leave-active .queue-panel {
  transition:
    transform 0.22s ease,
    opacity 0.2s ease;
}

.queue-panel-enter-from,
.queue-panel-leave-to {
  opacity: 0;
}

.queue-panel-enter-from .queue-panel,
.queue-panel-leave-to .queue-panel {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}

@media (max-width: 768px) {
  .queue-panel-overlay {
    align-items: flex-end;
    padding: 0;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .queue-panel {
    max-width: none;
    width: 100%;
    height: min(82vh, 720px);
    height: min(82dvh, 720px);
    max-height: 92vh;
    border-radius: 18px 18px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    padding: 14px 14px calc(16px + var(--safe-area-bottom));
  }

  .queue-panel-enter-from .queue-panel,
  .queue-panel-leave-to .queue-panel {
    transform: translateY(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .queue-panel-enter-active,
  .queue-panel-leave-active,
  .queue-panel-enter-active .queue-panel,
  .queue-panel-leave-active .queue-panel {
    transition: none;
  }
}
</style>
