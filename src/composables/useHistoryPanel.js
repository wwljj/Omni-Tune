import { ref } from 'vue'

const isHistoryPanelVisible = ref(false)

export const useHistoryPanel = () => {
  const openHistoryPanel = () => {
    isHistoryPanelVisible.value = true
  }

  const closeHistoryPanel = () => {
    isHistoryPanelVisible.value = false
  }

  const toggleHistoryPanel = () => {
    isHistoryPanelVisible.value = !isHistoryPanelVisible.value
  }

  return {
    isHistoryPanelVisible,
    openHistoryPanel,
    closeHistoryPanel,
    toggleHistoryPanel,
  }
}
