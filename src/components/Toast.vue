<template>
  <div class="toast-container">
    <transition-group name="toast">
      <div v-for="toast in toasts"
           :key="toast.id"
           class="toast-item"
           :class="toast.type">
        <Icon :icon="getIcon(toast.type)"
              width="20"
              height="20"
              class="toast-icon" />
        <span class="toast-message">{{ toast.message }}</span>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'

const toasts = ref([])
let toastHandler = null

const getIcon = (type) => {
  const icons = {
    success: 'mdi:check-circle',
    error: 'mdi:close-circle',
    warning: 'mdi:alert-circle',
    info: 'mdi:information',
  }
  return icons[type] || icons.info
}

const removeToast = (id) => {
  const index = toasts.value.findIndex(t => t.id === id)
  if (index > -1) {
    toasts.value.splice(index, 1)
  }
}

onMounted(() => {
  toastHandler = (e) => {
    const { message, type = 'info', duration = 3000 } = e.detail
    const id = Date.now()
    
    toasts.value.push({
      id,
      message,
      type,
    })
    
    setTimeout(() => {
      removeToast(id)
    }, duration)
  }

  window.addEventListener('toast', toastHandler)
})

onUnmounted(() => {
  if (toastHandler) {
    window.removeEventListener('toast', toastHandler)
  }
})
</script>

<style>
.toast-container {
  position: fixed;
  top: 88px;
  right: 20px;
  z-index: 999999;
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: none;
}

.toast-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  background: rgba(30, 41, 59, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  animation: slideIn 0.3s ease;
  max-width: 300px;
  pointer-events: auto;
}

.toast-item.success .toast-icon {
  color: #4ade80;
}

.toast-item.error .toast-icon {
  color: #f87171;
}

.toast-item.warning .toast-icon {
  color: #fbbf24;
}

.toast-item.info .toast-icon {
  color: #60a5fa;
}

.toast-message {
  font-size: 14px;
  color: white;
  line-height: 1.4;
  white-space: normal;
  word-break: break-word;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateX(100%);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@media (max-width: 768px) {
  .toast-container {
    top: 72px;
    left: 10px;
    right: 10px;
  }
  
  .toast-item {
    max-width: none;
  }
}
</style>
