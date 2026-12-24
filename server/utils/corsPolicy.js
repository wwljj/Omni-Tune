const { URL } = require('url')

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3001',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:3001',
]

const ALLOWED_ORIGIN_PATTERNS = [/^https?:\/\/([a-z0-9-]+\.)*jdyun\.fun$/i]

const normalizeOrigin = (value) => {
  const trimmed = String(value || '').trim()
  if (!trimmed) return ''
  try {
    return new URL(trimmed).origin
  } catch {
    return trimmed.replace(/\/+$/, '')
  }
}

const parseAllowedOrigins = (env = process.env) => {
  const raw = env.ALLOWED_ORIGINS
  if (!raw) return []
  return raw
    .split(',')
    .map((item) => normalizeOrigin(item))
    .filter(Boolean)
}

const isAllowedOrigin = (origin, env = process.env) => {
  if (!origin) return true // 同源/非浏览器请求（无 Origin 头）
  const normalized = normalizeOrigin(origin)
  const explicit = parseAllowedOrigins(env)
  if (explicit.includes(normalized)) return true
  if (env.NODE_ENV !== 'production' && DEFAULT_DEV_ORIGINS.includes(normalized)) {
    return true
  }
  return ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(normalized))
}

const createCorsOrigin =
  (env = process.env) =>
  (origin, callback) => {
    if (isAllowedOrigin(origin, env)) {
      callback(null, origin || true)
      return
    }
    callback(null, false)
  }

module.exports = {
  DEFAULT_DEV_ORIGINS,
  ALLOWED_ORIGIN_PATTERNS,
  normalizeOrigin,
  parseAllowedOrigins,
  isAllowedOrigin,
  createCorsOrigin,
}
