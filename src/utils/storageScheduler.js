const STORAGE_WRITE_DELAY_MS = 180

const pendingStorageWrites = new Map()
let storageFlushTimer = null
let storageFlushListenersBound = false

const flushScheduledStorageWrites = () => {
  if (typeof localStorage === 'undefined' || pendingStorageWrites.size === 0) {
    return
  }

  pendingStorageWrites.forEach((entry, key) => {
    try {
      if (entry?.remove) {
        localStorage.removeItem(key)
      } else {
        localStorage.setItem(key, entry?.value ?? '')
      }
    } catch {
      // 忽略存储配额等异常，避免阻塞主流程
    }
  })

  pendingStorageWrites.clear()
}

const clearScheduledFlushTimer = () => {
  if (storageFlushTimer != null) {
    clearTimeout(storageFlushTimer)
    storageFlushTimer = null
  }
}

const handleStorageVisibilityChange = () => {
  if (document.visibilityState === 'hidden') {
    clearScheduledFlushTimer()
    flushScheduledStorageWrites()
  }
}

const bindStorageFlushListeners = () => {
  if (
    storageFlushListenersBound ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return
  }

  window.addEventListener('pagehide', flushScheduledStorageWrites)
  window.addEventListener('beforeunload', flushScheduledStorageWrites)
  document.addEventListener('visibilitychange', handleStorageVisibilityChange)
  storageFlushListenersBound = true
}

const scheduleStorageFlush = () => {
  bindStorageFlushListeners()

  if (storageFlushTimer != null) {
    return
  }

  storageFlushTimer = setTimeout(() => {
    storageFlushTimer = null
    flushScheduledStorageWrites()
  }, STORAGE_WRITE_DELAY_MS)
}

const scheduleStorageEntry = (key, value, remove = false) => {
  if (typeof localStorage === 'undefined' || !key) {
    return
  }

  pendingStorageWrites.set(key, {
    value,
    remove,
  })
  scheduleStorageFlush()
}

export const readScheduledStorageRaw = (key) => {
  if (!pendingStorageWrites.has(key)) {
    return undefined
  }

  const pendingEntry = pendingStorageWrites.get(key)
  return pendingEntry?.remove ? null : (pendingEntry?.value ?? '')
}

export const scheduleStorageWrite = (key, value) => {
  scheduleStorageEntry(key, String(value ?? ''), false)
}

export const scheduleStorageJSONWrite = (key, value) => {
  scheduleStorageEntry(key, JSON.stringify(value), false)
}

export const scheduleStorageRemove = (key) => {
  scheduleStorageEntry(key, null, true)
}

export { flushScheduledStorageWrites }
