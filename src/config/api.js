import { isIOSNavigator, isMobileNavigator } from '../utils/deviceDetect'
import { isLoopbackUrl, resolveServerStreamUrl } from '../utils/streamUrl'

const DEFAULT_API_BASE_URL = '/api'

const trimTrailingSlash = (value) => value.replace(/\/+$/, '')

const getRuntimeConfig = () => {
  if (typeof window === 'undefined') {
    return {}
  }

  return window.__OMNI_TUNE_CONFIG__ || {}
}

const normalizeApiBaseUrl = (value) => {
  if (!value || typeof value !== 'string') {
    return DEFAULT_API_BASE_URL
  }

  const trimmedValue = trimTrailingSlash(value.trim())
  if (!trimmedValue) {
    return DEFAULT_API_BASE_URL
  }

  if (/^https?:\/\//i.test(trimmedValue)) {
    return trimmedValue
  }

  return trimmedValue.startsWith('/') ? trimmedValue : `/${trimmedValue}`
}

const getBaseUrl = () => {
  const runtimeApiBaseUrl = getRuntimeConfig().apiBaseUrl
  return normalizeApiBaseUrl(runtimeApiBaseUrl || import.meta.env.VITE_API_BASE_URL)
}

export const API_BASE_URL = getBaseUrl()

const getRuntimeOrigin = () => {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return ''
  }

  return window.location.origin
}

const getAssetBaseOrigin = () => {
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    return new URL(API_BASE_URL).origin
  }

  return getRuntimeOrigin()
}

export const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false
  return isMobileNavigator(navigator)
}

export const isIOSDevice = () => {
  if (typeof navigator === 'undefined') return false
  return isIOSNavigator(navigator)
}

const shouldForceImageProxy = () => {
  const runtimeConfig = getRuntimeConfig()
  const runtimeValue = runtimeConfig.forceImageProxy
  const envValue = import.meta.env.VITE_FORCE_IMAGE_PROXY
  return runtimeValue === true || runtimeValue === 'true' || envValue === 'true'
}

export const getImageProxyUrl = (imageUrl) => {
  if (!imageUrl) return null
  if (imageUrl.startsWith('blob:') || imageUrl.startsWith('data:')) {
    return imageUrl
  }
  if (imageUrl.includes('localhost') || imageUrl.includes('127.0.0.1')) {
    return imageUrl
  }

  let fullUrl = imageUrl
  if (imageUrl.startsWith('//')) {
    fullUrl = 'https:' + imageUrl
  } else if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
    fullUrl = 'https://' + imageUrl
  }

  if (!shouldForceImageProxy()) {
    return fullUrl
  }

  return `${API_BASE_URL}/proxy/image?url=${encodeURIComponent(fullUrl)}`
}

export const getAudioProxyUrl = (audioUrl, options = {}) => {
  const { mode = 'auto' } = options
  if (!audioUrl) return null
  if (audioUrl.startsWith('blob:') || audioUrl.startsWith('data:')) {
    return audioUrl
  }
  if (isLoopbackUrl(audioUrl)) {
    // 服务端在代理后可能返回 http://localhost:3001/... 这类只在本机可达的地址
    // 还原为相对路径走同源/接口域名，避免手机端直接请求 localhost
    return resolveServerStreamUrl(audioUrl, API_BASE_URL)
  }

  let fullUrl = audioUrl
  if (audioUrl.startsWith('//')) {
    fullUrl = 'https:' + audioUrl
  } else if (!audioUrl.startsWith('http://') && !audioUrl.startsWith('https://')) {
    fullUrl = 'https://' + audioUrl
  }

  const query = new URLSearchParams({
    url: fullUrl,
  })

  if (mode && mode !== 'auto') {
    query.set('mode', mode)
  }

  return `${API_BASE_URL}/proxy/audio?${query.toString()}`
}

export const getCloudMusicStreamUrl = (trackId) => {
  if (!trackId) {
    return ''
  }

  return `${API_BASE_URL}/cloud-music/stream/${encodeURIComponent(trackId)}`
}

export const normalizeDownloadUrl = (downloadUrl, filename = '') => {
  const baseOrigin = getAssetBaseOrigin()
  const fallbackPath = filename ? `/downloads/${encodeURIComponent(filename)}` : ''
  const candidate = downloadUrl || fallbackPath

  if (!candidate) {
    return candidate
  }

  try {
    const resolvedBase = baseOrigin || 'http://localhost'
    const parsed = new URL(candidate, resolvedBase)

    if (!parsed.pathname.startsWith('/downloads/')) {
      return candidate
    }

    if (!baseOrigin) {
      return `${parsed.pathname}${parsed.search}`
    }

    return `${baseOrigin}${parsed.pathname}${parsed.search}`
  } catch {
    if (!fallbackPath) {
      return candidate
    }

    return baseOrigin ? `${baseOrigin}${fallbackPath}` : fallbackPath
  }
}
