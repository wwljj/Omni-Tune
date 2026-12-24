const DEFAULT_MAX = Number(process.env.RATE_LIMIT_MAX) || 300
const DEFAULT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000

const DEFAULT_RULES = [
  { prefix: '/api/proxy/audio', max: 180 },
  { prefix: '/api/proxy/image', max: 600 },
  { prefix: '/api/auth', max: 60 },
  { prefix: '/api/playback-cache', max: 120, methods: ['POST', 'DELETE'] },
  { prefix: '/api/lyrics', max: 60 },
  { prefix: '/api/search', max: 60 },
  { prefix: '/api/cloud-music', max: 120 },
  { prefix: '/api/download', max: 120 },
]

const resolveRateLimitRule = (requestPath = '', method = 'GET', rules = DEFAULT_RULES) => {
  for (const rule of rules) {
    if (requestPath.startsWith(rule.prefix)) {
      if (rule.methods && !rule.methods.includes(method)) {
        continue
      }
      return rule
    }
  }
  return { prefix: '*', max: DEFAULT_MAX }
}

const resolveClientAddress = (req) => {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '')
    .split(',')[0]
    .trim()
  return forwarded || req.ip || req.socket?.remoteAddress || 'unknown'
}

/**
 * 轻量内存限流：按「客户端地址 + 规则前缀」固定窗口计数。
 * 仅拦截 /api 请求，返回标准 X-RateLimit-* 头，超限返回 429 JSON。
 */
const createRateLimitMiddleware = ({
  windowMs = DEFAULT_WINDOW_MS,
  rules = DEFAULT_RULES,
  maxBuckets = 5000,
  logger = null,
} = {}) => {
  const buckets = new Map()

  const middleware = (req, res, next) => {
    const requestPath = req.path || ''
    if (!requestPath.startsWith('/api')) {
      return next()
    }
    const rule = resolveRateLimitRule(requestPath, req.method, rules)
    const now = Date.now()
    const bucketKey = `${resolveClientAddress(req)}:${rule.prefix}`
    let bucket = buckets.get(bucketKey)
    if (!bucket || now - bucket.resetAt >= windowMs) {
      bucket = { count: 0, resetAt: now + windowMs }
      buckets.set(bucketKey, bucket)
    }
    bucket.count += 1

    res.setHeader('X-RateLimit-Limit', String(rule.max))
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, rule.max - bucket.count)))
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)))

    if (bucket.count > rule.max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)))
      if (logger) {
        logger.warn(`触发限流: ${req.method} ${requestPath} (${bucketKey})`)
      }
      return res.status(429).json({ success: false, error: '请求过于频繁，请稍后重试' })
    }

    if (buckets.size > maxBuckets) {
      for (const [key, value] of buckets) {
        if (now - value.resetAt >= windowMs) {
          buckets.delete(key)
        }
      }
    }

    return next()
  }

  middleware.reset = () => buckets.clear()
  return middleware
}

module.exports = {
  createRateLimitMiddleware,
  resolveRateLimitRule,
  resolveClientAddress,
  DEFAULT_RULES,
}
