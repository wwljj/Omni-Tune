<template>
  <Teleport to="body">
    <div v-if="visible"
         class="title-edit-modal-overlay"
         @click="handleCancel">
      <div class="title-edit-modal"
           @click.stop>
        <h3>{{ title }}</h3>
        <input ref="inputRef"
               :value="modelValue"
               class="title-edit-input"
               :placeholder="placeholder"
               @input="handleInput"
               @keyup.enter="handleConfirm" />
        <div class="title-edit-actions">
          <button class="title-edit-btn cancel"
                  @click="handleCancel">
            取消
          </button>
          <button class="title-edit-btn confirm"
                  @click="handleConfirm">
            {{ confirmText }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  modelValue: {
    type: String,
    default: '',
  },
  title: {
    type: String,
    default: '修改标题',
  },
  placeholder: {
    type: String,
    default: '请输入标题',
  },
  confirmText: {
    type: String,
    default: '保存',
  },
})

const emit = defineEmits([
  'update:modelValue',
  'update:visible',
  'confirm',
  'cancel',
])

const inputRef = ref(null)

const selectInputContent = () => {
  if (!inputRef.value) {
    return
  }

  inputRef.value.focus?.()
  inputRef.value.select?.()

  const valueLength = String(inputRef.value.value || '').length
  inputRef.value.setSelectionRange?.(0, valueLength)
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) {
      return
    }

    nextTick(() => {
      const runSelection = () => selectInputContent()

      if (typeof window !== 'undefined' && window.requestAnimationFrame) {
        window.requestAnimationFrame(runSelection)
        return
      }

      runSelection()
    })
  },
  { flush: 'post' }
)

const handleInput = (event) => {
  emit('update:modelValue', event.target.value)
}

const handleCancel = () => {
  emit('update:visible', false)
  emit('cancel')
}

const handleConfirm = () => {
  emit('confirm')
}
</script>

<style scoped>
.title-edit-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: clamp(72px, 14vh, 140px);
  padding-bottom: 24px;
  z-index: 99999;
  animation: fadeIn 0.2s ease;
}

.title-edit-modal {
  background: linear-gradient(
    145deg,
    rgba(30, 41, 59, 0.98),
    rgba(15, 23, 42, 0.98)
  );
  border-radius: 20px;
  padding: 36px;
  width: 440px;
  max-width: min(90vw, 440px);
  border: 1px solid rgba(14, 165, 233, 0.2);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(12px);
  animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.title-edit-modal h3 {
  margin: 0 0 28px 0;
  font-size: 20px;
  color: var(--text-primary);
  font-weight: 600;
  text-align: center;
}

.title-edit-input {
  width: 100%;
  padding: 16px 20px;
  border-radius: 12px;
  border: 1px solid rgba(14, 165, 233, 0.3);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  font-size: 16px;
  outline: none;
  margin-bottom: 28px;
  transition: all 0.2s ease;
  box-sizing: border-box;
}

.title-edit-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.15);
  background: rgba(255, 255, 255, 0.08);
}

.title-edit-input::placeholder {
  color: var(--text-secondary);
}

.title-edit-actions {
  display: flex;
  gap: 16px;
  justify-content: flex-end;
}

.title-edit-btn {
  padding: 12px 28px;
  border-radius: 12px;
  border: none;
  cursor: pointer;
  font-size: 15px;
  font-weight: 500;
  transition: all 0.2s ease;
}

.title-edit-btn.cancel {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.title-edit-btn.cancel:hover {
  background: rgba(255, 255, 255, 0.12);
}

.title-edit-btn.confirm {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.3);
}

.title-edit-btn.confirm:hover {
  transform: translateY(-1px);
  box-shadow: 0 12px 28px rgba(14, 165, 233, 0.35);
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@media (max-width: 640px) {
  .title-edit-modal-overlay {
    padding-top: 56px;
    padding-left: 16px;
    padding-right: 16px;
  }

  .title-edit-modal {
    width: 100%;
    padding: 28px 20px 24px;
  }

  .title-edit-actions {
    gap: 12px;
  }

  .title-edit-btn {
    flex: 1;
    padding: 12px 16px;
  }
}
</style>
