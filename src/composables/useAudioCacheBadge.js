// 离线缓存标识：读取 IndexedDB 音频缓存里的键，供列表标记「已缓存，可离线播放」
import { getCurrentInstance, onMounted, onUnmounted, ref } from 'vue'
import {
  getAudioCacheKeys,
  getCachedAudioCacheTokens,
  isAudioCacheSupported,
} from '../utils/audioCache'

const cachedKeys = ref(new Set())
let subscriberCount = 0
let refreshTimer = null

const refreshCachedKeys = async () => {
  if (!isAudioCacheSupported()) {
    cachedKeys.value = new Set()
    return
  }

  try {
    const tokens = await getCachedAudioCacheTokens()
    cachedKeys.value = tokens
  } catch {
    cachedKeys.value = new Set()
  }
}

const startPolling = () => {
  if (refreshTimer != null) return
  refreshTimer = setInterval(refreshCachedKeys, 20000)
}

const stopPolling = () => {
  if (refreshTimer == null) return
  clearInterval(refreshTimer)
  refreshTimer = null
}

export const useAudioCacheBadge = () => {
  const hasInstance = Boolean(getCurrentInstance())

  if (hasInstance) {
    onMounted(() => {
      subscriberCount += 1
      if (subscriberCount === 1) {
        void refreshCachedKeys()
        startPolling()
        window.addEventListener('focus', refreshCachedKeys)
      }
    })

    onUnmounted(() => {
      subscriberCount = Math.max(0, subscriberCount - 1)
      if (subscriberCount === 0) {
        stopPolling()
        window.removeEventListener('focus', refreshCachedKeys)
      }
    })
  }

  const isTrackCached = (track = {}) => {
    const keys = getAudioCacheKeys(track)
    if (!keys.length) return false
    const cached = cachedKeys.value
    return keys.some((key) => {
      if (cached.has(key)) return true
      const separatorIndex = key.indexOf(':')
      if (separatorIndex === -1) return false
      return cached.has(key.slice(separatorIndex + 1))
    })
  }

  return { cachedKeys, isTrackCached, refreshCachedKeys }
}
