import { onMounted, onUnmounted } from 'vue'
import { useAudioStore } from '../stores/audio'
import { useShortcutsHelp } from './useShortcutsHelp'

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
const OVERLAY_SELECTOR = [
  '.confirm-modal-overlay',
  '.modal-overlay',
  '.add-to-playlist-overlay',
  '.lyrics-page-overlay',
  '.cache-modal-overlay',
  '.title-edit-modal-overlay',
  '.login-prompt-overlay',
  '.shortcuts-help-overlay',
  '.queue-panel-overlay',
  '.history-panel-overlay',
  '.nav-sheet-overlay',
].join(', ')

const isEditableTarget = (target) => {
  if (!(target instanceof Element)) {
    return false
  }

  if (target.isContentEditable) {
    return true
  }

  return Boolean(target.closest(EDITABLE_SELECTOR))
}

/**
 * 全局播放快捷键：
 * - 空格：播放 / 暂停
 * - ← / →：进度后退 / 前进 5 秒
 * - ↑ / ↓：音量 +5% / -5%
 * - ?：打开 / 关闭快捷键帮助面板
 * 输入框、可编辑区域或弹窗打开时不响应，避免和打字/弹窗冲突。
 */
export function usePlaybackShortcuts(audioStore = useAudioStore()) {
  const { isShortcutsHelpVisible, toggleShortcutsHelp, closeShortcutsHelp } = useShortcutsHelp()

  const handleKeydown = (event) => {
    if (event.defaultPrevented || event.isComposing) {
      return
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    }

    if (isEditableTarget(event.target)) {
      return
    }

    if (event.key === '?') {
      event.preventDefault()
      toggleShortcutsHelp()
      return
    }

    if (event.key === 'Escape' && isShortcutsHelpVisible.value) {
      event.preventDefault()
      closeShortcutsHelp()
      return
    }

    if (typeof document !== 'undefined' && document.querySelector(OVERLAY_SELECTOR)) {
      return
    }

    switch (event.key) {
      case ' ':
      case 'Spacebar': {
        if (!audioStore.currentAudio) {
          return
        }

        event.preventDefault()
        if (audioStore.isPlaying) {
          audioStore.pauseAudio()
        } else {
          audioStore.resumeAudio()
        }
        break
      }
      case 'ArrowLeft':
      case 'ArrowRight': {
        if (!audioStore.currentAudio && !audioStore.audioElement) {
          return
        }

        event.preventDefault()
        const delta = event.key === 'ArrowLeft' ? -5 : 5
        const max = Number(audioStore.duration) || 0
        let next = (Number(audioStore.currentTime) || 0) + delta
        if (max > 0) {
          next = Math.min(next, Math.max(0, max - 0.05))
        }
        next = Math.max(0, next)
        audioStore.updateCurrentTime(next)
        break
      }
      case 'ArrowUp':
      case 'ArrowDown': {
        if (!audioStore.currentAudio) {
          return
        }

        event.preventDefault()
        const delta = event.key === 'ArrowUp' ? 0.05 : -0.05
        const nextVolume = Math.min(
          1,
          Math.max(0, Number(((Number(audioStore.volume) || 0) + delta).toFixed(2)))
        )
        audioStore.updateVolume(nextVolume)
        break
      }
      default:
        break
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
  })
}
