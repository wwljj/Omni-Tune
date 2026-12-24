import { ref } from 'vue'

const isQueuePanelVisible = ref(false)

export function useQueuePanel() {
  const openQueuePanel = () => {
    isQueuePanelVisible.value = true
  }

  const closeQueuePanel = () => {
    isQueuePanelVisible.value = false
  }

  const toggleQueuePanel = () => {
    isQueuePanelVisible.value = !isQueuePanelVisible.value
  }

  return {
    isQueuePanelVisible,
    openQueuePanel,
    closeQueuePanel,
    toggleQueuePanel,
  }
}
