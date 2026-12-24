<template>
  <Teleport to="body">
    <div
      v-if="isVisible"
      class="shortcuts-help-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="键盘快捷键"
      @click="close"
    >
      <div class="shortcuts-help-modal" @click.stop>
        <div class="shortcuts-help-header">
          <h3>键盘快捷键</h3>
          <button
            class="shortcuts-help-close"
            type="button"
            aria-label="关闭快捷键面板"
            @click="close"
          >
            <Icon icon="mdi:close" width="20" height="20" />
          </button>
        </div>
        <ul class="shortcuts-help-list">
          <li v-for="item in shortcutItems" :key="item.label" class="shortcuts-help-item">
            <span class="shortcuts-help-keys">
              <kbd v-for="key in item.keys" :key="key" class="shortcuts-help-key">{{ key }}</kbd>
            </span>
            <span class="shortcuts-help-label">{{ item.label }}</span>
          </li>
        </ul>
        <p class="shortcuts-help-tip">在输入框中打字或弹窗打开时，快捷键自动停用。</p>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { useShortcutsHelp } from '../composables/useShortcutsHelp'

const { isShortcutsHelpVisible, shortcutItems, closeShortcutsHelp } = useShortcutsHelp()

const isVisible = computed(() => isShortcutsHelpVisible.value)
const close = () => closeShortcutsHelp()
</script>

<style scoped>
.shortcuts-help-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: var(--overlay-backdrop);
  backdrop-filter: blur(6px);
}

.shortcuts-help-modal {
  width: 100%;
  max-width: 420px;
  padding: 20px 22px;
  border-radius: 16px;
  border: 1px solid var(--border-default);
  background: var(--panel-bg-strong);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  color: var(--text-primary);
}

.shortcuts-help-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.shortcuts-help-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.shortcuts-help-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
}

.shortcuts-help-close:hover {
  background: var(--surface-hover);
}

.shortcuts-help-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.shortcuts-help-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 14px;
}

.shortcuts-help-keys {
  display: inline-flex;
  gap: 6px;
  flex-shrink: 0;
}

.shortcuts-help-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--surface-2);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.shortcuts-help-label {
  color: var(--text-secondary);
  text-align: right;
}

.shortcuts-help-tip {
  margin: 16px 0 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}

@media (max-width: 768px) {
  .shortcuts-help-overlay {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}
</style>
