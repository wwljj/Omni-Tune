const USER_INFO_STORAGE_KEY = 'bilibili-user-info'

let cachedRawUserInfo = undefined
let cachedParsedUserInfo = null

const parseUserInfo = (rawValue) => {
  if (!rawValue) {
    return null
  }

  try {
    return JSON.parse(rawValue)
  } catch {
    return null
  }
}

const readRawUserInfo = () => {
  if (typeof localStorage === 'undefined') {
    cachedRawUserInfo = null
    cachedParsedUserInfo = null
    return null
  }

  const rawValue = localStorage.getItem(USER_INFO_STORAGE_KEY)
  if (rawValue === cachedRawUserInfo) {
    return rawValue
  }

  cachedRawUserInfo = rawValue
  cachedParsedUserInfo = parseUserInfo(rawValue)
  return rawValue
}

export const readStoredUserInfo = () => {
  readRawUserInfo()
  return cachedParsedUserInfo
}

export const getStoredUserId = () => {
  const userInfo = readStoredUserInfo()
  return userInfo?.uid || userInfo?.mid || userInfo?.id || ''
}

export const hasStoredUserInfo = () => Boolean(readStoredUserInfo())

export const setStoredUserInfo = (userInfo) => {
  if (typeof localStorage === 'undefined') {
    return
  }

  const rawValue = JSON.stringify(userInfo || null)
  localStorage.setItem(USER_INFO_STORAGE_KEY, rawValue)
  cachedRawUserInfo = rawValue
  cachedParsedUserInfo = userInfo || null
}

export const clearStoredUserInfo = () => {
  if (typeof localStorage === 'undefined') {
    return
  }

  localStorage.removeItem(USER_INFO_STORAGE_KEY)
  cachedRawUserInfo = null
  cachedParsedUserInfo = null
}

export { USER_INFO_STORAGE_KEY }
