import { ref } from 'vue'

const isShortcutsHelpVisible = ref(false)

export const SHORTCUT_ITEMS = [
  { keys: ['空格'], label: '播放 / 暂停当前歌曲' },
  { keys: ['←', '→'], label: '进度后退 / 前进 5 秒' },
  { keys: ['↑', '↓'], label: '音量 +5% / -5%' },
  { keys: ['Shift', '←', '→'], label: '歌词页内微调歌词偏移 0.1 秒' },
  { keys: ['?'], label: '打开 / 关闭本快捷键面板' },
]

export function useShortcutsHelp() {
  const openShortcutsHelp = () => {
    isShortcutsHelpVisible.value = true
  }

  const closeShortcutsHelp = () => {
    isShortcutsHelpVisible.value = false
  }

  const toggleShortcutsHelp = () => {
    isShortcutsHelpVisible.value = !isShortcutsHelpVisible.value
  }

  return {
    isShortcutsHelpVisible,
    shortcutItems: SHORTCUT_ITEMS,
    openShortcutsHelp,
    closeShortcutsHelp,
    toggleShortcutsHelp,
  }
}
