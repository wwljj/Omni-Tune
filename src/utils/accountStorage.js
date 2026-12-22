import { getCurrentSyncUserId, getScopedStorageKey } from './syncData'
import {
  readScheduledStorageRaw,
  scheduleStorageJSONWrite,
  scheduleStorageRemove,
  scheduleStorageWrite,
} from './storageScheduler'

const ACCOUNT_JSON_PARSE_CACHE = new Map()
const ACCOUNT_LEGACY_KEYS_CHECKED = new Set()

const getRawScopedValue = (baseKey, userId = getCurrentSyncUserId()) => {
  if (typeof localStorage === 'undefined') {
    return null
  }

  const scopedKey = getScopedStorageKey(baseKey, userId)
  const scheduledScopedValue = readScheduledStorageRaw(scopedKey)
  if (scheduledScopedValue !== undefined) {
    return scheduledScopedValue
  }

  const scopedValue = localStorage.getItem(scopedKey)

  if (scopedValue != null) {
    return scopedValue
  }

  if (ACCOUNT_LEGACY_KEYS_CHECKED.has(baseKey)) {
    return null
  }

  const legacyValue = localStorage.getItem(baseKey)
  if (legacyValue != null) {
    localStorage.setItem(scopedKey, legacyValue)
    localStorage.removeItem(baseKey)
    return legacyValue
  }

  ACCOUNT_LEGACY_KEYS_CHECKED.add(baseKey)

  return null
}

export const readAccountJsonStorage = (
  baseKey,
  fallback = null,
  userId = getCurrentSyncUserId()
) => {
  const scopedKey = getScopedStorageKey(baseKey, userId)
  const rawValue = getRawScopedValue(baseKey, userId)
  if (rawValue == null) {
    ACCOUNT_JSON_PARSE_CACHE.delete(scopedKey)
    return fallback
  }

  const cachedEntry = ACCOUNT_JSON_PARSE_CACHE.get(scopedKey)
  if (cachedEntry && cachedEntry.rawValue === rawValue) {
    return cachedEntry.value
  }

  try {
    const parsedValue = JSON.parse(rawValue)
    ACCOUNT_JSON_PARSE_CACHE.set(scopedKey, {
      rawValue,
      value: parsedValue,
    })
    return parsedValue
  } catch {
    ACCOUNT_JSON_PARSE_CACHE.delete(scopedKey)
    return fallback
  }
}

export const writeAccountJsonStorage = (
  baseKey,
  value,
  userId = getCurrentSyncUserId()
) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  const scopedKey = getScopedStorageKey(baseKey, userId)
  ACCOUNT_JSON_PARSE_CACHE.delete(scopedKey)
  scheduleStorageJSONWrite(scopedKey, value)
}

export const readAccountTextStorage = (
  baseKey,
  fallback = '',
  userId = getCurrentSyncUserId()
) => {
  const rawValue = getRawScopedValue(baseKey, userId)
  return rawValue == null ? fallback : rawValue
}

export const writeAccountTextStorage = (
  baseKey,
  value,
  userId = getCurrentSyncUserId()
) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  scheduleStorageWrite(getScopedStorageKey(baseKey, userId), value)
}

export const removeAccountStorage = (
  baseKey,
  userId = getCurrentSyncUserId()
) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  const scopedKey = getScopedStorageKey(baseKey, userId)
  ACCOUNT_JSON_PARSE_CACHE.delete(scopedKey)
  scheduleStorageRemove(scopedKey)
}
