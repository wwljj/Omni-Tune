import axios from 'axios'

export const DEFAULT_REQUEST_TIMEOUT_MS = 15000

const resolveServerMessage = (error) => {
  const payload = error?.response?.data
  if (typeof payload === 'string' && payload.trim()) {
    return payload.trim()
  }
  if (payload && typeof payload === 'object') {
    const message = payload.message || payload.error
    if (typeof message === 'string' && message.trim()) {
      return message.trim()
    }
  }
  return ''
}

export const normalizeRequestError = (error, fallback = '请求失败，请稍后重试') => {
  if (error instanceof Error && error.name === 'RequestError') {
    return error
  }

  if (typeof error === 'string') {
    const normalized = new Error(error || fallback)
    normalized.name = 'RequestError'
    return normalized
  }

  const status = Number(error?.response?.status) || 0
  const code = error?.code || ''
  const isCanceled = code === 'ERR_CANCELED' || error?.name === 'CanceledError'
  const isTimeout = code === 'ECONNABORTED' || code === 'ETIMEDOUT'
  const isNetworkError = !status && !isCanceled && !isTimeout

  let message = resolveServerMessage(error)
  if (!message) {
    if (isCanceled) {
      message = '请求已取消'
    } else if (isTimeout) {
      message = '请求超时，请检查网络后重试'
    } else if (isNetworkError) {
      message = '网络异常，请检查网络连接'
    } else if (error?.message) {
      message = error.message
    } else {
      message = fallback
    }
  }

  const normalized = new Error(message)
  normalized.name = 'RequestError'
  normalized.status = status
  normalized.code = code
  normalized.isCanceled = isCanceled
  normalized.isTimeout = isTimeout
  normalized.isNetworkError = isNetworkError
  normalized.originalError = error
  return normalized
}

const http = axios.create({
  timeout: DEFAULT_REQUEST_TIMEOUT_MS,
  withCredentials: true,
})

http.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeRequestError(error))
)

export default http
