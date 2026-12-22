<template>
  <div class="track-action-menu"
       :ref="(el) => setMoreBtnRef(el)">
    <button class="track-action-button"
            :title="buttonTitle"
            @click.stop="handleMoreClick()">
      <Icon icon="mdi:dots-vertical"
            width="18"
            height="18" />
    </button>

    <Teleport to="body">
      <div v-if="isOpen"
           class="track-action-dropdown"
           :style="{
             position: 'fixed',
             left: dropdownPosition.x + 'px',
             top: dropdownPosition.y + 'px',
             zIndex: 9999,
           }"
           @click.stop>
        <template v-for="item in visibleItems"
                  :key="item.key || item.label">
          <div v-if="item.divider"
               class="menu-divider"></div>
          <button v-else
                  class="menu-item"
                  :class="{ danger: item.danger }"
                  :disabled="item.disabled"
                  @click.stop="handleSelect(item.key)">
            <Icon v-if="item.icon"
                  :icon="item.icon"
                  width="16"
                  height="16" />
            <span>{{ item.label }}</span>
          </button>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, Teleport } from 'vue'
import { Icon } from '@iconify/vue'
import { useDropdown } from '../composables/useDropdown'

const props = defineProps({
  items: {
    type: Array,
    default: () => [],
  },
  buttonTitle: {
    type: String,
    default: '更多',
  },
})

const emit = defineEmits(['select'])

const {
  isOpen,
  dropdownPosition,
  closeDropdown,
  handleMoreClick,
  setMoreBtnRef,
} = useDropdown()
const visibleItems = computed(() => props.items.filter((item) => !item.hidden))

const handleSelect = (key) => {
  emit('select', key)
  closeDropdown()
}
</script>

<style scoped>
.track-action-menu {
  position: relative;
  display: flex;
}

.track-action-button {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.track-action-button:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.track-action-dropdown {
  min-width: 170px;
  padding: 8px 0;
  background: rgba(15, 23, 42, 0.96);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
}

.menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
}

.menu-item:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.14);
  color: var(--text-primary);
}

.menu-item.danger {
  color: #f87171;
}

.menu-item.danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.12);
  color: #fca5a5;
}

.menu-item:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.menu-divider {
  height: 1px;
  margin: 6px 0;
  background: rgba(255, 255, 255, 0.08);
}
</style>
