<template>
  <div class="playback-toolbar">
    <div class="playback-toolbar-row">
      <div class="playback-toolbar-actions">
        <button
          class="toolbar-btn primary"
          type="button"
          :disabled="!trackCount"
          @click="$emit('play-all')"
        >
          <Icon icon="mdi:play" width="16" height="16" />
          <span>播放全部</span>
        </button>
        <button class="toolbar-btn" type="button" :disabled="!trackCount" @click="$emit('shuffle')">
          <Icon icon="mdi:shuffle" width="16" height="16" />
          <span>随机播放</span>
        </button>
      </div>

      <label class="playback-sort">
        <span class="playback-sort-label">排序</span>
        <select
          :value="modelValue"
          aria-label="列表排序"
          @change="$emit('update:modelValue', $event.target.value)"
        >
          <option v-for="option in options" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>

    <div v-if="$slots.default" class="playback-toolbar-secondary">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { TRACK_SORT_OPTIONS } from '../utils/trackSort'

const props = defineProps({
  modelValue: { type: String, default: 'default' },
  trackCount: { type: Number, default: 0 },
  sortOptions: { type: Array, default: () => TRACK_SORT_OPTIONS },
})

defineEmits(['update:modelValue', 'play-all', 'shuffle'])

const options = computed(() =>
  Array.isArray(props.sortOptions) && props.sortOptions.length > 0
    ? props.sortOptions
    : TRACK_SORT_OPTIONS
)
</script>

<style lang="less" scoped>
.playback-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
  margin-bottom: 12px;
}

.playback-toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.playback-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 9px 16px;
  border-radius: 10px;
  border: 1px solid var(--border-default);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: var(--surface-hover);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &.primary {
    background: linear-gradient(135deg, var(--primary), #60a5fa);
    border-color: transparent;
    color: var(--text-on-accent);
  }
}

.playback-toolbar-secondary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

/* 次级 chip 按钮（由使用方以 .toolbar-chip 类渲染进 secondary 插槽） */
:deep(.toolbar-chip) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: var(--surface-hover);
    color: var(--text-primary);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &.active {
    border-color: var(--primary);
    background: rgba(14, 165, 233, 0.12);
    color: var(--primary);
  }
}

.playback-sort {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 13px;
  color: var(--text-muted);

  select {
    min-height: 40px;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid var(--border-default);
    background: var(--surface-2);
    color: var(--text-primary);
    font-size: 13px;
    outline: none;
  }
}

@media (max-width: 768px) {
  .playback-toolbar {
    gap: 8px;
  }

  .toolbar-btn {
    min-height: 38px;
    padding: 8px 14px;
    font-size: 13px;
  }

  .playback-sort select {
    min-height: 38px;
    font-size: 14px;
    padding: 7px 10px;
  }
}

@media (max-width: 480px) {
  .playback-toolbar {
    gap: 8px;
    margin-bottom: 10px;
  }

  .playback-sort-label {
    display: none;
  }

  .toolbar-btn {
    min-height: 36px;
    padding: 7px 12px;
    font-size: 13px;
  }
}
</style>
